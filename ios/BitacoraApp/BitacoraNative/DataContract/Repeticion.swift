import Foundation

// Eventos que se repiten y sus avisos: repiteToca, repiteEntre, repiteTexto, avisosDeEvento y serieSoltarDia de la web
// (js/calendario.js y js/entradas.js). Se guarda un solo evento con `repite` y sus días se calculan al pintar; los días
// posteriores al primero llevan el id «<id>@<fecha>». pruebas/reglas-ios.mjs compara las dos versiones.
enum Repeticion {
    static func regla(_ e: [String: JSONValue]) -> [String: JSONValue]? {
        guard e["type"]?.texto == "event" else { return nil }
        return e["repite"]?.objeto
    }

    // getDay() de JavaScript: 0 domingo, 6 sábado.
    static func diaSemana(_ d: LocalDay) -> Int { (d.indiceSemanaLunes + 1) % 7 }

    static func primerDia(_ e: [String: JSONValue]) -> LocalDay? { e["date"]?.texto.flatMap(LocalDay.init(iso:)) }

    private static func numeros(_ v: JSONValue?) -> [Int] {
        (v?.lista ?? []).compactMap { x in
            guard case .number = x else { return nil }
            return RutinasRecurrentesOp.entero(x)
        }
    }

    static func diasSemana(_ e: [String: JSONValue]) -> [Int] {
        guard let r = regla(e), let base = primerDia(e) else { return [] }
        return (r["dias"]?.lista ?? []).isEmpty ? [diaSemana(base)] : numeros(r["dias"])
    }

    private static func ultimoDelMes(_ d: LocalDay) -> Int { diasDelMes(d.year, d.month) }
    static func diasDelMes(_ anio: Int, _ mes: Int) -> Int {
        (28...31).last(where: { LocalDay(year: anio, month: mes, day: $0) != nil }) ?? 28
    }

    static func toca(_ e: [String: JSONValue], _ d: LocalDay) -> Bool {
        guard let r = regla(e), let base = primerDia(e), d >= base else { return false }
        if d == base { return true }
        if let h = r["hasta"]?.texto, !h.isEmpty, d.iso > h { return false }
        if (r["salvo"]?.lista ?? []).contains(where: { $0.texto == d.iso }) { return false }
        let ancla = r["ancla"]?.texto.flatMap(LocalDay.init(iso:)) ?? base
        switch r["cada"]?.texto {
        case "dia": return true
        case "semana": return diasSemana(e).contains(diaSemana(d))
        case "mes": return d.day == min(ancla.day, ultimoDelMes(d))
        // El 29 de febrero, el 28 los años que no lo tienen.
        case "anio": return d.month == ancla.month && d.day == min(ancla.day, ultimoDelMes(d))
        default: return false
        }
    }

    // Como la web, mira 800 días: basta para «cada año».
    static func entre(_ e: [String: JSONValue], desde: LocalDay, hasta: LocalDay? = nil, max: Int = 400) -> [LocalDay] {
        guard let r = regla(e), let base = primerDia(e) else { return [] }
        let fin = r["hasta"]?.texto.flatMap { $0.isEmpty ? nil : $0 }
        var dias: [LocalDay] = []
        var d = desde > base ? desde : base
        for _ in 0..<800 where dias.count < max {
            if let hasta, d > hasta { break }
            if let fin, d.iso > fin, d > base { break }
            if toca(e, d) { dias.append(d) }
            d = d.sumando(dias: 1)
        }
        return dias
    }

    // eventoEnLista: en una lista por fechas, la serie sale una vez, en su próximo día (o en el primero si ya terminó).
    static func diaEnLista(_ e: [String: JSONValue], hoy: LocalDay) -> LocalDay? {
        entre(e, desde: hoy, max: 1).first ?? primerDia(e)
    }

    static func idOcurrencia(_ id: String, _ e: [String: JSONValue], _ d: LocalDay) -> String {
        d == primerDia(e) ? id : "\(id)@\(d.iso)"
    }

