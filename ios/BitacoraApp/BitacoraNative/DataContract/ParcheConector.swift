import Foundation

// El `parche` de una línea del historial del conector (revertirParche en js/conector.js): lo que cambió la operación, y
// nada más. Al deshacer se quita eso; lo que ya no está como lo dejó la operación se respeta y se dice (`saltado`).
// Un nodo es { o: { clave: nodo } }, { l: [{ k, p } | { k, mas, d? } | { k, i, a }], orden? } o { a, d }; `nuevo` si antes no
// estaba. pruebas/reglas-ios.mjs lo compara con la web.
struct ParcheConector {
    typealias Objeto = [String: JSONValue]
    private(set) var saltado = false

    private static let juntos = [["date", "time", "endTime", "fecha", "hora", "ini", "fin", "startDate", "endDate", "dia"], ["type", "transferTo", "ahorro"]]
    private static let calculado: Set<String> = ["actualizado", "updatedAt", "invested", "investedFuera", "diario", "history", "historialPresupuestos", "refsConector"]

    /// Lo que el iPhone puede deshacer con el parche: las inversiones y el fondo rehacen cuentas que solo están en la web.
    static func sabe(_ dh: Objeto) -> Bool {
        guard let p = dh["parche"]?.objeto, !p.isEmpty, dh["emergencia"] == nil else { return false }
        return p.keys.allSatisfy { $0 != "financeProfile" && $0 != "registroConector" && OperacionesExtra.clavesConector.contains($0) }
    }

    static func deshacer(_ dh: Objeto, _ valores: [String: JSONValue?]) -> (r: [String: JSONValue?], saltado: Bool)? {
        guard sabe(dh), let parche = dh["parche"]?.objeto else { return nil }
        var r = valores, m = ParcheConector()
        for (k, nodo) in parche {
            guard let p = nodo.objeto else { continue }
            let ahora = valores[k] ?? nil
            if k == "dayPlanner" {
                let planner = AplicarOperaciones.planificador(ahora)
                r[k] = .some(desdeLista(m.revertir(p, .object(enLista(planner)))?.objeto ?? [:], planner))
            } else {
                r[k] = .some(m.revertir(p, ahora) ?? .null)
            }
        }
        if parche["entries"] != nil, let l = (r["entries"] ?? nil)?.lista {
            r["entries"] = .some(.array(l.map { e in
                guard var o = e.objeto, o["type"]?.texto == "project", let t = o["tareas"]?.lista else { return e }
                o["tasks"] = .array(t.map { .object(["text": .string($0["texto"]?.texto ?? ""), "done": .bool($0["estado"]?.texto == "hecha")]) })
                return .object(o)
            }))
        }
        return (r, m.saltado)
    }

    /// Nil es que la clave no está (undefined en la web).
    mutating func revertir(_ p: Objeto, _ ahora: JSONValue?) -> JSONValue? {
        if let campos = p["o"]?.objeto { return enObjeto(p, campos, ahora) }
        if let cambios = p["l"]?.lista { return enLista(p, cambios, ahora) }
        guard let d = p["d"] else {
            if Self.nulo(ahora) { return p["a"] ?? ahora }
            saltado = true
            return ahora
        }
        if let ahora, ahora == d { return Self.nulo(p["a"]) ? nil : p["a"] }
        if ahora != p["a"] { saltado = true }
        return ahora
    }

    private mutating func enObjeto(_ p: Objeto, _ campos: Objeto, _ ahora: JSONValue?) -> JSONValue? {
        guard let o = ahora?.objeto else {
            if !Self.nulo(ahora) || p["nuevo"] == nil { saltado = true }
            return ahora
        }
        var r = o, fuera = Set<String>()
        // Se deshacen juntos o no se tocan: la hora de antes con el día nuevo no es ninguna de las dos cosas.
        for g in Self.juntos {
            let hojas = g.filter { campos[$0]?["d"] != nil }
            if hojas.count > 1, hojas.contains(where: { o[$0] != campos[$0]?["d"] }) { fuera.formUnion(hojas); saltado = true }
        }
        for (k, nodo) in campos where !fuera.contains(k) {
            guard let q = nodo.objeto else { continue }
            let v = revertir(q, o[k])
            let vacio = v?.objeto?.isEmpty ?? v?.lista?.isEmpty ?? false
            if v == nil || (q["nuevo"] != nil && vacio) { r.removeValue(forKey: k) } else { r[k] = v }
        }
        return .object(r)
    }

