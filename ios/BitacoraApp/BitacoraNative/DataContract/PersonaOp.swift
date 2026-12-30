import Foundation

// 3.11, «tu gente.»: los cambios de `perfilPersonal.personas` que devuelve gente-puente.js. Campo a campo sobre lo que haya
// en ese momento, para no pisar lo que otro dispositivo cambió en la misma ficha.
//   { cambios: [{ id, poner: {campo: valor}, quitar: [campo] }], borrar: [id] }
enum PersonaOp {
    static let tipo = "persona"

    /// nil si no hay nada que guardar.
    static func op(_ r: JSONValue) -> OperacionBitacora? {
        let cambios = r["cambios"]?.lista ?? [], borrar = r["borrar"]?.lista ?? []
        guard !cambios.isEmpty || !borrar.isEmpty else { return nil }
        return OperacionesExtra.op(tipo, ["cambios": .array(cambios), "borrar": .array(borrar)])
    }

    static func aplicar(_ d: [String: JSONValue], _ valores: [String: JSONValue?]) -> [String: JSONValue?] {
        var p = (valores["perfilPersonal"] ?? nil)?.objeto ?? [:]
        var lista = p["personas"]?.lista ?? []
        for c in d["cambios"]?.lista ?? [] {
            guard let id = c["id"]?.texto else { continue }
            let n = lista.firstIndex { $0["id"]?.comoId == id }
            var o = n.flatMap { lista[$0].objeto } ?? ["id": .string(id)]
            for (k, v) in c["poner"]?.objeto ?? [:] { o[k] = v }
            for k in c["quitar"]?.lista ?? [] { if let k = k.texto { o.removeValue(forKey: k) } }
            guard o["nombre"]?.texto != nil else { continue }     // la borraron en otro sitio: medio cambio no la resucita
            if let n { lista[n] = .object(o) } else { lista.append(.object(o)) }
        }
        let fuera = Set((d["borrar"]?.lista ?? []).compactMap(\.texto))
        lista.removeAll { $0["id"]?.comoId.map(fuera.contains) ?? false }
        p["personas"] = .array(lista)
        var r = valores
        r["perfilPersonal"] = .some(.object(p))
        return r
    }
}
