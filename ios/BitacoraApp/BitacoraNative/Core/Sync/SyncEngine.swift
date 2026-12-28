import Foundation

enum EstadoSync: Equatable, Sendable {
    case reposo
    case trayendo
    case sinConexion
    case error(String)
}

struct ResumenBloque: Sendable, Identifiable, Equatable {
    let id: String
    let tipo: String
    let elementos: Int?
    let bytes: Int
    let conocida: Bool
}

// Barato a propósito: el tipo sale del primer byte y el recuento se hace sin construir los valores.
struct ResumenDocumento: Sendable, Equatable {
    let bytes: Int
    let bloques: [ResumenBloque]
    let desconocidas: [String]
    let ausentes: [String]

    init(_ doc: DocumentoBitacora) {
        bytes = doc.tamano
        bloques = doc.claves.sorted().map { k in
            let d = doc.bytes(de: k) ?? Data()
            let tipo: String
            switch d.first {
            case UInt8(ascii: "[")?: tipo = "lista"
            case UInt8(ascii: "{")?: tipo = "objeto"
            case UInt8(ascii: "\"")?: tipo = "texto"
            case UInt8(ascii: "t")?, UInt8(ascii: "f")?: tipo = "sí/no"
            case UInt8(ascii: "n")?: tipo = "vacío"
            default: tipo = "número"
            }
            return ResumenBloque(id: k, tipo: tipo, elementos: LectorJSON.contarElementos(d), bytes: d.count, conocida: ContratoDatos.conocida(k))
        }
        desconocidas = doc.clavesDesconocidas
        ausentes = doc.clavesAusentes
    }
}

struct InformeSync: Sendable, Equatable {
    var estado: EstadoSync = .reposo
    var ultimaSincronizacion: Date?
    var actualizadoNube: String?
    var resumen: ResumenDocumento?
    var pendientes = 0
    var apartadas = 0
    var revision = 0
    var sesionRevocada = false
    var escrituraProtegida: Bool?
}

enum ErrorSync: Error, Equatable {
    case sinCuenta
    case conflicto
}

