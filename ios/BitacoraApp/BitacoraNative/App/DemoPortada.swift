import Foundation

// Solo para las capturas de la portada (BitacoraNativeUITests/CapturasPortadaUITests, workflow ios-capturas.yml): la app
// de verdad con un documento inventado, sin sesión ni nube. Se enciende con la variable BITACORA_DEMO (el documento en
// JSON), que solo pone esa prueba; BITACORA_PESTANA elige la pestaña con la que abre.
enum DemoPortada {
    static var documento: Data? {
        ProcessInfo.processInfo.environment["BITACORA_DEMO"].map { Data($0.utf8) }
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
