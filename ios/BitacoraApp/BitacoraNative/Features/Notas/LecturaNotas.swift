import Foundation

// Una nota lista para pintar (rediseño 2.0). Lectura propia de `notes`, más rica que LecturaMas (título, hora, etiquetas,
// todas las notas y no solo 40) y sin tocar Mas/.
struct FichaNota: Sendable, Identifiable, Equatable {
    let id: String
    let titulo: String
    let extracto: String          // dos líneas en la tarjeta, sin saltos
    let cuerpo: String            // lo que se lee al ampliarla, debajo del título
    let completo: String          // para copiar y compartir
    let dia: String               // yyyy-MM-dd
    let creada: String            // createdAt crudo, solo para ordenar
    let hora: String?             // HH:mm en Madrid
    let etiquetas: [String]
    let clave: String             // título y texto sin tildes ni mayúsculas
    // 28-12: una nota suelta no es de ningún día; una carta con llave enseña hasta cuándo está cerrada y nunca su texto.
    var suelta = false
    var cambiada = ""             // yyyy-MM-dd, solo en las sueltas
    var cerrada = false
    var yaSePuede = false         // la carta ha llegado a su día o a su momento

    var fecha: String {
        let p = (suelta ? cambiada : dia).split(separator: "-")
        return p.count == 3 ? "\(p[2]).\(p[1]).\(p[0])" : dia
    }
    var mes: String { suelta ? "sueltas" : String(dia.prefix(7)) }
    var dato: String? { etiquetas.first.map { "#" + $0 } ?? hora }
}

// Carta con llave (cartaCerrada, cartaLista y cartaTexto en js/notas-objetivos.js). Cerrada, `content` va vacío y lo escrito
// está en `carta.texto`: no se lee aquí para nada, ni para buscar. Cerrarla y abrirla, en CartaOp.
enum CartaConLlave {
    static func cerrada(_ n: [String: JSONValue]) -> Bool {
        guard let c = n["carta"]?.objeto else { return false }
        return (c["abierta"]?.texto ?? "").isEmpty
    }

    static func aprobado(_ x: JSONValue) -> Bool {
        (Scanner(string: (x["grade"]?.comoId ?? "").replacingOccurrences(of: ",", with: ".")).scanDouble() ?? 0) >= 5
    }

    static func lista(_ n: [String: JSONValue], _ doc: DocumentoBitacora, hoy: LocalDay = CalendarioBitacora.madrid.dia(de: Date())) -> Bool {
        let c = n["carta"]
        if let hasta = c?["hasta"]?.texto, !hasta.isEmpty { return hoy.iso >= hasta }
        guard let id = c?["cuando"]?["id"]?.comoId else { return false }
        let tipo = c?["cuando"]?["tipo"]?.texto
        if tipo == "examen" {
            let asignaturas = ((try? doc.valor(de: "studies")) ?? nil)?["subjects"]?.lista ?? []
            return asignaturas.flatMap { $0["exams"]?.lista ?? [] }.contains { $0["id"]?.comoId == id && aprobado($0) }
        }
        guard let e = (((try? doc.valor(de: "entries")) ?? nil)?.lista ?? []).first(where: { $0["id"]?.comoId == id }) else { return false }
        if tipo == "viaje" {
            let fin = [e["endDate"]?.texto, e["startDate"]?.texto].compactMap { $0 }.first { !$0.isEmpty } ?? ""
            return !fin.isEmpty && fin < hoy.iso
        }
        return tipo == "objetivo" && e["status"]?.texto == "Completado"
    }

    static func texto(_ n: [String: JSONValue], _ doc: DocumentoBitacora, hoy: LocalDay = CalendarioBitacora.madrid.dia(de: Date())) -> String {
        if lista(n, doc, hoy: hoy) { return "ya se puede abrir." }
        let c = n["carta"]
        if let hasta = c?["hasta"]?.texto, !hasta.isEmpty {
            guard let d = LocalDay(iso: hasta) else { return "cerrada hasta el \(hasta)." }
            return "cerrada hasta el \(d.day) de \(CalculoFinanzas.meses[d.month - 1]) de \(d.year)."
        }
        let verbo = ["examen": "aprobar", "viaje": "que acabe", "objetivo": "completar"][c?["cuando"]?["tipo"]?.texto ?? ""] ?? "que pase"
        let nombre = c?["cuando"]?["nombre"]?.texto ?? ""
        return "cerrada hasta \(verbo) «\(nombre.isEmpty ? "algo" : nombre)»."
    }
}