    private mutating func enLista(_ p: Objeto, _ cambios: [JSONValue], _ ahora: JSONValue?) -> JSONValue? {
        guard let l = ahora?.lista else {
            if !Self.nulo(ahora) || p["nuevo"] == nil { saltado = true }
            return ahora
        }
        let pos = Dictionary(Self.claves(l).enumerated().map { ($0.element, $0.offset) }, uniquingKeysWith: { _, b in b })
        var r = l, quitar = Set<Int>(), poner: [(i: Int, a: JSONValue)] = []
        for c in cambios {
            guard let k = c["k"]?.texto else { continue }
            let i = pos[k]
            if let q = c["p"]?.objeto {
                if let i { r[i] = revertir(q, l[i]) ?? .null } else { saltado = true }
            } else if c["mas"] != nil {
                guard let i else { continue }
                if l[i]["guardado"]?.booleano == true { saltado = true; continue }
                if let d = c["d"], let mio = Self.sinLoSuyo(l[i].objeto ?? [:], d.objeto) { r[i] = .object(mio); saltado = true } else { quitar.insert(i) }
            } else if i == nil, let a = c["a"] {
                poner.append((RutinasRecurrentesOp.entero(c["i"]) ?? 0, a))
            }
        }
        var lista = r.enumerated().filter { !quitar.contains($0.offset) }.map(\.element)
        if let a = p["orden"]?["a"]?.lista?.compactMap(\.texto), let d = p["orden"]?["d"]?.lista?.compactMap(\.texto) {
            let claves = Self.claves(lista)
            if claves.filter({ d.contains($0) }) == d.filter({ pos[$0] != nil }) {
                let sitio = Dictionary(a.enumerated().map { ($0.element, $0.offset) }, uniquingKeysWith: { x, _ in x })
                var movibles = lista.indices.filter { sitio[claves[$0]] != nil }.sorted { sitio[claves[$0]]! < sitio[claves[$1]]! }.map { lista[$0] }[...]
                lista = lista.indices.map { i in sitio[claves[i]] != nil ? movibles.removeFirst() : lista[i] }
            }
        }
        for x in poner.enumerated().sorted(by: { ($0.element.i, $0.offset) < ($1.element.i, $1.offset) }).map(\.element) { lista.insert(x.a, at: min(x.i, lista.count)) }
        return .array(lista)
    }

    /// Lo que se añadió dentro de algo después de crearlo la operación se queda (parcheSinLoSuyo). Nil si no hay nada.
    private static func sinLoSuyo(_ x: Objeto, _ d: Objeto?) -> Objeto? {
        var mio = false, copia = x
        for (k, v) in x where !calculado.contains(k) && k != "contributions" {
            if let l = v.lista {
                let antes = d?[k]?.lista ?? []
                let suyas = Dictionary(zip(claves(antes), antes), uniquingKeysWith: { _, b in b })
                let quedan = zip(claves(l), l).compactMap { c, y -> JSONValue? in
                    if let suya = suyas[c] { return y.objeto.flatMap { sinLoSuyo($0, suya.objeto) }.map(JSONValue.object) }
                    return c.hasPrefix("c") && !suyas.isEmpty ? nil : y
                }
                copia[k] = .array(quedan)
                if !quedan.isEmpty { mio = true }
            } else if let o = v.objeto, let antes = d?[k]?.objeto, let r = sinLoSuyo(o, antes) {
                copia[k] = .object(r)
                mio = true
            }
        }
        return mio ? copia : nil
    }

    private static func nulo(_ v: JSONValue?) -> Bool { v == nil || v == .some(.null) }

