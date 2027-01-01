import Foundation

// Solo para las capturas de la portada (BitacoraNativeUITests/CapturasPortadaUITests, workflow ios-capturas.yml): la app
// de verdad con un documento inventado, sin sesión ni nube. Se enciende con la variable BITACORA_DEMO (el documento en
// JSON), que solo pone esa prueba; BITACORA_PESTANA elige la pestaña con la que abre.
enum DemoPortada {
    static var documento: Data? {
        let e = ProcessInfo.processInfo.environment
        // El recorrido usa un documento grande, que no cabe en una variable: va en un archivo.
        if let ruta = e["BITACORA_DEMO_ARCHIVO"] { return try? Data(contentsOf: URL(fileURLWithPath: ruta)) }
        return e["BITACORA_DEMO"].map { Data($0.utf8) }
    }
    static var activa: Bool { documento != nil }

    static var pestana: Pestana? {
        switch ProcessInfo.processInfo.environment["BITACORA_PESTANA"] {
        case "plan": .plan
        case "calendario": .calendario
        case "finanzas": .finanzas
        case "mas": .mas
        case "inicio": .inicio
        default: nil
        }
    }

    // RecorridoUITests: la prueba escribe una orden por línea y aquí se cumplen («pestana plan», «apartado habits»,
    // «menu habits», «medidas»). Así recorre toda la app sin depender de dónde está cada botón.
    @MainActor static func atenderOrdenes(_ c: AppCoordinator) async {
        let e = ProcessInfo.processInfo.environment
        guard let entrada = e["BITACORA_ORDENES"], let salida = e["BITACORA_SALIDA"] else { return }
        let pestanas: [String: Pestana] = ["inicio": .inicio, "plan": .plan, "calendario": .calendario, "finanzas": .finanzas, "mas": .mas]
        Medidas.borrar()
        Repintes.activo = true
        var repintes: [String] = []
        var hechas = 0
        while !Task.isCancelled {
            let lineas = ((try? String(contentsOfFile: entrada, encoding: .utf8)) ?? "").split(separator: "\n").map(String.init)
            for l in lineas.dropFirst(hechas) {
                let p = l.split(separator: " ").map(String.init)
                switch p.first {
                case "pestana": if let t = p.last.flatMap({ pestanas[$0] }) { c.tocarPestana(t) }
                case "apartado": c.abrirApartado(p[1])
                case "menu": c.rutaMas.append(p[1])
                case "apariencia": UserDefaults.standard.set(p[1], forKey: Apariencia.clave)
                // «sitio x»: lo que pase desde ahora se apunta ahí; «repintes x»: lo repintado hasta ahora, a nombre de x.
                case "sitio": VigiaFrenazos.compartido.estoyEn(p.dropFirst().joined(separator: " "))
                case "repintes": repintes.append(Repintes.volcar(p.dropFirst().joined(separator: " ")))
                case "estudio": try? ([VigiaFrenazos.compartido.texto(pilasPorSitio: 400)] + repintes).joined(separator: "\n").write(toFile: salida + ".estudio", atomically: true, encoding: .utf8)
                case "medidas": try? Medidas.texto(cabecera: "recorrido").write(toFile: salida, atomically: true, encoding: .utf8)
                default: break
                }
            }
            hechas = max(hechas, lineas.count)
            try? await Task.sleep(for: .milliseconds(60))
        }
    }

    static func entorno() -> AppEnvironment {
        let cliente = ClienteSupabase()
        let auth = AuthDemo()
        let raiz = FileManager.default.temporaryDirectory.appendingPathComponent("demo-portada-\(UUID().uuidString)", isDirectory: true)
        let almacen = AlmacenLocal(raiz: raiz)
        let sync = SyncEngine(auth: auth, remoto: RemotoDemo(datos: documento ?? Data("{}".utf8)), almacen: almacen)
        return AppEnvironment(cliente: cliente, auth: auth, almacen: almacen, sync: sync, servicios: ServiciosRemotos(cliente: cliente, auth: auth))
    }
}

struct AuthDemo: AuthRepository {
    static let sesion = Sesion(accessToken: "demo", refreshToken: "demo", caduca: .distantFuture,
                               userId: "00000000-0000-4000-8000-0000000000de", email: nil)
    func sesionGuardada() async -> Sesion? { Self.sesion }
    func entrar(email: String, contrasena: String) async throws -> Sesion { Self.sesion }
    func sesionValida(forzarRenovacion: Bool) async throws -> Sesion { Self.sesion }
    func salir() async {}
}

// La «nube» de la demo: devuelve siempre el documento inventado y da por guardado lo que se escribe.
struct RemotoDemo: BitacoraRemoteDataSource {
    let datos: Data
    func leerFila(sesion: Sesion) async throws -> FilaRemota? { FilaRemota(datos: datos, actualizado: nil) }
    func mezclar(parche: [String: JSONValue], esperado: [String: JSONValue?], sesion: Sesion) async throws -> ResultadoMezcla { .aplicada(protegida: true) }
    func mezclar(parche: [String: JSONValue], huellas: [String: String], sesion: Sesion) async throws -> ResultadoMezcla { .aplicada(protegida: true) }
}
