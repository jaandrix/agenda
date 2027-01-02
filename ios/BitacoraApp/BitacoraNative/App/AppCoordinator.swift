import SwiftUI
import Network

enum Pestana: Hashable {
    case inicio, plan, calendario, finanzas, mas
}

// Una sola hoja a la vez: el enum impide dos modales simultáneos.
enum Modal: Identifiable, Equatable {
    case apuntar(ApuntarInicial)
    case tarea(EditorTarea)
    case evento(EditorEvento)
    case movimiento(String, tipo: String, cuenta: String? = nil)
    case editarMovimiento(Movimiento)
    case ficha(EventoDia, dia: LocalDay)
    case tiempo
    var id: String {
        switch self {
        case .ficha(let e, let d): return "ficha:\(e.id):\(d.iso)"
        case .tiempo: return "tiempo"
        case .editarMovimiento(let m): return "editar:\(m.id)"
        case .movimiento(let id, _, _): return "movimiento:\(id)"
        case .evento(let e): return "evento:\(e.id)"
        case .apuntar(let a): return "apuntar:\(a.id)"
        case .tarea(let t): return "tarea:\(t.id)"
        }
    }
}

struct EditorTarea: Identifiable, Equatable {
    let id: String
    let nueva: Bool
    let dia: LocalDay?
    var titulo = ""
    var hora: String?
    var notas = ""
    var deTrabajo = false
    var prioridad: String?
}

enum FaseApp: Equatable {
    case arrancando
    case sinSesion(aviso: String?)
    case lista
}

// Los servicios se crean una vez y se comparten; las vistas no los ven, solo los modelos.
struct AppEnvironment {
    let cliente: ClienteSupabase
    let auth: AuthRepository
    let almacen: AlmacenLocal
    let sync: SyncEngine
    let servicios: ServiciosRemotos

    static func real() -> AppEnvironment {
        let cliente = ClienteSupabase()
        let auth = AuthSupabase(cliente: cliente)
        let almacen = AlmacenLocal()
        let sync = SyncEngine(auth: auth, remoto: RemotoSupabase(cliente: cliente), almacen: almacen)
        return AppEnvironment(cliente: cliente, auth: auth, almacen: almacen, sync: sync, servicios: ServiciosRemotos(cliente: cliente, auth: auth))
    }
}

@MainActor
@Observable
final class AppCoordinator {
    let entorno: AppEnvironment
    private(set) var fase: FaseApp = .arrancando
    private(set) var sesion: Sesion?
    var pestana: Pestana = .inicio {
        didSet {
            guard pestana != oldValue else { return }
            Fluidez.vigilar("abrir " + Medidas.nombre(pestana))
            apuntarPantalla()
            if pestana == .finanzas { antesDeFinanzas = oldValue; desliz.entrar(desde: oldValue) }
            else if oldValue == .finanzas, !desliz.saliendo { desliz.reiniciar() }
            if !paso.cambiando { paso.parar() }
        }
    }
    // Finanzas no tiene hueco en la barra: lleva su botón de volver, a donde estabas.
    @ObservationIgnored private var antesDeFinanzas: Pestana = .mas
    let desliz = DeslizFinanzas()
    let paso = PasoPestanas()
    /// Si se ve la pestaña a la que pertenece una pantalla (las hojas no cuelgan de ninguna: siempre). Mientras Finanzas sale
    /// sigue a la vista: si no, volvería a «cuentas.» y arriba delante de los ojos.
    func seVe(_ p: Pestana?) -> Bool {
        guard let p else { return true }
        return pestana == p || (p == .finanzas && desliz.activo)
    }
    // Con «apuntar.» abierto, y hasta que su teclado termina de bajar, lo de detrás no se recoloca.
    var fondoFijo = false
    // 3.17: el mar del día de Inicio (lo pinta el armazón, detrás de la barra) y si la lista va bajada.
    var mar = MarDia()
    var marEncogido = false
    var fondoQuieto: Bool {
        if case .apuntar = modal { return true }
        return fondoFijo
    }
    func volverDeFinanzas() {
        guard pestana == .finanzas else { return }
        let destino = antesDeFinanzas
        desliz.salir(a: destino) { [weak self] in self?.pestana = destino }
    }
    func arrastrarFinanzas(_ parte: CGFloat) { if pestana == .finanzas { desliz.arrastrar(parte, sobre: antesDeFinanzas) } }
    var modal: Modal?
    // Lo que aún no es nativo: su página concreta de la web, a pantalla completa.
    var web: URL?
    // La pila de «más.»: los apartados se abren por su vista de la web («transporte», «events»...).
    var rutaMas: [String] = [] { didSet { if rutaMas != oldValue { apuntarPantalla(); if let v = rutaMas.last { Fluidez.vigilar("abrir " + Apartados.nombre(v)) } } } }
    private func apuntarPantalla() {
        MedidorDesplazar.compartido.pantalla = pestana == .mas ? (rutaMas.last.map(Apartados.nombre) ?? "menú") : Medidas.nombre(pestana)
    }
    private(set) var bloqueada = false
    private(set) var velo = false
    private(set) var intenciones: [IntencionEntrante]
    // 0.21: el informe de la nube en piezas observadas por separado. Antes era un solo valor: cualquier cambio
    // (empezar a traer, una hora nueva, el resumen) avisaba a todas las pantallas que leían `revision`.
    private(set) var revision = 0
    private(set) var estadoSync: EstadoSync = .reposo
    private(set) var pendientes = 0
    private(set) var apartadas = 0
    // Solo para «estado.»: lo lee todo.
    private(set) var detalleSync = InformeSync()
    var informe: InformeSync { detalleSync }

