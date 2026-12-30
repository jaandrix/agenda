import Foundation
import JavaScriptCore

// «Tu gente» con el código de la web (js/bajo-demanda/gente.js) en JavaScriptCore, como Finanzas: reconocer a una persona
// por su nombre escrito tiene muchos casos dudosos y aquí se resuelven igual. Fuera del hilo principal: es un actor.
struct PersonaFila: Decodable, Sendable, Identifiable, Equatable {
    let clave, nombre, detalle, busca: String
    let oculta: Bool
    var id: String { clave }
}
struct ParejaParecida: Decodable, Sendable, Identifiable, Equatable {
    let a, b, nombreA, nombreB: String
    var id: String { a + "|" + b }
}
struct ListaGente: Decodable, Sendable, Equatable { let personas: [PersonaFila]; let parecidas: [ParejaParecida] }

struct FichaPersona: Decodable, Sendable, Equatable {
    struct Regalo: Decodable, Sendable, Identifiable, Equatable { let id, texto, meta: String; let hecho: Bool }
    struct Cosa: Decodable, Sendable, Identifiable, Equatable {
        let id, titulo, tipo, fecha, meta: String
        var clave: String { id + fecha }
    }
    struct Cuenta: Decodable, Sendable, Identifiable, Equatable { let id, titulo: String; let centimos: Int }
    let clave, nombre, relacion, gustos, evitar, notas, cumple: String
    let alias: [String]
    let oculta, tapar: Bool
    let regalos: [Regalo]
    let posibles, futuros, pasados, enNotas: [Cosa]
    let cuentas: [Cuenta]
}

actor MotorGente {
    static let compartido = MotorGente()
    static let archivos = ["gente", "gente-puente"]
    private var js: JSContext?

    private func contexto() throws -> JSContext {
        if let js { return js }
        guard let c = JSContext() else { throw ErrorMotorFinanzas.sinArchivos("JavaScriptCore") }
        let paquete = Bundle(for: MarcaPaquete.self)
        for nombre in Self.archivos {
            guard let url = paquete.url(forResource: nombre, withExtension: "js") ?? Bundle.main.url(forResource: nombre, withExtension: "js"),
                  let s = try? String(contentsOf: url, encoding: .utf8) else { throw ErrorMotorFinanzas.sinArchivos(nombre + ".js") }
            c.exception = nil
            c.evaluateScript(s, withSourceURL: url)
            if let e = c.exception, !e.isUndefined { throw ErrorMotorFinanzas.js("\(nombre).js: \(e.toString() ?? "")") }
        }
        js = c
        return c
    }

    @discardableResult
    private func llamar(_ f: String, _ args: [Any] = []) throws -> String {
        let c = try contexto()
        c.exception = nil
        let v = c.objectForKeyedSubscript("__gente")?.objectForKeyedSubscript(f)?.call(withArguments: args)
        if let e = c.exception, !e.isUndefined { throw ErrorMotorFinanzas.js(e.toString() ?? f) }
        guard let t = v?.toString() else { throw ErrorMotorFinanzas.respuesta }
        return t
    }

    func cargar(_ doc: DocumentoBitacora, tapar: Bool = false) throws {
        let texto = { (k: String) -> Any in doc.bytes(de: k).flatMap { String(data: $0, encoding: .utf8) } ?? NSNull() }
        let ocultas = tapar || ((try? doc.valor(de: "blurFinances")) ?? nil)?.booleano == true
        try llamar("cargar", [texto("entries"), texto("notes"), texto("perfilPersonal"), ocultas])
    }

    func grupos(_ g: [SocialGrupo], yo: String) throws {
        let lista: [[String: Any]] = g.map { g in
            ["id": g.id, "nombre": g.nombre,
             "miembros": g.miembros.map { m -> [String: Any] in ["id": m.id, "nombre": m.nombre, "user_id": m.userId ?? NSNull()] },
             "gastos": g.gastos.map { x -> [String: Any] in
                 ["tipo": x.tipo, "importe": Double(x.centimos) / 100, "pagado_por": x.pagadoPor,
                  "reparto": x.reparto.map { ["miembro": $0.miembro, "importe": Double($0.centimos) / 100] as [String: Any] }] }]
        }
        let d = try JSONSerialization.data(withJSONObject: lista)
        try llamar("grupos", [String(data: d, encoding: .utf8) ?? "[]", yo])
    }

    func lista() throws -> ListaGente { try JSONDecoder().decode(ListaGente.self, from: Data(try llamar("lista").utf8)) }
    func ficha(_ clave: String) throws -> FichaPersona? { try JSONDecoder().decode(FichaPersona?.self, from: Data(try llamar("ficha", [clave]).utf8)) }
    /// Lo que devuelve gente-puente.js: { cambios, borrar, clave, mensaje } o { error }.
    func cambiar(_ d: [String: JSONValue]) throws -> JSONValue { try LectorJSON.valor(Data(try llamar("cambiar", [EscritorJSON.texto(.object(d))]).utf8)) }
}
