import Foundation

// 3.11: notas sueltas y cartas con llave desde el iPhone (js/notas-objetivos.js y js/bajo-demanda/carta.js). Cerrar pasa el
// texto a `carta.texto` y deja `content` vacío; abrir lo devuelve. No es un cifrado: solo la aparta de la vista. Cada paso
// mira cómo está la nota, así que repetirlo no pierde ni duplica el texto.
enum CartaOp {
    static let suelta = "notaSuelta"
    static let cerrar = "cerrarCarta"
    static let abrir = "abrirCarta"

    struct Motivo: Sendable, Equatable, Identifiable {
        let tipo: String, idCosa: String, nombre: String
        var id: String { tipo + ":" + idCosa }
        var frase: String { (["examen": "cuando apruebe", "viaje": "cuando acabe", "objetivo": "cuando complete"][tipo] ?? "cuando pase") + " «\(nombre)»" }
    }

    static func ahora() -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: Date())
    }

    static func opSuelta(id: String, texto: String, creada: String) -> OperacionBitacora {
        OperacionesExtra.op(suelta, ["id": .string(id), "texto": .string(texto), "creada": .string(creada)])
    }
    static func opCerrar(id: String, hasta: String? = nil, motivo: Motivo? = nil, cuando: String = ahora()) -> OperacionBitacora {
        var d: [String: JSONValue] = ["id": .string(id), "ahora": .string(cuando)]
        if let hasta { d["hasta"] = .string(hasta) }
        if let m = motivo { d["cuando"] = .object(["tipo": .string(m.tipo), "id": .string(m.idCosa), "nombre": .string(m.nombre)]) }
        return OperacionesExtra.op(cerrar, d)
    }
    static func opAbrir(id: String, cuando: String = ahora()) -> OperacionBitacora {
        OperacionesExtra.op(abrir, ["id": .string(id), "ahora": .string(cuando)])
    }

    static func aplicar(_ tipo: String, _ d: [String: JSONValue], _ valores: [String: JSONValue?]) -> [String: JSONValue?] {
        guard let id = d["id"]?.texto else { return valores }
        var lista = (valores["notes"] ?? nil)?.lista ?? []
        let donde = lista.firstIndex { $0["id"]?.comoId == id }
        if tipo == suelta {
            guard donde == nil, let texto = d["texto"]?.texto, !texto.isEmpty else { return valores }
            let creada = d["creada"]?.texto ?? ""
            lista.append(.object(["id": .string(id), "date": .string(""), "suelta": .bool(true), "content": .string(texto),
                                  "createdAt": .string(creada), "updatedAt": .string(creada)]))
        } else {
            guard let n = donde, var nota = lista[n].objeto else { return valores }
            let cerrada = CartaConLlave.cerrada(nota), ahora = d["ahora"]?.texto ?? ""
            if tipo == cerrar {
                let texto = nota["content"]?.texto ?? ""
                guard !cerrada, nota["carta"]?["cerrada"]?.texto != ahora, nota["suelta"]?.booleano == true, !texto.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                      d["hasta"] != nil || d["cuando"] != nil else { return valores }
                var carta: [String: JSONValue] = ["texto": .string(texto), "cerrada": .string(ahora)]
                if let h = d["hasta"] { carta["hasta"] = h }
                if let c = d["cuando"] { carta["cuando"] = c }
                nota["carta"] = .object(carta)
                nota["content"] = .string("")
                nota["updatedAt"] = .string(ahora)
            } else {
                guard cerrada, var carta = nota["carta"]?.objeto else { return valores }
                nota["content"] = .string(carta["texto"]?.texto ?? "")
                carta.removeValue(forKey: "texto")
                carta["abierta"] = .string(ahora)
                nota["carta"] = .object(carta)
            }
            lista[n] = .object(nota)
        }
        var r = valores
        r["notes"] = .some(.array(lista))
        return r
    }

    // cartaMotivos: exámenes sin aprobar, viajes que no han acabado y objetivos sin completar.
    static func motivos(_ doc: DocumentoBitacora, hoy: LocalDay = CalendarioBitacora.madrid.dia(de: Date())) -> [Motivo] {
        let s = { (o: JSONValue, k: String) -> String in o[k]?.texto ?? "" }
        let primero = { (l: [String]) -> String in l.first { !$0.isEmpty } ?? "" }
        let asignaturas = ((try? doc.valor(de: "studies")) ?? nil)?["subjects"]?.lista ?? []
        var r: [Motivo] = []
        for a in asignaturas {
            for x in a["exams"]?.lista ?? [] where !CartaConLlave.aprobado(x) {
                guard let id = x["id"]?.comoId else { continue }
                r.append(Motivo(tipo: "examen", idCosa: id, nombre: "\(primero([s(x, "title"), "examen"])) de \(s(a, "name"))"))
            }
        }
        let entradas = ((try? doc.valor(de: "entries")) ?? nil)?.lista ?? []
        for e in entradas where s(e, "type") == "travel" && primero([s(e, "endDate"), s(e, "startDate")]) >= hoy.iso {
            if let id = e["id"]?.comoId { r.append(Motivo(tipo: "viaje", idCosa: id, nombre: primero([s(e, "title"), s(e, "destination"), "viaje"]))) }
        }
        for e in entradas where s(e, "type") == "goal" && s(e, "status") != "Completado" {
            if let id = e["id"]?.comoId { r.append(Motivo(tipo: "objetivo", idCosa: id, nombre: s(e, "title"))) }
        }
        return r
    }
}