    private func recibir(_ i: InformeSync) {
        if i.revision != revision { revision = i.revision }
        if i.estado != estadoSync { estadoSync = i.estado }
        if i.pendientes != pendientes { pendientes = i.pendientes }
        if i.apartadas != apartadas {
            // Nunca callado: el cambio ya no se ve en las pantallas.
            if i.apartadas > apartadas { avisar("hay cambios que no se han podido subir: están en «estado.».", error: true) }
            apartadas = i.apartadas
        }
        if i != detalleSync { detalleSync = i }
    }
    var avisoCola: String?
    // Una línea breve tras apuntar algo; se va sola.
    private(set) var aviso: AvisoApp?
    @ObservationIgnored private var tareaAviso: Task<Void, Never>?

    func avisar(_ texto: String, error: Bool = false) { avisar(AvisoApp(titulo: texto, error: error)) }

    func avisar(_ a: AvisoApp) {
        VentanaAviso.ensenar(self)
        aviso = a
        if a.conVer { Haptica.suave() }
        // Aquí y no en la vista: se vuelve a pintar al desbloquear y VoiceOver lo diría otra vez.
        UIAccessibility.post(notification: .announcement, argument: a.leido)
        tareaAviso?.cancel()
        tareaAviso = Task { [weak self] in
            try? await Task.sleep(for: .seconds(a.segundos))
            guard !Task.isCancelled else { return }
            self?.quitarAviso()
        }
    }

    func quitarAviso() {
        aviso = nil
        tareaAviso?.cancel()
        // La ventana espera a que la tarjeta termine de salir.
        tareaAviso = Task {
            try? await Task.sleep(for: .seconds(0.35))
            guard !Task.isCancelled else { return }
            VentanaAviso.esconder()
        }
    }

    // Con algo abierto (un editor a medias, por ejemplo) la bandeja sale encima: cambiar de pantalla no lo cierra y
    // cerrarlo perdería lo escrito.
    func verAviso() {
        quitarAviso()
        if let cima = VentanaAviso.cima, modal != nil || cima.presentingViewController != nil {
            cima.present(UIHostingController(rootView: HojaPropuestas().hojaBitacora().environment(self)), animated: true)
        } else {
            abrirApartado("bandeja")
        }
    }

    // El + de la barra y el de cada día: la hoja de apuntar con la fecha de ese día.
    func abrirApuntar(dia: LocalDay? = nil) {
        Medidas.empezar("apuntar: abrir la hoja")
        modal = .apuntar(ApuntarInicial(fechaBase: dia))
    }

