import Foundation

struct Sesion: Codable, Sendable, Equatable {
    let accessToken: String
    let refreshToken: String
    let caduca: Date
    let userId: String
    let email: String?

    var caducaPronto: Bool { caduca.timeIntervalSinceNow < 60 }
}

enum ErrorAuth: Error, Equatable {
    case credenciales
    case correoSinConfirmar
    case sesionRevocada
    case sinSesion
    // La contraseña vale, pero la cuenta tiene la verificación en dos pasos.
    case faltaCodigo
    case codigoIncorrecto
    case otro(String)

    var mensaje: String {
        switch self {
        case .credenciales: return "correo o contraseña incorrectos."
        case .correoSinConfirmar: return "confirma tu correo antes de entrar."
        case .sesionRevocada: return "tu sesión ha caducado. vuelve a entrar."
        case .sinSesion: return "no hay sesión."
        case .faltaCodigo: return "escribe el código de tu app."
        case .codigoIncorrecto: return "ese código no vale. escribe el que sale ahora en tu app."
        case .otro(let m): return m
        }
    }
}

protocol AlmacenSesion: Sendable {
    func leer() -> Sesion?
    func guardar(_ s: Sesion)
    // 0.23 (auditoría): al entrar, saber si la sesión quedó guardada (si no, al siguiente arranque se perdía).
    func guardarComprobando(_ s: Sesion) -> Bool
    func borrar()
}

extension AlmacenSesion {
    func guardarComprobando(_ s: Sesion) -> Bool { guardar(s); return true }
}

struct SesionEnLlavero: AlmacenSesion {
    private let cuenta = "sesion"
    func leer() -> Sesion? { Llavero.leer(cuenta: cuenta).flatMap { try? JSONDecoder().decode(Sesion.self, from: $0) } }
    func guardar(_ s: Sesion) { _ = guardarComprobando(s) }
    func guardarComprobando(_ s: Sesion) -> Bool {
        guard let d = try? JSONEncoder().encode(s), Llavero.guardar(d, cuenta: cuenta) else {
            Registro.auth.error("No se pudo guardar la sesión en el llavero.")
            return false
        }
        return true
    }
    func borrar() { Llavero.borrar(cuenta: cuenta) }
}

protocol AuthRepository: Sendable {
    func sesionGuardada() async -> Sesion?
    // Con la verificación en dos pasos lanza ErrorAuth.faltaCodigo sin guardar nada: se termina con verificar(codigo:).
    func entrar(email: String, contrasena: String) async throws -> Sesion
    func verificar(codigo: String) async throws -> Sesion
    func olvidarCodigo() async
    // Devuelve una sesión con token vigente, renovándola si caduca pronto o si se fuerza (tras un 401). Sin red lanza
    // ErrorRed.sinConexion y la sesión guardada sigue ahí; solo un rechazo claro del servidor (ErrorAuth.sesionRevocada)
    // la borra.
    func sesionValida(forzarRenovacion: Bool) async throws -> Sesion
    func salir() async
    // 3.5: cierra las demás sesiones de la cuenta (otros iPhone, la web) y deja abierta la de este.
    func cerrarOtrasSesiones() async throws
}

extension AuthRepository {
    func sesionValida() async throws -> Sesion { try await sesionValida(forzarRenovacion: false) }
    func cerrarOtrasSesiones() async throws { throw ErrorAuth.sinSesion }
    func verificar(codigo: String) async throws -> Sesion { throw ErrorAuth.sinSesion }
    func olvidarCodigo() async {}
}