    /// parcheClaves: con qué se reconoce cada cosa de una lista.
    static func claves(_ l: [JSONValue]) -> [String] {
        var vistas: [String: Int] = [:]
        return l.map { x in
            var base = "v" + canonico(x)
            if let o = x.objeto {
                let nombre = ["text", "texto", "nombre", "name", "titulo", "title"].lazy.compactMap { o[$0]?.texto }.first { !$0.isEmpty }
                if !nulo(o["id"]), let id = o["id"]?.comoId { base = "i" + id }
                else if let m = o["month"]?.comoId, !m.isEmpty { base = "m" + m }
                else if let p = o["idPrecio"]?.comoId, !p.isEmpty { base = "p" + p }
                else if let nombre { base = "t" + nombre }
                else { base = "c" + canonico(x) }
            }
            let n = (vistas[base] ?? 0) + 1
            vistas[base] = n
            return n > 1 ? "\(base)#\(n)" : base
        }
    }

    /// JSON.stringify con las claves en orden: las que son un índice («1», «12») van antes, como en cualquier objeto de JS.
    private static func canonico(_ v: JSONValue) -> String {
        switch v {
        case .array(let a): return "[" + a.map(canonico).joined(separator: ",") + "]"
        case .object(let o):
            func indice(_ k: String) -> Int? { Int(k).flatMap { $0 >= 0 && String($0) == k ? $0 : nil } }
            let numeros = o.keys.filter { indice($0) != nil }.sorted { indice($0)! < indice($1)! }
            let resto = o.keys.filter { indice($0) == nil }.sorted { $0.utf16.lexicographicallyPrecedes($1.utf16) }
            return "{" + (numeros + resto).map { EscritorJSON.cadena($0) + ":" + canonico(o[$0]!) }.joined(separator: ",") + "}"
        default: return EscritorJSON.texto(v)
        }
    }

    // MARK: el planificador se compara por tarea, no por día (plannerEnLista y plannerDesdeLista)

    static func enLista(_ p: Objeto) -> Objeto {
        var r = p, tareas: [JSONValue] = []
        let dias = p["days"]?.objeto ?? [:]
        for dia in dias.keys.sorted() {
            for t in dias[dia]?.lista ?? [] {
                guard var o = t.objeto, !nulo(o["id"]) else { continue }
                o.removeValue(forKey: "arrastrado")
                o.removeValue(forKey: "fechaPrevista")
                o["dia"] = .string(dia)
                tareas.append(.object(o))
            }
        }
        for t in p["backlog"]?.lista ?? [] {
            guard var o = t.objeto, !nulo(o["id"]) else { continue }
            o["dia"] = .string("")
            tareas.append(.object(o))
        }
        r.removeValue(forKey: "days")
        r.removeValue(forKey: "backlog")
        r["tareas"] = .array(tareas)
        return r
    }

    static func desdeLista(_ r: Objeto, _ planner: Objeto) -> JSONValue {
        let tareas = (r["tareas"]?.lista ?? []).compactMap(\.objeto)
        var nuevas = Dictionary(tareas.compactMap { t in t["id"]?.comoId.map { ($0, t) } }, uniquingKeysWith: { _, b in b })
        func recorrer(_ lista: JSONValue?, _ dia: String) -> [JSONValue] {
            (lista?.lista ?? []).compactMap { t -> JSONValue? in
                guard let id = t["id"]?.comoId, !Self.nulo(t["id"]) else { return t }
                guard var n = nuevas[id], n["dia"]?.texto == dia else { return nil }
                nuevas.removeValue(forKey: id)
                n.removeValue(forKey: "dia")
                for k in ["arrastrado", "fechaPrevista"] { if let v = t[k], !Self.nulo(v) { n[k] = v } }
                return .object(n)
            }
        }
        var p = r
        p.removeValue(forKey: "tareas")
        var dias = planner["days"]?.objeto ?? [:]
        for dia in dias.keys.sorted() { dias[dia] = .array(recorrer(dias[dia], dia)) }
        var pendientes = recorrer(planner["backlog"], "")
        for t in tareas {
            guard let id = t["id"]?.comoId, var n = nuevas.removeValue(forKey: id) else { continue }
            let dia = n.removeValue(forKey: "dia")?.texto ?? ""
            if dia.isEmpty { pendientes.insert(.object(n), at: 0) } else { dias[dia] = .array((dias[dia]?.lista ?? []) + [.object(n)]) }
        }
        p["days"] = .object(dias)
        p["backlog"] = .array(pendientes)
        return .object(p)
    }
}