    // 3.5: el acceso «hoy.» del icono; Inicio lo escucha y vuelve del día elegido a hoy.
    private(set) var volverAHoy = 0
    @ObservationIgnored private var accesoPendiente: AccesoIcono?
    // El código de una pantalla que espera (el QR de appbitacora.es/p). No va a la cola: caduca al cerrar esa pantalla.
    @ObservationIgnored private var pantallaPendiente: String?
    var pantalla: PantallaEsperando?

    // Sube a la raíz de una pestaña al tocarla otra vez (las vistas la escuchan con su ScrollViewReader).
    private(set) var subir: [Pestana: Int] = [:]
    @ObservationIgnored private(set) var uso = UsoApartados()

    // Un toque en la barra. En «menú.», el segundo toque vacía `rutaMas` y vuelve a la raíz.
    @ObservationIgnored private var ultimoToque: (Pestana, Date)?

    func tocarPestana(_ p: Pestana) {
        let ahora = Date()
        let seguido = ultimoToque.map { $0.0 == p && ahora.timeIntervalSince($0.1) < 1.2 } ?? false
        ultimoToque = (p, ahora)
        let r = Navegacion.tocar(p, actual: pestana, ruta: rutaMas, seguido: seguido)
        if r.ruta != rutaMas { rutaMas = r.ruta }
        pestana = r.pestana
        if r.subir { subir[p, default: 0] += 1 }
    }

    // Abrir un apartado desde el menú, el selector rápido o la búsqueda: pestaña, página nativa o su web.
    func abrirApartado(_ vista: String) {
        anotarUso(vista)
        if let p = MasView.pestanas[vista] { pestana = p; return }
        if MasView.paginas.contains(vista) { pestana = .mas; rutaMas = [vista]; return }
        web = Apartados.webURL(vista)
    }

    func anotarUso(_ vista: String) {
        uso.anotar(vista)
        if let uid = sesion?.userId { uso.guardar(uid) }
    }

    private(set) var letra: EscalaLetra
    func ponerLetra(_ l: EscalaLetra) {
        LetraActiva.elegida = l
        letra = l
        if let uid = sesion?.userId { UserDefaults.standard.set(l.rawValue, forKey: "bitacora.letra.\(uid)") }
    }

    private(set) var bloqueoActivo: Bool
    private(set) var tema: TemaElegido
    private(set) var permisosTemas = PermisosTemas()

    @ObservationIgnored private let cola = ColaIntenciones()
    @ObservationIgnored private var escuchaSync: Task<Void, Never>?
    @ObservationIgnored private var pidiendoBiometria = false
    @ObservationIgnored private let red = NWPathMonitor()
    @ObservationIgnored private var habiaRed = true

    init(entorno: AppEnvironment = .real()) {
        self.entorno = entorno
        bloqueoActivo = UserDefaults.standard.bool(forKey: "bitacora.bloqueo")
        // 2.0: un solo tema hasta que esté pulido; lo guardado se ignora (no se borra, por si vuelven los demás).
        let t = TemaElegido.unico
        tema = t
        letra = .normal
        intenciones = ColaIntenciones().leer()
        TemaActivo.elegido = t
    }

    func arrancar() async {
        ArchivosTemporales.limpiarTodo()
        BuzonAccesos.entregar = { [weak self] in self?.recibirAcceso($0) }
        if let a = BuzonAccesos.pendiente { BuzonAccesos.pendiente = nil; accesoPendiente = a }
        escucharSync()
        vigilarRed()
        if let s = await entorno.auth.sesionGuardada() {
            // Con sesión guardada se entra ya con la copia local y la nube se comprueba a la vez.
            sesion = s
            temaDeCuenta(s.userId)
            bloqueada = bloqueoActivo
            await entorno.sync.iniciar(uid: s.userId)
            fase = .lista
            if bloqueada { await desbloquear() }
            Task { await entorno.sync.sincronizar() }
            precalentarFinanzas()
        } else {
            // También lo que dejó una versión anterior o una sesión que caducó con la app cerrada.
            await LimpiezaLocal.alSalir(nil)
            cambiosConservados = await entorno.almacen.cambiosConservados()
            fase = .sinSesion(aviso: nil)
        }
        atenderIntenciones()
    }