    static let nombresDias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]

    static func texto(_ e: [String: JSONValue]) -> String {
        guard let r = regla(e), let base = primerDia(e) else { return "" }
        let ancla = r["ancla"]?.texto.flatMap(LocalDay.init(iso:)) ?? base
        func largo(_ d: LocalDay) -> String { "\(d.day) de \(LecturaCumples.meses[d.month - 1])" }
        var t: String
        switch r["cada"]?.texto {
        case "dia": t = "cada día"
        case "semana":
            let n = Array(Set(diasSemana(e))).filter { (0...6).contains($0) }.sorted { ($0 + 6) % 7 < ($1 + 6) % 7 }.map { nombresDias[$0] }
            t = n.count == 7 ? "cada día" : "cada " + (n.count > 1 ? n.dropLast().joined(separator: ", ") + " y " : "") + (n.last ?? "semana")
        case "mes": t = "cada mes, el día \(ancla.day)"
        default: t = "cada año, el \(largo(ancla))"
        }
        if let h = r["hasta"]?.texto.flatMap(LocalDay.init(iso:)) { t += ", hasta el \(largo(h)) de \(h.year)" }
        return t
    }

    // avisosDeEvento: minutos de antelación; sin `avisos`, una hora antes.
    static func avisos(_ e: [String: JSONValue]) -> [Int] {
        if e["sinAviso"]?.booleano == true { return [] }
        let l = Array(Set(numeros(e["avisos"]).filter { (0...10080).contains($0) })).sorted()
        return l.isEmpty ? [60] : l
    }

    static let opcionesAviso: [(minutos: Int, texto: String)] = [
        (0, "a la hora"), (10, "10 min antes"), (30, "30 min antes"), (60, "una hora antes"), (120, "2 horas antes"),
        (1440, "un día antes"), (2880, "2 días antes"), (10080, "una semana antes")]
    static func textoAvisos(_ l: [Int]) -> String {
        l.isEmpty ? "sin aviso" : l.map { n in opcionesAviso.first { $0.minutos == n }?.texto ?? "\(n) min antes" }.joined(separator: ", ")
    }
}

// Cambios sobre una serie. Reaplicar cualquiera deja lo mismo: soltar el primer día mueve `date` al siguiente, así que
// si `date` ya va por delante de la fecha pedida, no hay nada que hacer.
enum SeriesOp {
    static let guardar = "eventoSerie"
    static let soltar = "soltarDiaSerie"
    static let suelto = "diaSueltoSerie"
    static let borrar = "borrarSerie"
    static let tipos: Set<String> = [guardar, soltar, suelto, borrar]
    static let camposFormulario: Set<String> = ["title", "notes", "time", "date", "place", "eventType", "ocioTipo", "endTime"]

    // «Se repite» y los avisos del editor. `repite`: nil no lo toca, .null lo quita, un objeto {cada, dias?, hasta?} lo
    // pone. `fecha` y `avisos`, solo si cambian.
    static func opGuardar(id: String, fecha: LocalDay? = nil, repite: JSONValue? = nil, avisos: [Int]? = nil) -> OperacionBitacora {
        var d: [String: JSONValue] = ["id": .string(id)]
        if let fecha { d["fecha"] = .string(fecha.iso) }
        if let repite { d["repite"] = repite }
        if let avisos { d["avisos"] = .array(avisos.map { .number(String($0)) }) }
        return OperacionesExtra.op(guardar, d)
    }
    static func opSoltar(serie: String, dia: LocalDay) -> OperacionBitacora {
        OperacionesExtra.op(soltar, ["serie": .string(serie), "fecha": .string(dia.iso)])
    }
    static func opSuelto(serie: String, dia: LocalDay, id: String, campos: [String: String]) -> OperacionBitacora {
        OperacionesExtra.op(suelto, ["serie": .string(serie), "fecha": .string(dia.iso), "id": .string(id),
                                     "campos": .object(campos.mapValues { .string($0) })])
    }
    static func opBorrar(serie: String) -> OperacionBitacora { OperacionesExtra.op(borrar, ["serie": .string(serie)]) }