// Un solo ciclo a la vez: traer la fila, volver a aplicar encima la cola de cambios, subir el parche y guardar la
// nueva base. Cada `iniciar` abre una generación ligada a una cuenta; lo que vuelve de un ciclo de otra generación
// se descarta sin publicar ni guardar nada. Los errores de red o del servidor (5xx) se reintentan con espera
// exponencial y azar; los demás no, para no machacar con un token o una petición que el servidor ya rechazó.
actor SyncEngine {
    private let auth: AuthRepository
    private let remoto: BitacoraRemoteDataSource
    private let almacen: AlmacenLocal
    private var enCurso: Task<Void, Never>?
    private var reintento: Task<Void, Never>?
    private var intentos = 0
    private var informe = InformeSync()
    private var generacion = 0
    private var uid: String?
    private var otraVuelta = false
    // Mientras se busca qué cambio rechaza la nube, cuántos van en cada lote (nil: todos).
    private var tope: Int?
    private let continuacion: AsyncStream<InformeSync>.Continuation
    nonisolated let informes: AsyncStream<InformeSync>
    private var esperaBase: Double = 2
    func ponerEsperaBase(_ s: Double) { esperaBase = s }
    func informeActual() -> InformeSync { informe }
    func generacionActual() -> Int { generacion }

    init(auth: AuthRepository, remoto: BitacoraRemoteDataSource, almacen: AlmacenLocal) {
        self.auth = auth
        self.remoto = remoto
        self.almacen = almacen
        var c: AsyncStream<InformeSync>.Continuation!
        informes = AsyncStream(bufferingPolicy: .bufferingNewest(1)) { c = $0 }
        continuacion = c
    }

    // Abre la generación de una cuenta y pinta con su copia local antes de ir a la red.
    func iniciar(uid: String) async {
        // La generación vieja queda obsoleta ya, antes de esperar a que su ciclo termine.
        generacion += 1
        let gen = generacion
        await detenerCiclos()
        guard gen == generacion else { return }
        self.uid = uid
        visible = nil
        enCalculo = nil
        aplicado = nil
        intentos = 0
        tope = nil
        informe = InformeSync()
        let e = try? await almacen.estado(uid: uid)
        // Vuelve la cuenta que dejó cambios sin subir: su cola sigue donde estaba y sale con el primer ciclo.
        if e?.sinSesionDesde != nil { try? await almacen.actualizarEstado(uid: uid) { $0.sinSesionDesde = nil } }
        informe.apartadas = ((try? await almacen.apartadas(uid: uid)) ?? []).count
        informe.ultimaSincronizacion = e?.ultimaSincronizacion
        informe.actualizadoNube = e?.actualizadoNube
        informe.pendientes = e?.pendientes.count ?? 0
        // 0.22: la copia se parte en claves una vez y documentoVisible empieza desde ahí. El resumen de «estado.» (que
        // recorre todos los bytes) se deja para el primer ciclo: no retrasa el primer pintado de Inicio.
        if let d = await almacen.leerBase(uid: uid), let doc = try? DocumentoBitacora(datos: d) {
            aplicado = (uid, await almacen.versionBase, [], doc)
            informe.revision += 1
        }
        publicar()
    }

    // false si la copia local no se pudo borrar del todo.
    @discardableResult
    func detener(borrandoUsuario borrar: String?) async -> Bool {
        await soltarCuenta()
        var ok = true
        if let borrar { ok = await almacen.borrarUsuario(borrar) }
        informe = InformeSync()
        publicar()
        return ok
    }

    // La sesión dejó de valer: lo que no ha subido se queda para cuando esa cuenta vuelva a entrar.
    func detenerConservandoCola(de cuenta: String) async {
        await soltarCuenta()
        _ = await almacen.conservarCola(cuenta)
        informe = InformeSync()
        publicar()
    }

    private func soltarCuenta() async {
        generacion += 1
        uid = nil
        await detenerCiclos()
        // 0.23 (auditoría): la cuenta que sale no deja su documento en memoria.
        visible = nil
        enCalculo = nil
        aplicado = nil
        tope = nil
    }

    private func detenerCiclos() async {
        otraVuelta = false
        reintento?.cancel()
        reintento = nil
        if let t = enCurso {
            t.cancel()
            await t.value
        }
        enCurso = nil
    }

    func sincronizar() async {
        guard uid != nil else { return }
        if let enCurso { return await enCurso.value }
        reintento?.cancel()
        reintento = nil
        let gen = generacion
        let t = Task { await self.ciclo(generacion: gen) }
        enCurso = t
        await t.value
        guard generacion == gen else { return }
        enCurso = nil
        // Lo que se encoló durante el ciclo no iba en su lote: otra vuelta.
        if otraVuelta {
            otraVuelta = false
            await sincronizar()
        }
    }

    // Sincroniza hasta que no quede cola o la nube falle. `sincronizar` puede volver con el ciclo que ya estaba en marcha,
    // que no llevaba lo último.
    func subirPendientes() async {
        for _ in 0..<3 {
            await sincronizar()
            switch informe.estado {
            case .error, .sinConexion: return
            case .reposo, .trayendo: break
            }
            guard let uid, let e = try? await almacen.estado(uid: uid), !e.pendientes.isEmpty else { return }
        }
    }

    // Lo que se perdería al borrar la copia de este iPhone.
    func cambiosSinSubir() async -> Int {
        guard let uid else { return 0 }
        let cola = (try? await almacen.estado(uid: uid))?.pendientes.count ?? informe.pendientes
        return cola + ((try? await almacen.apartadas(uid: uid)) ?? []).count
    }

    // MARK: cambios apartados

    func apartadas() async -> [CambioApartado] {
        guard let uid else { return [] }
        return (try? await almacen.apartadas(uid: uid)) ?? []
    }

    func reintentarApartadas() async throws {
        guard let uid else { throw ErrorSync.sinCuenta }
        try await almacen.reintentarApartadas(uid: uid)
        await contarCola(uid)
        Task { await self.sincronizar() }
    }

    func descartarApartada(_ id: String) async throws {
        guard let uid else { throw ErrorSync.sinCuenta }
        try await almacen.descartarApartada(id, uid: uid)
        await contarCola(uid)
    }

    private func contarCola(_ uid: String) async {
        let cola = (try? await almacen.estado(uid: uid))?.pendientes.count ?? 0
        let fuera = ((try? await almacen.apartadas(uid: uid)) ?? []).count
        guard self.uid == uid else { return }
        informe.pendientes = cola
        informe.apartadas = fuera
        informe.revision += 1
        publicar()
    }

    // MARK: bandeja del conector

    // Las propuestas que ya llevan una operación en la cola o apartada: ni se vuelven a aplicar ni se borran del servidor.
    func bandejaSinConfirmar() async -> Set<String> {
        guard let uid else { return [] }
        let cola = ((try? await almacen.estado(uid: uid))?.pendientes ?? []).compactMap(\.operacion.refBandeja)
        let fuera = ((try? await almacen.apartadas(uid: uid)) ?? []).compactMap(\.refBandeja)
        return Set(cola + fuera)
    }

    // Las que la nube ya confirmó y siguen en el servidor.
    func bandejaPorBorrar() async -> [String] {
        guard let uid else { return [] }
        return (try? await almacen.estado(uid: uid))?.bandejaPorBorrar ?? []
    }

    func bandejaBorrada(_ refs: [String]) async {
        guard let uid else { return }
        let hechas = Set(refs)
        try? await almacen.actualizarEstado(uid: uid) { e in e.bandejaPorBorrar?.removeAll { hechas.contains($0) } }
    }

    // La cola se guarda en disco antes de devolver: la interfaz solo da el cambio por hecho después.
    func encolar(_ op: OperacionBitacora) async throws { try await encolar([op]) }

    // Varias operaciones en una sola escritura de la cola: o entran todas o ninguna.
    func encolar(_ ops: [OperacionBitacora]) async throws {
        guard let uid else { throw ErrorSync.sinCuenta }
        let pendientes = ops.map { OperacionPendiente($0) }
        var total = 0
        try await almacen.actualizarEstado(uid: uid) {
            $0.pendientes.append(contentsOf: pendientes)
            total = $0.pendientes.count
        }
        informe.pendientes = total
        informe.revision += 1
        publicar()
        if enCurso != nil { otraVuelta = true }
        Task { await self.sincronizar() }
    }

    // Lo que ve la interfaz: la base confirmada con la cola aplicada encima.
    // Se guarda por versión del almacén: mientras no se escriba nada, todas las pantallas comparten el mismo documento.
    private var visible: (uid: String, version: Int, doc: DocumentoBitacora)?
    // 0.21: lo último calculado, con la versión de la base y las operaciones que ya lleva. Si la base no cambió y la
    // cola solo creció, se aplican encima las nuevas: antes cada escritura volvía a analizar la base y a aplicar la cola
    // entera (con treinta movimientos en cola, marcar algo en Despensa rehacía financePro treinta veces).
    private var aplicado: (uid: String, versionBase: Int, ids: [UUID], doc: DocumentoBitacora)?

    // 3.2: cálculo en curso del documento visible. Tras cada cambio de `revision` todas las pantallas vivas (las cinco
    // pestañas y lo apilado) piden el documento a la vez; el actor es reentrante y, mientras la primera esperaba al
    // almacén, las demás encontraban la caché vacía y repetían el mismo cálculo (analizar la base, aplicar la cola).
    // Ahora las que llegan durante el cálculo esperan al mismo.
    private var enCalculo: (uid: String, version: Int, tarea: Task<DocumentoBitacora?, Never>)?

    func documentoVisible() async -> DocumentoBitacora? {
        guard let uid else { return nil }
        let v = await almacen.version
        guard self.uid == uid else { return nil }
        if let c = visible, c.uid == uid, c.version == v { return c.doc }
        if let e = enCalculo, e.uid == uid, e.version == v { return await e.tarea.value }
        let tarea = Task { await self.calcularVisible(uid: uid, version: v) }
        enCalculo = (uid, v, tarea)
        let doc = await tarea.value
        if let e = enCalculo, e.uid == uid, e.version == v { enCalculo = nil }
        return doc
    }

    private func calcularVisible(uid: String, version v: Int) async -> DocumentoBitacora? {
        let senal = Registro.senales.beginInterval("documento visible")
        let vb = await almacen.versionBase
        let pendientes = (try? await almacen.estado(uid: uid))?.pendientes ?? []
        let ids = pendientes.map(\.id)
        let doc: DocumentoBitacora
        if let a = aplicado, a.uid == uid, a.versionBase == vb, ids.count >= a.ids.count, Array(ids.prefix(a.ids.count)) == a.ids {
            let nuevas = pendientes.dropFirst(a.ids.count).map(\.operacion)
            doc = nuevas.isEmpty ? a.doc : AplicarOperaciones.sobre(a.doc, nuevas).0
            Registro.senales.endInterval("documento visible", senal, "incremental \(nuevas.count)")
        } else {
            guard let d = await almacen.leerBase(uid: uid), let base = try? DocumentoBitacora(datos: d) else {
                Registro.senales.endInterval("documento visible", senal, "sin base")
                return nil
            }
            // 3.2: lo que no cambió respecto a lo último calculado ya estaba analizado (solo claves con los mismos bytes).
            base.heredarAnalizados(de: visible?.uid == uid ? visible?.doc : aplicado?.uid == uid ? aplicado?.doc : nil)
            doc = AplicarOperaciones.sobre(base, pendientes.map(\.operacion)).0
            Registro.senales.endInterval("documento visible", senal, "completo \(pendientes.count)")
        }
        if await almacen.version == v, self.uid == uid {
            visible = (uid, v, doc)
            aplicado = (uid, vb, ids, doc)
        }
        return doc
    }

    // La revisión se lee antes que el documento: el documento devuelto incluye, como poco, todo lo de esa revisión.
    func documentoVisibleConRevision() async -> (DocumentoBitacora?, Int) {
        let r = informe.revision
        return (await documentoVisible(), r)
    }

    func revisionActual() -> Int { informe.revision }

    // Diagnóstico de «estado.»: reescribir la copia no cambia ninguna clave. No va en cada sincronización.
    func comprobarConservacion() async -> Bool? {
        guard let uid, let d = await almacen.leerBase(uid: uid), let doc = try? DocumentoBitacora(datos: d) else { return nil }
        return doc.conservaTodoAlReescribir()
    }

    private func vigente(_ gen: Int) -> Bool { gen == generacion && !Task.isCancelled }

    private func ciclo(generacion gen: Int) async {
        guard let uid, vigente(gen) else { return }
        // Fuera del actor: mientras se recorre, las pantallas siguen pidiendo su documento sin esperar.
        if informe.resumen == nil, let d = await almacen.leerBase(uid: uid) {
            let r = await Task.detached(priority: .utility) { (try? DocumentoBitacora(datos: d)).map(ResumenDocumento.init) }.value
            if vigente(gen), informe.resumen == nil { informe.resumen = r }
        }
        informe.estado = .trayendo
        publicar()
        do {
            try await conRenovacion(uid: uid, gen: gen) { sesion in try await self.traerYSubir(sesion: sesion, uid: uid, gen: gen) }
            guard vigente(gen) else { return }
            intentos = 0
            informe.estado = .reposo
            publicar()
        } catch {
            guard vigente(gen) else { return }
            switch error {
            case is CancellationError, ErrorSync.sinCuenta:
                return
            case ErrorAuth.sinSesion:
                // Otra petición (la bandeja, el perfil) descubrió antes que la sesión ya no vale y la quitó del llavero.
                guard await auth.sesionGuardada() == nil, vigente(gen) else { return }
                avisarSesionRevocada()
            case ErrorAuth.sesionRevocada:
                avisarSesionRevocada()
            case ErrorRed.sinConexion:
                informe.estado = .sinConexion
                publicar()
                programarReintento(gen)
            default:
                Registro.sync.error("Fallo al sincronizar: \(String(describing: error), privacy: .private)")
                informe.estado = .error(SyncEngine.mensaje(error))
                try? await almacen.actualizarEstado(uid: uid) { $0.ultimoError = SyncEngine.mensaje(error) }
                publicar()
                if SyncEngine.reintentable(error) { programarReintento(gen) }
            }
        }
    }

    private func avisarSesionRevocada() {
        informe.sesionRevocada = true
        informe.estado = .error(ErrorAuth.sesionRevocada.mensaje)
        publicar()
    }

    // Ante un 401/403 se renueva el token una sola vez y se repite. Si la renovación también se rechaza, Auth lanza
    // sesionRevocada; si con el token nuevo se vuelve a rechazar, es un error terminal, sin reintentos.
    private func conRenovacion(uid: String, gen: Int, _ trabajo: (Sesion) async throws -> Void) async throws {
        let sesion = try await auth.sesionValida()
        guard sesion.userId == uid else { throw ErrorSync.sinCuenta }
        do {
            try await trabajo(sesion)
        } catch ErrorRed.noAutorizado {
            guard vigente(gen) else { throw CancellationError() }
            let nueva = try await auth.sesionValida(forzarRenovacion: true)
            guard nueva.userId == uid, vigente(gen) else { throw ErrorSync.sinCuenta }
            try await trabajo(nueva)
        }
    }

    private func traerYSubir(sesion: Sesion, uid: String, gen: Int) async throws {
        // Si otro cliente escribe el mismo bloque entre la lectura y la escritura, el servidor no escribe y se vuelve a
        // empezar sobre lo nuevo: las operaciones se aplican otra vez encima, así no se pisa lo que hizo el otro.
        var intento = 0
        var fila = FilaRemota(datos: Data(), actualizado: nil)
        var base = DocumentoBitacora.vacio
        var lote: [OperacionPendiente] = []
        while true {
            // Sin fila todavía (cuenta nueva): se parte de un documento vacío y huellas vacías; guardar_bitacora la crea.
            let leida = try await remoto.leerFila(sesion: sesion) ?? FilaRemota(datos: Data("{}".utf8), actualizado: nil, huellas: [:])
            guard vigente(gen) else { throw CancellationError() }
            fila = leida
            let nube = try DocumentoBitacora(datos: fila.datos)
            // 0.22: lo que no cambió en la nube ya estaba analizado en el documento visible; se aprovecha.
            // Solo de la misma cuenta.
            nube.heredarAnalizados(de: visible?.uid == uid ? visible?.doc : aplicado?.uid == uid ? aplicado?.doc : nil)
            let cola = try await almacen.estado(uid: uid).pendientes
            lote = tope.map { Array(cola.prefix($0)) } ?? cola
            base = nube
            guard !lote.isEmpty else { break }
            let (resultado, parche) = AplicarOperaciones.sobre(nube, lote.map(\.operacion))
            base = resultado
            guard !parche.isEmpty else { break }
            guard vigente(gen) else { throw CancellationError() }
            let respuesta: ResultadoMezcla
            do {
                if let huellas = fila.huellas {
                    respuesta = try await remoto.mezclar(parche: parche, huellas: huellas, sesion: sesion)
                } else {
                    var esperado: [String: JSONValue?] = [:]
                    for k in parche.keys { esperado[k] = .some((try? nube.valor(de: k)) ?? nil) }
                    respuesta = try await remoto.mezclar(parche: parche, esperado: esperado, sesion: sesion)
                }
            } catch ErrorServidor.rechazado(_) {
                // La nube no admite los datos de algún cambio y repetirlo daría lo mismo: el lote se parte por la mitad
                // hasta dar con él, ese se aparta y los demás siguen.
                guard vigente(gen) else { throw CancellationError() }
                if lote.count > 1 {
                    tope = lote.count / 2
                } else {
                    try await apartarRechazado(lote[0], cola: cola, nube: nube, uid: uid)
                    tope = nil
                }
                continue
            }
            switch respuesta {
            case .aplicada(let protegida):
                informe.escrituraProtegida = protegida
            case .conflicto:
                intento += 1
                if intento < 4 { continue }
                throw ErrorSync.conflicto
            }
            break
        }
        let ahora = Date()
        // 0.22: si la nube trae lo mismo que ya había y no se subió nada, no se reescribe la copia ni cambia la revisión:
        // antes cada vuelta a la app reescribía base.json y todas las pantallas volvían a calcularse enteras.
        if lote.isEmpty, await almacen.leerBase(uid: uid) == fila.datos {
            try await almacen.actualizarEstado(uid: uid) {
                $0.actualizadoNube = fila.actualizado
                $0.ultimaSincronizacion = ahora
                $0.ultimoError = nil
            }
            guard vigente(gen) else { return }
            informe.ultimaSincronizacion = ahora
            informe.actualizadoNube = fila.actualizado
            return
        }
        // A partir de aquí el servidor ya tiene el cambio: aunque la vista ya no sea vigente, se guarda la base y se
        // quita el lote de la cola para no dejarlo a medias. Lo que se encoló mientras tanto se queda.
        // Lo último que vieron las pantallas, para no subir `revision` si tras confirmar el documento es idéntico.
        let vistoAntes = visible?.uid == uid ? visible?.doc : nil
        try await almacen.guardarBase(lote.isEmpty ? fila.datos : base.serializado(), uid: uid)
        // La base nueva ya está analizada (y con lo heredado): documentoVisible parte de ella y aplica solo lo que se
        // encoló durante el ciclo, en vez de volver a leer y analizar base.json.
        aplicado = (uid, await almacen.versionBase, [], base)
        let hechas = Set(lote.map(\.id))
        let propuestas = lote.compactMap(\.operacion.refBandeja)
        var quedan = 0
        try await almacen.actualizarEstado(uid: uid) {
            $0.pendientes.removeAll { hechas.contains($0.id) }
            $0.confirmadasRecientes = Array(($0.confirmadasRecientes + hechas).suffix(200))
            // 0.23 (auditoría): tras subir, la hora de la fila leída es la de antes de la escritura; se espera a la
            // siguiente lectura en vez de enseñar una hora atrasada.
            if lote.isEmpty { $0.actualizadoNube = fila.actualizado }
            if !propuestas.isEmpty { $0.bandejaPorBorrar = Array((($0.bandejaPorBorrar ?? []) + propuestas).suffix(400)) }
            $0.ultimaSincronizacion = ahora
            $0.ultimoError = nil
            quedan = $0.pendientes.count
        }
        guard vigente(gen) else { return }
        // El lote iba partido: el resto sale en la vuelta siguiente.
        if tope != nil { if quedan > 0 { otraVuelta = true } else { tope = nil } }
        informe.ultimaSincronizacion = ahora
        if lote.isEmpty { informe.actualizadoNube = fila.actualizado }
        informe.pendientes = quedan
        // 3.2: cada cambio subía `revision` dos veces (al encolar y al confirmarlo la nube) y todas las pantallas vivas se
        // recalculaban otra vez para pintar lo mismo. Si no queda nada en cola y el documento confirmado tiene los mismos
        // bytes que el que ya se veía, no hay nada nuevo que pintar.
        if !(quedan == 0 && vistoAntes == base) { informe.revision += 1 }
        // El resumen de «estado.», fuera del actor (recorre todos los bytes); sale con el informe que publica el ciclo.
        let guardada = base
        let resumen = await Task.detached(priority: .utility) { ResumenDocumento(guardada) }.value
        if vigente(gen) { informe.resumen = resumen }
    }

    // Aparta el cambio rechazado y los que solo tenían efecto gracias a él: sin él, la nube los daría por hechos sin
    // haber cambiado nada y se perderían callados.
    private func apartarRechazado(_ malo: OperacionPendiente, cola: [OperacionPendiente], nube: DocumentoBitacora, uid: String) async throws {
        var fuera: [(OperacionPendiente, CambioApartado.Motivo)] = [(malo, .rechazado)]
        var con = AplicarOperaciones.sobre(nube, [malo.operacion]).0
        var sin = nube
        for p in cola where p.id != malo.id {
            let (docCon, parcheCon) = AplicarOperaciones.sobre(con, [p.operacion])
            let (docSin, parcheSin) = AplicarOperaciones.sobre(sin, [p.operacion])
            if !parcheCon.isEmpty, parcheSin.isEmpty { fuera.append((p, .dependiente)) } else { sin = docSin }
            con = docCon
        }
        Registro.sync.error("La nube rechazó un cambio: se aparta (\(fuera.count, privacy: .public)).")
        try await almacen.apartar(fuera, uid: uid)
        await contarCola(uid)
    }

    private func programarReintento(_ gen: Int) {
        guard gen == generacion else { return }
        intentos += 1
        let espera = min(pow(2, Double(min(intentos, 8))) * esperaBase, 300) * Double.random(in: 0.8...1.2)
        reintento = Task { [weak self] in
            try? await Task.sleep(for: .seconds(espera))
            guard !Task.isCancelled else { return }
            await self?.sincronizar()
        }
    }

    private func publicar() { continuacion.yield(informe) }

    static func reintentable(_ e: Error) -> Bool {
        switch e {
        case ErrorRed.sinConexion, ErrorSync.conflicto: return true
        case ErrorRed.servidor(let c): return c >= 500 || c == 429
        default: return false
        }
    }

    static func mensaje(_ e: Error) -> String {
        switch e {
        case ErrorSync.conflicto: return "otro dispositivo está escribiendo a la vez. se reintenta solo."
        case ErrorServidor.sinActualizar: return "el servidor necesita actualizarse: tus cambios esperan en este iPhone."
        case ErrorRed.servidor(404): return "tu cuenta aún no tiene datos en la nube."
        case ErrorRed.servidor(let c): return "el servidor respondió \(c)."
        case ErrorRed.noAutorizado: return "la nube no deja leer tus datos."
        case ErrorRed.respuestaInvalida, is ErrorJSON: return "llegaron datos que no se entienden."
        case is DecodingError, is CocoaError: return "no se pudo leer la copia de este iPhone."
        case let a as ErrorAuth: return a.mensaje
        default: return "no se pudo sincronizar."
        }
    }
}