    // 0.22: el motor de Finanzas (JavaScriptCore) se carga cuando Inicio ya está pintado, a baja prioridad, y solo si
    // Finanzas está a la vista. Antes se cargaba al abrir la pestaña por primera vez.
    private func precalentarFinanzas() {
        Task(priority: .utility) { await InterpreteApuntar.compartido.precalentar() }
        Task(priority: .utility) { [weak self] in
            try? await Task.sleep(for: .seconds(8))
            if let self, self.sesion != nil { await MemoriaObjetivos.repasoDelDia(self) }
        }
        Task(priority: .utility) { [weak self] in
            try? await Task.sleep(for: .seconds(2.5))
            guard let self, self.sesion != nil, let doc = await self.documentoVisible(), Apartados.visible("finances", doc) else { return }
            // 3.9.0: con Finanzas en Swift y este estado ya preparado otra vez, no hace falta arrancar JavaScriptCore.
            let uid = self.sesion?.userId
            if CalculoFinanzas.todasActivas, await VigenciaFinanzas.fuera({ VigenciaFinanzas.preparado(doc, uid: uid) && VigenciaFinanzas.extrasVigentes(doc, uid: uid) }) { return }
            await MotorFinanzas.compartido.precalentar(doc)
        }
    }

    func entrar(email: String, contrasena: String) async throws {
        await abrir(con: try await entorno.auth.entrar(email: email, contrasena: contrasena))
    }

    func verificar(codigo: String) async throws {
        await abrir(con: try await entorno.auth.verificar(codigo: codigo))
    }

    func olvidarCodigo() async { await entorno.auth.olvidarCodigo() }

    private func abrir(con s: Sesion) async {
        sesion = s
        temaDeCuenta(s.userId)
        await entorno.sync.iniciar(uid: s.userId)
        fase = .lista
        pestana = .inicio
        Task { await entorno.sync.sincronizar() }
        precalentarFinanzas()
        atenderIntenciones()
    }

    // Los cambios sin subir que se perderían al cerrar sesión: mientras no sea nil, se pregunta (ver RaizView).
    var cambiosAlSalir: Int?
    private(set) var saliendo = false
    // Los de cuentas cuya sesión caducó: esperan en este iPhone a que vuelvan a entrar (ver LoginView).
    private(set) var cambiosConservados = 0

    // «cerrar sesión.»: antes de borrar la copia se intenta subir lo pendiente, unos segundos como mucho. Si queda algo,
    // decide el usuario.
    func pedirSalida(espera: Double = 8) async {
        guard !saliendo else { return }
        saliendo = true
        defer { saliendo = false }
        let sync = entorno.sync
        if await sync.cambiosSinSubir() > 0 {
            avisar("subiendo lo que falta antes de salir.")
            await conLimite(espera) { await sync.subirPendientes() }
            let quedan = await sync.cambiosSinSubir()
            if quedan > 0 {
                cambiosAlSalir = quedan
                return
            }
        }
        await salir()
    }

    // Sale ya y borra la copia de este iPhone, con lo que no haya subido.
    func salir() async {
        let uid = sesion?.userId
        let limpio = await entorno.sync.detener(borrandoUsuario: uid)
        await entorno.auth.salir()
        await soltarCuenta(uid)
        fase = .sinSesion(aviso: limpio ? nil : "no se pudo borrar del todo la copia de este iphone: entra y vuelve a salir.")
    }

    // La nube ya no acepta la sesión (contraseña cambiada, cerrada desde otro dispositivo): se borra la copia, pero lo que
    // no ha subido espera a que la misma cuenta vuelva a entrar.
    private func sesionCaducada() async {
        guard let uid = sesion?.userId else { return }
        sesion = nil
        await entorno.sync.detenerConservandoCola(de: uid)
        await soltarCuenta(uid, conservarBorrador: true)
        fase = .sinSesion(aviso: ErrorAuth.sesionRevocada.mensaje)
    }