    static func aplicar(_ tipo: String, _ d: [String: JSONValue], _ valores: [String: JSONValue?]) -> [String: JSONValue?] {
        var r = valores
        var lista = (valores["entries"] ?? nil)?.lista ?? []
        switch tipo {
        case guardar:
            guard let id = d["id"]?.texto, let n = lista.firstIndex(where: { $0["id"]?.comoId == id }), var e = lista[n].objeto else { return valores }
            if let a = d["avisos"]?.lista {
                if a.isEmpty { e["sinAviso"] = .bool(true) } else { e.removeValue(forKey: "sinAviso") }
                // Una hora antes es el aviso de siempre: se guarda sin el campo, como la web.
                if a.isEmpty || a == [.number("60")] { e.removeValue(forKey: "avisos") } else { e["avisos"] = .array(a) }
            }
            ponerRepite(d["repite"], fecha: d["fecha"]?.texto.flatMap(LocalDay.init(iso:)), &e)
            lista[n] = .object(e)
        case soltar:
            guard let s = d["serie"]?.texto, let f = d["fecha"]?.texto.flatMap(LocalDay.init(iso:)) else { return valores }
            soltarDia(s, f, &lista)
        case suelto:
            guard let s = d["serie"]?.texto, let f = d["fecha"]?.texto.flatMap(LocalDay.init(iso:)), let id = d["id"]?.texto,
                  !lista.contains(where: { $0["id"]?.comoId == id }) else { return valores }
            // Los demás campos vienen de la serie, menos lo que es de ella o de un solo evento (los gastos unidos, la
            // tarjeta de ocio ya creada).
            var e = lista.first { $0["id"]?.comoId == s }?.objeto ?? ["type": .string("event"), "eventType": .string("otro"), "categoryId": .string("cat_evento")]
            for k in ["repite", "coste", "peliculaId", "valorarTareaId", "compartidoId"] { e.removeValue(forKey: k) }
            e["date"] = .string(f.iso)
            for (k, v) in d["campos"]?.objeto ?? [:] where camposFormulario.contains(k) {
                if k == "endTime", v.texto?.isEmpty == true { e.removeValue(forKey: k) } else { e[k] = v }
            }
            e["id"] = .string(id)
            e["serieId"] = .string(s)
            soltarDia(s, f, &lista)
            lista.append(.object(e))
        case borrar:
            guard let s = d["serie"]?.texto else { return valores }
            lista.removeAll { $0["id"]?.comoId == s || $0["serieId"]?.comoId == s }
        default:
            return valores
        }
        r["entries"] = .some(.array(lista))
        return r
    }

    // serieSoltarDia. Si es el primero, la serie pasa a empezar en el siguiente; si no queda ninguno, se va.
    static func soltarDia(_ serie: String, _ f: LocalDay, _ lista: inout [JSONValue]) {
        guard let n = lista.firstIndex(where: { $0["id"]?.comoId == serie }), var e = lista[n].objeto,
              var r = Repeticion.regla(e), let base = Repeticion.primerDia(e), f >= base else { return }
        if f > base {
            var salvo = r["salvo"]?.lista ?? []
            guard !salvo.contains(.string(f.iso)) else { return }
            salvo.append(.string(f.iso))
            r["salvo"] = .array(salvo)
            e["repite"] = .object(r)
            lista[n] = .object(e)
            return
        }
        guard let otro = Repeticion.entre(e, desde: f.sumando(dias: 1), max: 1).first else { lista.remove(at: n); return }
        let cada = r["cada"]?.texto
        if cada == "mes" || cada == "anio" {
            // Sin el ancla, una del día 31 que pasa a empezar en febrero se quedaría en el 28.
            if (r["ancla"]?.texto ?? "").isEmpty { r["ancla"] = .string(base.iso) }
        } else if cada == "semana", (r["dias"]?.lista ?? []).isEmpty {
            r["dias"] = .array([.number(String(Repeticion.diaSemana(base)))])
        }
        e["repite"] = .object(r)
        e["date"] = .string(otro.iso)
        lista[n] = .object(e)
    }

    // repiteLeer (js/entradas.js).
    private static func ponerRepite(_ nuevo: JSONValue?, fecha: LocalDay?, _ e: inout [String: JSONValue]) {
        let antes = e["repite"]?.objeto
        let previa = Repeticion.primerDia(e)
        if let fecha { e["date"] = .string(fecha.iso) }
        if nuevo == .null { e.removeValue(forKey: "repite"); return }
        guard let pedido = nuevo?.objeto ?? antes, let cada = pedido["cada"]?.texto, var dia = Repeticion.primerDia(e) else { return }
        let elegida = dia
        // Lo que la regla lleve y no se conozca aquí, se conserva.
        var r = antes ?? [:]
        for k in ["dias", "hasta"] { r.removeValue(forKey: k) }
        r["cada"] = .string(cada)
        if cada == "semana" {
            var dias = (pedido["dias"]?.lista ?? []).compactMap { RutinasRecurrentesOp.entero($0) }.filter { (0...6).contains($0) }.sorted()
            if dias.isEmpty { dias = [Repeticion.diaSemana(dia)] }
            // La serie empieza en su primer día de verdad.
            while !dias.contains(Repeticion.diaSemana(dia)) { dia = dia.sumando(dias: 1) }
            r["dias"] = .array(dias.map { .number(String($0)) })
            e["date"] = .string(dia.iso)
        }
        if let h = pedido["hasta"]?.texto, !h.isEmpty { r["hasta"] = .string(h < dia.iso ? dia.iso : h) }
        if antes?["cada"]?.texto != cada || previa != elegida { r.removeValue(forKey: "ancla") }
        let salvo = (antes?["salvo"]?.lista ?? []).filter { ($0.texto ?? "") > dia.iso }
        if salvo.isEmpty { r.removeValue(forKey: "salvo") } else { r["salvo"] = .array(salvo) }
        e["repite"] = .object(r)
    }
}