// Cada entrada o salida sube la generación. Una renovación que vuelve de la red con una generación vieja, o con un
// refresh token que ya no es el guardado, no guarda nada: así no resucita una sesión cerrada ni pisa otra cuenta.
actor AuthSupabase: AuthRepository {
    private let cliente: ClienteSupabase
    private let almacen: AlmacenSesion
    private var actual: Sesion?
    private var cargada = false
    private var generacion = 0
    private var renovando: (refresh: String, tarea: Task<Sesion, Error>)?
    // Sesión a medias, solo en memoria: no llega al llavero hasta que el servidor da por bueno el código.
    private var pendiente: (sesion: Sesion, factor: String)?

    init(cliente: ClienteSupabase, almacen: AlmacenSesion = SesionEnLlavero()) {
        self.cliente = cliente
        self.almacen = almacen
    }

    func sesionGuardada() -> Sesion? {
        if !cargada {
            cargada = true
            actual = almacen.leer()
        }
        return actual
    }

    func entrar(email: String, contrasena: String) async throws -> Sesion {
        await cancelarRenovacion()
        generacion += 1
        pendiente = nil
        let gen = generacion
        let cuerpo = try JSONSerialization.data(withJSONObject: ["email": email, "password": contrasena])
        let r = cliente.peticion("auth/v1/token", consulta: [URLQueryItem(name: "grant_type", value: "password")], metodo: "POST", cuerpo: cuerpo, tiempo: 15)
        let (d, codigo) = try await cliente.enviar(r)
        guard codigo == 200 else { throw AuthSupabase.error(d, codigo: codigo) }
        let s = try AuthSupabase.sesion(de: d)
        guard gen == generacion else { throw ErrorAuth.sinSesion }
        if let factor = AuthSupabase.factorVerificado(d) {
            pendiente = (s, factor)
            throw ErrorAuth.faltaCodigo
        }
        return try quedarse(con: s)
    }

    private func quedarse(con s: Sesion) throws -> Sesion {
        guard almacen.guardarComprobando(s) else {
            throw ErrorAuth.otro("no se pudo guardar la sesión en el llavero de este iphone: vuelve a intentarlo.")
        }
        actual = s
        cargada = true
        return s
    }

    // GoTrue: se pide un reto para el factor y se contesta con el código; la respuesta trae la sesión de nivel aal2.
    func verificar(codigo: String) async throws -> Sesion {
        guard let p = pendiente else { throw ErrorAuth.sinSesion }
        let gen = generacion
        let ruta = "auth/v1/factors/\(p.factor)"
        let (dr, cr) = try await cliente.enviar(cliente.peticion("\(ruta)/challenge", metodo: "POST", token: p.sesion.accessToken, cuerpo: Data("{}".utf8), tiempo: 15))
        guard cr == 200, let reto = ((try? JSONSerialization.jsonObject(with: dr)) as? [String: Any])?["id"] as? String else {
            throw AuthSupabase.errorCodigo(cr, delReto: true)
        }
        let cuerpo = try JSONSerialization.data(withJSONObject: ["challenge_id": reto, "code": codigo])
        let (d, c) = try await cliente.enviar(cliente.peticion("\(ruta)/verify", metodo: "POST", token: p.sesion.accessToken, cuerpo: cuerpo, tiempo: 15))
        guard c == 200 else { throw AuthSupabase.errorCodigo(c, delReto: false) }
        let s = try AuthSupabase.sesion(de: d)
        guard gen == generacion, s.userId == p.sesion.userId else { throw ErrorAuth.sinSesion }
        let lista = try quedarse(con: s)
        pendiente = nil
        return lista
    }

    func olvidarCodigo() {
        generacion += 1
        pendiente = nil
    }

    func sesionValida(forzarRenovacion: Bool) async throws -> Sesion {
        guard let s = sesionGuardada() else { throw ErrorAuth.sinSesion }
        if !forzarRenovacion && !s.caducaPronto { return s }
        if let renovando, renovando.refresh == s.refreshToken { return try await renovando.tarea.value }
        let gen = generacion
        let t = Task { try await self.renovar(s, generacion: gen) }
        renovando = (s.refreshToken, t)
        defer { if renovando?.refresh == s.refreshToken { renovando = nil } }
        return try await t.value
    }

    private func renovar(_ s: Sesion, generacion gen: Int) async throws -> Sesion {
        let cuerpo = try JSONSerialization.data(withJSONObject: ["refresh_token": s.refreshToken])
        let r = cliente.peticion("auth/v1/token", consulta: [URLQueryItem(name: "grant_type", value: "refresh_token")], metodo: "POST", cuerpo: cuerpo, tiempo: 6)
        let (d, codigo) = try await cliente.enviar(r)
        try Task.checkCancellation()
        // Mientras esperaba la red se cerró la sesión o se entró con otra: esta respuesta ya no es de nadie.
        guard gen == generacion, actual?.refreshToken == s.refreshToken else { throw ErrorAuth.sinSesion }
        if codigo == 400 || codigo == 401 || codigo == 403 {
            Registro.auth.notice("El servidor rechazó la renovación (\(codigo, privacy: .public)): se cierra la sesión.")
            borrar()
            throw ErrorAuth.sesionRevocada
        }
        guard codigo == 200 else { throw ErrorRed.servidor(codigo) }
        let nueva = try AuthSupabase.sesion(de: d)
        guardar(nueva)
        return nueva
    }

    func salir() async {
        // La sesión local desaparece en cuanto el actor atiende la salida. No esperamos a que
        // termine una renovación de red para reflejar el cierre en la interfaz ni en el llavero.
        generacion += 1
        pendiente = nil
        let token = sesionGuardada()?.accessToken
        borrar()
        await cancelarRenovacion()
        guard let token else { return }
        // scope=local: sin él, GoTrue cierra la sesión en todos los dispositivos y la web dejaba de guardar (17-12).
        let r = cliente.peticion("auth/v1/logout", consulta: [URLQueryItem(name: "scope", value: "local")], metodo: "POST", token: token, tiempo: 6)
        _ = try? await cliente.enviar(r)
    }

    // GoTrue: POST /logout?scope=others revoca los refresh tokens de las otras sesiones (responde 204). El access token de
    // las demás sigue valiendo hasta que caduca (como mucho una hora): después ya no pueden renovarlo. Con un 401 se
    // renueva el de este iPhone y se reintenta una vez.
    func cerrarOtrasSesiones() async throws {
        var s = try await sesionValida()
        for intento in 0..<2 {
            let r = cliente.peticion("auth/v1/logout", consulta: [URLQueryItem(name: "scope", value: "others")], metodo: "POST", token: s.accessToken, tiempo: 10)
            let (_, codigo) = try await cliente.enviar(r)
            if (200..<300).contains(codigo) { return }
            if codigo == 401, intento == 0 {
                s = try await sesionValida(forzarRenovacion: true)
                continue
            }
            throw codigo == 401 || codigo == 403 ? ErrorAuth.sesionRevocada : ErrorRed.servidor(codigo)
        }
        throw ErrorRed.noAutorizado
    }

    // Cancela la renovación en vuelo y espera a que termine antes de seguir.
    private func cancelarRenovacion() async {
        guard let r = renovando else { return }
        generacion += 1
        r.tarea.cancel()
        _ = try? await r.tarea.value
        if renovando?.refresh == r.refresh { renovando = nil }
    }

    private func guardar(_ s: Sesion) {
        actual = s
        cargada = true
        almacen.guardar(s)
    }

    private func borrar() {
        actual = nil
        cargada = true
        almacen.borrar()
    }

    private struct Respuesta: Decodable {
        struct Usuario: Decodable { let id: String; let email: String? }
        let access_token: String
        let refresh_token: String
        let expires_in: Double?
        let expires_at: Double?
        let user: Usuario
    }

    static func sesion(de d: Data) throws -> Sesion {
        guard let r = try? JSONDecoder().decode(Respuesta.self, from: d) else { throw ErrorRed.respuestaInvalida }
        let caduca = r.expires_at.map { Date(timeIntervalSince1970: $0) } ?? Date().addingTimeInterval(r.expires_in ?? 3600)
        return Sesion(accessToken: r.access_token, refreshToken: r.refresh_token, caduca: caduca, userId: r.user.id, email: r.user.email)
    }

    static func factorVerificado(_ d: Data) -> String? {
        let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
        let factores = (o?["user"] as? [String: Any])?["factors"] as? [[String: Any]] ?? []
        return factores.first { $0["status"] as? String == "verified" && $0["factor_type"] as? String == "totp" }?["id"] as? String
    }

    static func errorCodigo(_ codigo: Int, delReto: Bool) -> Error {
        if codigo == 429 { return ErrorAuth.otro("demasiados intentos. espera un minuto.") }
        if codigo == 401 || codigo == 403 { return ErrorAuth.sesionRevocada }
        if !delReto, codigo == 400 || codigo == 422 { return ErrorAuth.codigoIncorrecto }
        return ErrorRed.servidor(codigo)
    }

    static func error(_ d: Data, codigo: Int) -> Error {
        let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] ?? [:]
        let texto = [o["error_code"], o["error"], o["error_description"], o["msg"]].compactMap { $0 as? String }.joined(separator: " ").lowercased()
        if texto.contains("not confirmed") { return ErrorAuth.correoSinConfirmar }
        if codigo == 400 || texto.contains("invalid") { return ErrorAuth.credenciales }
        if codigo == 429 { return ErrorAuth.otro("demasiados intentos. espera un poco.") }
        return ErrorRed.servidor(codigo)
    }
}