    private func soltarCuenta(_ uid: String?, conservarBorrador: Bool = false) async {
        sesion = nil
        // Las reprogramaciones en espera pondrían otra vez los avisos que se quitan ahora.
        for t in [tareaAvisos, tareaRecordatorios] {
            t?.cancel()
            _ = await t?.value
        }
        await LimpiezaLocal.alSalir(uid, conservarBorrador: conservarBorrador)
        bloqueada = false
        quitarAviso()
        cambiosAlSalir = nil
        modal = nil
        web = nil
        rutaMas = []
        cambiosConservados = await entorno.almacen.cambiosConservados()
    }

    func borrarCambiosConservados() async {
        await entorno.almacen.borrarConservadas()
        cambiosConservados = await entorno.almacen.cambiosConservados()
    }

    func cambiosApartados() async -> [CambioApartado] { await entorno.sync.apartadas() }
    func reintentarApartados() async {
        do { try await entorno.sync.reintentarApartadas() } catch { avisar("no se pudo guardar en este iphone.", error: true) }
    }
    func descartarApartado(_ a: CambioApartado) async {
        do { try await entorno.sync.descartarApartada(a.id) } catch { avisar("no se pudo guardar en este iphone.", error: true) }
    }

    func sincronizar() async { await entorno.sync.sincronizar() }

    // Sube la cola aunque la app pase a segundo plano mientras tanto.
    private func subirConTiempoExtra() {
        let sync = entorno.sync
        let extra = TiempoExtra("subir cambios")
        Task {
            await sync.subirPendientes()
            extra.terminar()
        }
    }

    func encolar(_ op: OperacionBitacora) async throws { try await encolar([op]) }
    // 0.23 (auditoría): guardar sin callar el error. Avisa (también encima de las hojas, ver hojaBitacora) y dice si
    // quedó en la cola: los editores solo se cierran y los campos solo se vacían con true.
    @discardableResult
    func guardar(_ op: OperacionBitacora, fallo: String = "no se pudo guardar en este iPhone.") async -> Bool { await guardar([op], fallo: fallo) }
    @discardableResult
    func guardar(_ ops: [OperacionBitacora], fallo: String = "no se pudo guardar en este iPhone.") async -> Bool {
        do { try await encolar(ops); return true } catch { avisar(fallo, error: true); return false }
    }
    func encolar(_ ops: [OperacionBitacora]) async throws {
        try await entorno.sync.encolar(ops)
        subirConTiempoExtra()
    }

    // 0.23 (auditoría): los toques seguidos de un ajuste se guardan en el orden en que se hicieron (una cadena) y, si uno
    // falla, solo se vuelve atrás si fue el último toque de esa clave: un fallo viejo ya no deshace uno nuevo bueno.
    // true si la vista se queda como está.
    @ObservationIgnored private var cadenaAjustes: Task<Void, Never>?
    @ObservationIgnored private var turnosAjustes: [String: Int] = [:]
    func ponerAjuste(_ clave: String, _ ops: [OperacionBitacora]) async -> Bool {
        let n = (turnosAjustes[clave] ?? 0) + 1
        turnosAjustes[clave] = n
        let anterior = cadenaAjustes
        let t = Task<Bool, Never> {
            await anterior?.value
            do { try await self.encolar(ops); return true } catch { return false }
        }
        cadenaAjustes = Task { _ = await t.value }
        let ok = await t.value
        if !ok { avisar("no se pudo guardar en este iphone.", error: true) }
        return ok || turnosAjustes[clave] != n
    }

    func documentoVisible() async -> DocumentoBitacora? { await entorno.sync.documentoVisible() }
    func documentoVisibleConRevision() async -> (DocumentoBitacora?, Int) { await entorno.sync.documentoVisibleConRevision() }
    func revisionSync() async -> Int { await entorno.sync.revisionActual() }

    func comprobarConservacion() async -> Bool? { await entorno.sync.comprobarConservacion() }

    @ObservationIgnored private var tareaAvisos: Task<Void, Never>?
    func reconciliarAvisos() {
        tareaAvisos?.cancel()
        tareaAvisos = Task { [weak self] in
            try? await Task.sleep(for: .seconds(2))
            guard let self, !Task.isCancelled, let doc = await self.documentoVisible() else { return }
            await AvisosLocales.reconciliar(doc)
        }
    }