enum LecturaNotas {
    static func fichas(_ doc: DocumentoBitacora) -> [FichaNota] {
        let lista = ((try? doc.valor(de: "notes")) ?? nil)?.lista ?? []
        return lista.compactMap { x -> FichaNota? in
            guard let o = x.objeto, let id = o["id"]?.comoId else { return nil }
            let cerrada = CartaConLlave.cerrada(o)
            let texto = cerrada ? CartaConLlave.texto(o, doc) : (o["content"]?.texto ?? o["text"]?.texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            var titulo = (o["title"]?.texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if cerrada && titulo.isEmpty { titulo = "carta con llave." }
            guard !texto.isEmpty || !titulo.isEmpty else { return nil }
            let creada = o["createdAt"]?.texto ?? ""
            let suelta = o["suelta"]?.booleano == true
            let cambio = o["updatedAt"]?.texto ?? creada
            let dia = suelta ? "" : o["date"]?.texto ?? String(creada.prefix(10))
            let etiquetas = (o["tags"]?.lista ?? []).compactMap { $0.texto?.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            let p = partir(titulo: titulo, texto: texto)
            let completo = [titulo, texto].filter { !$0.isEmpty }.joined(separator: "\n\n")
            return FichaNota(id: id, titulo: p.titulo, extracto: p.extracto, cuerpo: p.cuerpo, completo: completo, dia: dia,
                             creada: suelta ? cambio : creada, hora: hora(suelta ? cambio : creada), etiquetas: etiquetas,
                             clave: normalizar(completo + " " + etiquetas.joined(separator: " ")),
                             suelta: suelta, cambiada: suelta ? Recuerdo.dia(cambio)?.iso ?? "" : "", cerrada: cerrada,
                             yaSePuede: cerrada && CartaConLlave.lista(o, doc))
        }
        // Las sueltas, primero (como en la web), por su último cambio.
        .sorted { ($0.suelta ? 1 : 0, $0.dia, $0.creada) > ($1.suelta ? 1 : 0, $1.dia, $1.creada) }
    }

    // Sin título propio, el título es la primera línea; si es muy larga, se corta en una palabra y el extracto la
    // repite entera (como el asunto de un correo).
    static func partir(titulo: String, texto: String) -> (titulo: String, extracto: String, cuerpo: String) {
        if !titulo.isEmpty { return (titulo, plano(texto), texto) }
        let lineas = texto.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false)
        let primera = String(lineas.first ?? "").trimmingCharacters(in: .whitespaces)
        let resto = lineas.count > 1 ? String(lineas[1]).trimmingCharacters(in: .whitespacesAndNewlines) : ""
        let limite = 60
        guard primera.count > limite else { return (primera, plano(resto), resto) }
        var corte = String(primera.prefix(limite))
        if let espacio = corte.lastIndex(of: " "), corte.distance(from: corte.startIndex, to: espacio) > limite / 2 {
            corte = String(corte[..<espacio])
        }
        return (corte.trimmingCharacters(in: CharacterSet(charactersIn: " ,.;:")) + "…", plano(texto), texto)
    }

    static func normalizar(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_ES"))
    }

    // «noviembre 2026» a partir de «2026-11».
    static func nombreMes(_ clave: String) -> String {
        let meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
        let p = clave.split(separator: "-")
        guard p.count == 2, let m = Int(p[1]), (1...12).contains(m) else { return clave }
        return "\(meses[m - 1]) \(p[0])"
    }

    private static func plano(_ s: String) -> String {
        s.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.joined(separator: " ")
    }

    private static func hora(_ iso: String) -> String? {
        guard !iso.isEmpty else { return nil }
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let d = f.date(from: iso) ?? ISO8601DateFormatter().date(from: iso) else { return nil }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "Europe/Madrid")!
        let c = cal.dateComponents([.hour, .minute], from: d)
        guard let h = c.hour, let m = c.minute else { return nil }
        return String(format: "%02d:%02d", h, m)
    }
}
