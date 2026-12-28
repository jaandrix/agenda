import Foundation

struct EstadoAlmacen: Codable, Sendable, Equatable {
    var version = 1
    var actualizadoNube: String?
    var ultimaSincronizacion: Date?
    var ultimoError: String?
    var pendientes: [OperacionPendiente] = []
    var confirmadasRecientes: [UUID] = []
    // Opcionales para que los archivos de versiones anteriores, que no las llevan, se sigan leyendo.
    // Filas de la bandeja del conector ya confirmadas por la nube y aún sin borrar del servidor.
    var bandejaPorBorrar: [String]?
    // Desde cuándo espera esta cola a que su cuenta vuelva a entrar.
    var sinSesionDesde: Date?
}

// El equivalente de la copia en IndexedDB de la web: por usuario, en archivos con protección de datos. `base.json` es
// la última fila confirmada por la nube, byte a byte; `estado.json`, la cola y el diagnóstico; `apartadas.json`, los
// cambios que no se pudieron subir y esperan a que el usuario decida.
actor AlmacenLocal {
    private let raiz: URL
    private let fm = FileManager.default
    // Copia en memoria de base.json y estado.json (0.18, rendimiento): cada pantalla pedía el documento y se leía y
    // descodificaba del disco cada vez. Toda escritura pasa por aquí, así que la memoria nunca va por detrás del disco.
    private var memoriaBase: [String: Data] = [:]
    private var memoriaEstado: [String: EstadoAlmacen] = [:]
    private var memoriaApartadas: [String: [CambioApartado]] = [:]
    private(set) var version = 0
    // Solo cambia con base.json: documentoVisible reutiliza la base ya analizada mientras no cambie.
    private(set) var versionBase = 0

    init(raiz: URL? = nil) {
        if let raiz {
            self.raiz = raiz
        } else {
            let soporte = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            self.raiz = soporte.appendingPathComponent("BitacoraNativa", isDirectory: true)
        }
    }

    private func carpeta(_ uid: String) throws -> URL {
        // El uid viene de Supabase, pero se limpia igual para que nunca forme una ruta fuera de la carpeta.
        let limpio = uid.filter { $0.isLetter || $0.isNumber || $0 == "-" }
        guard !limpio.isEmpty else { throw CocoaError(.fileWriteInvalidFileName) }
        let u = raiz.appendingPathComponent(limpio, isDirectory: true)
        if !fm.fileExists(atPath: u.path) {
            try fm.createDirectory(at: u, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
            var valores = URLResourceValues()
            valores.isExcludedFromBackup = true
            var copia = u
            try? copia.setResourceValues(valores)
        }
        return u
    }

    private func escribir(_ d: Data, en url: URL) throws {
        try d.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    func guardarBase(_ datos: Data, uid: String) throws {
        version += 1
        versionBase += 1
        memoriaBase[uid] = nil
        try escribir(datos, en: carpeta(uid).appendingPathComponent("base.json"))
        memoriaBase[uid] = datos
    }

    func leerBase(uid: String) -> Data? {
        if let d = memoriaBase[uid] { return d }
        guard let u = try? carpeta(uid).appendingPathComponent("base.json"), let d = try? Data(contentsOf: u) else { return nil }
        memoriaBase[uid] = d
        return d
    }

    // Si estado.json existe pero no se puede leer, se lanza error en vez de empezar de cero: dentro puede haber cambios
    // sin subir, y escribir encima los borraría. Si se lee pero algo no se entiende, se rescata lo demás.
    func estado(uid: String) throws -> EstadoAlmacen {
        if let e = memoriaEstado[uid] { return e }
        let u = try carpeta(uid).appendingPathComponent("estado.json")
        guard fm.fileExists(atPath: u.path) else { return EstadoAlmacen() }
        let datos = try Data(contentsOf: u)
        let e: EstadoAlmacen
        if let entero = try? AlmacenLocal.decodificador.decode(EstadoAlmacen.self, from: datos) {
            e = entero
        } else {
            e = try rescatarEstado(datos, archivo: u, uid: uid)
        }
        memoriaEstado[uid] = e
        return e
    }

    // Un cambio que esta versión no entiende bloqueaba la cola entera. Se leen uno a uno y lo que no se entiende se
    // aparta tal cual. Primero se escribe lo apartado y después la cola: un cierre a medias lo repite, no lo pierde.
    private func rescatarEstado(_ datos: Data, archivo u: URL, uid: String) throws -> EstadoAlmacen {
        guard var raiz = (try? LectorJSON.valor(datos))?.objeto, raiz["pendientes"] == nil || raiz["pendientes"]?.lista != nil else {
            try anotarApartadas([apartarArchivo(u)], uid: uid)
            return EstadoAlmacen()
        }
        let cola = raiz["pendientes"]?.lista ?? []
        raiz["pendientes"] = .array([])
        var e = (try? AlmacenLocal.decodificador.decode(EstadoAlmacen.self, from: EscritorJSON.datos(.object(raiz)))) ?? EstadoAlmacen()
        var fuera: [CambioApartado] = []
        for x in cola {
            let texto = EscritorJSON.texto(x)
            if let p = try? AlmacenLocal.decodificador.decode(OperacionPendiente.self, from: Data(texto.utf8)) {
                e.pendientes.append(p)
            } else {
                fuera.append(CambioApartado(id: x["id"]?.texto ?? texto, motivo: .ilegible, crudo: texto, cuando: Date()))
            }
        }
        if !fuera.isEmpty { try anotarApartadas(fuera, uid: uid) }
        version += 1
        try escribir(AlmacenLocal.codificador.encode(e), en: u)
        return e
    }

    private func apartarArchivo(_ u: URL) throws -> CambioApartado {
        let nombre = "ilegible-\(UUID().uuidString).json"
        try fm.moveItem(at: u, to: u.deletingLastPathComponent().appendingPathComponent(nombre))
        return CambioApartado(id: nombre, motivo: .archivo, crudo: nombre, cuando: Date())
    }

    func apartadas(uid: String) throws -> [CambioApartado] {
        if let a = memoriaApartadas[uid] { return a }
        let u = try carpeta(uid).appendingPathComponent("apartadas.json")
        guard fm.fileExists(atPath: u.path) else { return [] }
        let datos = try Data(contentsOf: u)
        if let lista = try? AlmacenLocal.decodificador.decode([CambioApartado].self, from: datos) {
            memoriaApartadas[uid] = lista
            return lista
        }
        let lista = [try apartarArchivo(u)]
        try guardarApartadas(lista, uid: uid)
        return lista
    }

    private func guardarApartadas(_ lista: [CambioApartado], uid: String) throws {
        memoriaApartadas[uid] = nil
        try escribir(AlmacenLocal.codificador.encode(lista), en: carpeta(uid).appendingPathComponent("apartadas.json"))
        memoriaApartadas[uid] = lista
    }

    private func anotarApartadas(_ nuevas: [CambioApartado], uid: String) throws {
        var lista = try apartadas(uid: uid)
        for n in nuevas where !lista.contains(where: { $0.id == n.id }) { lista.append(n) }
        try guardarApartadas(lista, uid: uid)
    }

    // Saca cambios de la cola y los deja apartados. Mismo orden que al rescatar: antes se escribe dónde quedan.
    func apartar(_ cambios: [(OperacionPendiente, CambioApartado.Motivo)], uid: String) throws {
        var nuevas: [CambioApartado] = []
        for (p, motivo) in cambios {
            let datos = try AlmacenLocal.codificador.encode(p)
            nuevas.append(CambioApartado(id: p.id.uuidString, motivo: motivo, crudo: String(decoding: datos, as: UTF8.self), cuando: Date()))
        }
        try anotarApartadas(nuevas, uid: uid)
        let ids = Set(cambios.map { $0.0.id })
        try actualizarEstado(uid: uid) { $0.pendientes.removeAll { ids.contains($0.id) } }
    }

    // Devuelve a la cola, en su orden, lo que esta versión sabe leer. Lo demás sigue apartado.
    func reintentarApartadas(uid: String) throws {
        let lista = try apartadas(uid: uid)
        var vuelven: [OperacionPendiente] = []
        var siguen: [CambioApartado] = []
        for a in lista {
            if a.motivo != .archivo, let p = try? AlmacenLocal.decodificador.decode(OperacionPendiente.self, from: Data(a.crudo.utf8)) {
                vuelven.append(p)
            } else {
                siguen.append(a)
            }
        }
        guard !vuelven.isEmpty else { return }
        try actualizarEstado(uid: uid) { e in
            let ya = Set(e.pendientes.map(\.id))
            e.pendientes.append(contentsOf: vuelven.filter { !ya.contains($0.id) })
        }
        try guardarApartadas(siguen, uid: uid)
    }

    func descartarApartada(_ id: String, uid: String) throws {
        var lista = try apartadas(uid: uid)
        guard let n = lista.firstIndex(where: { $0.id == id }) else { return }
        let a = lista.remove(at: n)
        // Si venía de la bandeja, se descarta también su propuesta: si no, volvería a aplicarse sola.
        if let ref = a.refBandeja {
            try actualizarEstado(uid: uid) { $0.bandejaPorBorrar = ($0.bandejaPorBorrar ?? []) + [ref] }
        }
        try guardarApartadas(lista, uid: uid)
        if a.motivo == .archivo { try? fm.removeItem(at: carpeta(uid).appendingPathComponent((a.crudo as NSString).lastPathComponent)) }
    }

    // MARK: colas que esperan a que su cuenta vuelva a entrar

    // La sesión dejó de valer sin que el usuario saliera: se borra la copia de sus datos y se guarda solo lo que aún no
    // ha subido, en la carpeta de esa cuenta (otra nunca la abre). Devuelve cuántos cambios quedan.
    func conservarCola(_ uid: String, ahora: Date = Date()) -> Int {
        guard let e = try? estado(uid: uid) else { return 0 }
        let cambios = e.pendientes.count + ((try? apartadas(uid: uid)) ?? []).count
        guard cambios > 0 else {
            borrarUsuario(uid)
            return 0
        }
        version += 1
        versionBase += 1
        memoriaBase[uid] = nil
        if let u = try? carpeta(uid) { try? fm.removeItem(at: u.appendingPathComponent("base.json")) }
        try? actualizarEstado(uid: uid) { $0.sinSesionDesde = ahora }
        return cambios
    }

    static let diasConservada = 30

    // Cuántos cambios esperan de cuentas sin sesión. Lo que lleva más de `diasConservada` se borra: no se quedan datos
    // de alguien para siempre en un iPhone en el que ya no entra.
    func cambiosConservados(ahora: Date = Date()) -> Int {
        var total = 0
        for uid in cuentasGuardadas() {
            guard let e = try? estado(uid: uid), let desde = e.sinSesionDesde else { continue }
            if ahora.timeIntervalSince(desde) > Double(AlmacenLocal.diasConservada) * 86400 {
                borrarUsuario(uid)
            } else {
                total += e.pendientes.count + ((try? apartadas(uid: uid)) ?? []).count
            }
        }
        return total
    }

    func borrarConservadas() {
        for uid in cuentasGuardadas() {
            if let e = try? estado(uid: uid), e.sinSesionDesde != nil { borrarUsuario(uid) }
        }
    }

    private func cuentasGuardadas() -> [String] {
        ((try? fm.contentsOfDirectory(at: raiz, includingPropertiesForKeys: nil)) ?? [])
            .filter { fm.fileExists(atPath: $0.appendingPathComponent("estado.json").path) }
            .map(\.lastPathComponent)
    }

    func actualizarEstado(uid: String, _ cambio: (inout EstadoAlmacen) -> Void) throws {
        var e = try estado(uid: uid)
        cambio(&e)
        version += 1
        memoriaEstado[uid] = nil
        try escribir(AlmacenLocal.codificador.encode(e), en: carpeta(uid).appendingPathComponent("estado.json"))
        memoriaEstado[uid] = e
    }

    // 0.23 (auditoría): no se calla el fallo. Dos intentos y se comprueba que la carpeta ya no está; false si queda.
    @discardableResult
    func borrarUsuario(_ uid: String) -> Bool {
        version += 1
        versionBase += 1
        memoriaBase[uid] = nil
        memoriaEstado[uid] = nil
        memoriaApartadas[uid] = nil
        guard let u = try? carpeta(uid) else { return true }
        for _ in 0..<2 where fm.fileExists(atPath: u.path) {
            try? fm.removeItem(at: u)
        }
        return !fm.fileExists(atPath: u.path)
    }

    private static let codificador: JSONEncoder = { let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; return e }()
    private static let decodificador: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()
}

// Identificador del dispositivo para firmar operaciones: aleatorio, no sensible y estable mientras la app esté instalada.
enum Dispositivo {
    static var id: String {
        let k = "bitacora.dispositivo"
        if let v = UserDefaults.standard.string(forKey: k) { return v }
        let v = UUID().uuidString
        UserDefaults.standard.set(v, forKey: k)
        return v
    }
}