    // 0.22: como los avisos, con una espera: marcar cinco cosas seguidas reprogramaba los recordatorios cinco veces,
    // compitiendo por la CPU con el repintado de lo que se acaba de tocar.
    @ObservationIgnored private var tareaRecordatorios: Task<Void, Never>?
    private func reconciliarRecordatorios() {
        tareaRecordatorios?.cancel()
        tareaRecordatorios = Task { [weak self] in
            try? await Task.sleep(for: .seconds(1.5))
            guard let self, !Task.isCancelled, let doc = await self.documentoVisible() else { return }
            await Recordatorios.reconciliar(doc)
        }
    }

    private func escucharSync() {
        guard escuchaSync == nil else { return }
        let flujo = entorno.sync.informes
        escuchaSync = Task { [weak self] in
            for await i in flujo {
                guard let self else { return }
                let revisionAntes = self.revision
                self.recibir(i)
                if !i.sesionRevocada { Task { await BandejaConector.revisar(self) } }
                if !i.sesionRevocada, i.estado == .reposo { Task { await ValorarOcio.revisar(self) } }
                if i.revision != revisionAntes, AvisosLocales.activos { self.reconciliarAvisos() }
                if i.revision != revisionAntes { self.reconciliarRecordatorios() }
                if i.sesionRevocada { await self.sesionCaducada() }
            }
        }
    }

    private func vigilarRed() {
        red.pathUpdateHandler = { [weak self] camino in
            let hay = camino.status == .satisfied
            Task { @MainActor in
                guard let self else { return }
                if hay, !self.habiaRed, self.sesion != nil { Task { await self.entorno.sync.sincronizar() } }
                self.habiaRed = hay
            }
        }
        red.start(queue: DispatchQueue(label: "bitacora.red"))
    }

    // MARK: ciclo de vida

    func cambioDeFase(_ f: ScenePhase) {
        switch f {
        case .active:
            velo = false
            // Lo que dejó un atajo de Siri mientras la app estaba cerrada o en segundo plano.
            let enCola = cola.leer()
            if enCola != intenciones { intenciones = enCola; atenderIntenciones() }
            if bloqueada { Task { await desbloquear() } }
            else if sesion != nil { Task { await entorno.sync.sincronizar() } }
        case .inactive:
            // Antes de que iOS haga la foto del selector de apps.
            velo = true
        case .background:
            velo = true
            if bloqueoActivo, sesion != nil { bloqueada = true }
            if sesion != nil, pendientes > 0 { subirConTiempoExtra() }
        @unknown default:
            break
        }
    }

    func desbloquear() async {
        guard bloqueada, !pidiendoBiometria else { return }
        guard Biometria.disponible else {
            // Sin Face ID ni código en el iPhone no hay con qué bloquear: se apaga para no dejar a nadie fuera.
            ponerBloqueo(false)
            bloqueada = false
            return
        }
        pidiendoBiometria = true
        defer { pidiendoBiometria = false }
        if await Biometria.comprobar(motivo: "abrir bitácora.") {
            bloqueada = false
            if sesion != nil { Task { await entorno.sync.sincronizar() } }
            atenderIntenciones()
        }
    }

    func activarBloqueo(_ si: Bool) async {
        if !si { ponerBloqueo(false); return }
        guard Biometria.disponible else { return }
        if await Biometria.comprobar(motivo: "activar el bloqueo de bitácora.") { ponerBloqueo(true) }
    }

    private func ponerBloqueo(_ si: Bool) {
        bloqueoActivo = si
        UserDefaults.standard.set(si, forKey: "bitacora.bloqueo")
    }

    // El tema es de cada cuenta en este iPhone (la PWA lo guarda en el navegador: no se sincroniza). La primera vez se
    // hereda el que había para todo el iPhone. Un tema que esta cuenta no puede usar vuelve a «sistema».
    func ponerTema(_ t: TemaElegido) {
        // 2.0: solo existe «bitácora.».
        guard t == TemaElegido.unico, t.permitido(permisosTemas) else { return }
        TemaActivo.elegido = t
        tema = t
        UserDefaults.standard.set(t.rawValue, forKey: "bitacora.tema")
        if let uid = sesion?.userId { UserDefaults.standard.set(t.rawValue, forKey: "bitacora.tema.\(uid)") }
    }

    private func temaDeCuenta(_ uid: String) {
        uso = UsoApartados.cargar(uid)
        let l = UserDefaults.standard.string(forKey: "bitacora.letra.\(uid)").flatMap(EscalaLetra.init(rawValue:)) ?? .normal
        if l != letra { LetraActiva.elegida = l; letra = l }
        permisosTemas = PermisosTemasRemotos.guardados(uid)
        let t = TemaElegido.unico
        if t != tema { TemaActivo.elegido = t; tema = t }
        let cliente = entorno.cliente, auth = entorno.auth
        Task { [weak self] in
            guard let p = await PermisosTemasRemotos.leer(uid, cliente: cliente, auth: auth), let self, self.sesion?.userId == uid else { return }
            self.permisosTemas = p
            _ = p
        }
    }

    // MARK: enlaces

    func recibirURL(_ url: URL) {
        let intencion = url.isFileURL ? EnlaceProfundo.desdeArchivo(url) : EnlaceProfundo.interpretar(url)
        guard let intencion else {
            Registro.app.notice("Enlace no admitido, se ignora.")
            return
        }
        if case .presentar(let codigo) = intencion {
            pantallaPendiente = codigo
            atenderIntenciones()
            return
        }
        do {
            try cola.anadir(intencion)
            intenciones = cola.leer()
        } catch {
            // Sin poder guardarla, se atiende ya y se avisa: si la app se cierra antes, se perdería.
            avisoCola = "no se pudo guardar lo recibido en este iPhone. atiéndelo ahora."
            if !intenciones.contains(intencion) { intenciones.append(intencion) }
        }
        atenderIntenciones()
    }

    // Sin sesión, bloqueada o cargando, el acceso espera aquí como las intenciones; «apuntar.» espera además a que no
    // haya otra hoja abierta (no se pisa un editor a medias).
    func recibirAcceso(_ a: AccesoIcono) {
        accesoPendiente = a
        atenderIntenciones()
    }

    private func usarAcceso(_ a: AccesoIcono) {
        switch a {
        case .apuntar: abrirApuntar()
        case .hoy: pestana = .inicio; volverAHoy += 1
        case .plan: pestana = .plan
        case .buscar: pestana = .mas; rutaMas = ["buscar"]
        }
    }

    private func atenderIntenciones() {
        guard fase == .lista, !bloqueada else { return }
        // Con una hoja abierta espera a que se cierre (hojaCerrada): puede haber algo a medio escribir.
        if modal == nil, let codigo = pantallaPendiente {
            pantallaPendiente = nil
            web = nil
            pantalla = PantallaEsperando(codigo: codigo)
            return
        }
        if let a = accesoPendiente, a != .apuntar || modal == nil {
            accesoPendiente = nil
            usarAcceso(a)
        }
        guard modal == nil, let primera = intenciones.first else { return }
        // Gasto o ingreso rápido: va directo al editor de movimientos.
        if case .rapido(let tipo) = primera {
            intenciones = (try? cola.quitar(primera)) ?? intenciones.filter { $0 != primera }
            pestana = .finanzas
            modal = .movimiento(OperacionBitacora.nuevoIdMovimiento(), tipo: tipo.rawValue)
            return
        }
        if case let .apuntar(texto, url) = primera {
            // Siri, los enlaces y «Abrir en» abren la misma hoja que el +, con el texto puesto.
            let t = [texto, url ?? ""].map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.joined(separator: " ")
            modal = .apuntar(ApuntarInicial(texto: String(t.prefix(2000)), intencion: primera))
        }
    }

    func hojaCerrada() {
        guard pantallaPendiente != nil else { return }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(400))
            atenderIntenciones()
        }
    }

    func resolverIntencion(_ i: IntencionEntrante) {
        do {
            intenciones = try cola.quitar(i)
            avisoCola = nil
        } catch {
            intenciones.removeAll { $0 == i }
            avisoCola = "no se pudo actualizar la lista de lo recibido. puede volver a aparecer."
        }
        modal = nil
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(400))
            atenderIntenciones()
        }
    }
}
