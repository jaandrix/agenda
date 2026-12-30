import Foundation

// 3.9: las pestañas de Finanzas calculadas en Swift, sin JavaScriptCore (sin JIT, cada cálculo de la web costaba varias
// veces lo de Safari). Cada función copia la de la web (js/finanzas*.js, presupuesto.js, suscripciones.js,
// finanzas-resumen.js y `pestanas` de finanzas-puente.js) con las reglas de JavaScript tal cual: Number(x) || 0, comparar
// textos por unidades, ordenar estable, Math.round, el formato de Intl en es-ES y el orden de las claves del JSON. Devuelve
// el mismo JSON que `__fin.pestana`, así la vista y la copia en disco no cambian.
// CalculoFinanzasTests ejecuta este cálculo y el motor JS sobre los mismos datos y exige lo mismo al céntimo. Solo las
// pestañas de `portadas` salen de aquí (y solo si su interruptor de Ajustes no las devuelve al motor JS).
// Las escrituras siguen en el motor JS (CambioFinanzas): esto solo lee el documento.

typealias ObjJS = [String: Any]

final class CalculoFinanzas {
    static let portadas: Set<String> = ["resumen", "movimientos", "planificacion", "cuentas"]

    /// Interruptor por pestaña (Ajustes, medidas): «finanzas-js-<pestaña>» la devuelve al motor JS.
    static var todasActivas: Bool { portadas.allSatisfy { activa($0) } }

    static func activa(_ tab: String) -> Bool {
        portadas.contains(tab) && !UserDefaults.standard.bool(forKey: "finanzas-js-" + tab)
    }

    /// El JSON de la pestaña, o nil si no está portada.
    static func pestana(_ tab: String, doc: DocumentoBitacora, opciones: ObjJS = [:], ahora: Date = Date(),
                        precios: [String: Double]? = nil, extra: ObjJS? = nil) -> Data? {
        guard portadas.contains(tab) else { return nil }
        let c = CalculoFinanzas(doc, ahora: ahora, precios: precios ?? preciosGuardados())
        let r: ObjJS
        switch tab {
        case "resumen": r = c.resumen()
        case "movimientos": r = c.movimientos(opciones)
        case "planificacion": r = c.planificacion()
        case "cuentas": r = c.cuentasTab(opciones, extra: extra)
        default: return nil
        }
        return try? JSONSerialization.data(withJSONObject: JS.limpio(r))
    }

    /// Los precios que el iPhone guarda (PreciosInversion, «bitacora-precios»), como `invPrecios` de la web: «fuente:id» → euros.
    static func preciosGuardados() -> [String: Double] {
        guard let s = UserDefaults.standard.string(forKey: "bitacora-precios"), let d = s.data(using: .utf8),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? ObjJS else { return [:] }
        var r: [String: Double] = [:]
        for (grupo, fuente) in [("cripto", "coingecko"), ("valores", "yahoo")] {
            for (id, v) in o[grupo] as? ObjJS ?? [:] {
                guard let p = v as? ObjJS, JS.verdad(p) else { continue }
                r[fuente + ":" + id] = JS.numero(p["eur"])
            }
        }
        return r
    }

    // MARK: - estado (lo que deja `cargar` + `normalizar` del puente)

    let pro: ObjJS
    let txs: [ObjJS]
    let cats: [ObjJS]
    let entries: [ObjJS]
    let perfil: ObjJS
    let cuentas: [String]
    let accounts: ObjJS
    let precios: [String: Double]
    let hoy: FechaJS
    let ahora: Date
    private var catPorId: [String: ObjJS] = [:]
    private var inversionPorCat: [String: Bool] = [:]
    private var saldosMemo: [String: Double]?
    private var serieMemo: [String: [(f: String, v: Double)]] = [:]
    private var txPorId: [String: ObjJS]?
    private var ordenadosMemo: [ObjJS]?

    init(_ doc: DocumentoBitacora, ahora: Date = Date(), precios: [String: Double] = [:]) {
        func leer(_ k: String) -> Any? { doc.bytes(de: k).flatMap { try? JSONSerialization.jsonObject(with: $0, options: [.fragmentsAllowed]) } }
        var p = leer("financePro") as? ObjJS ?? [:]
        var acc = p["accounts"] as? ObjJS ?? [:]
        // Orden de las claves de accounts tal como llegan (NSDictionary no lo guarda; Object.keys de la web sí).
        var orden: [String] = []
        if let b = doc.bytes(de: "financePro"), let raiz = try? LectorJSON.fragmentosRaiz(b),
           let r = raiz.last(where: { $0.0 == "accounts" })?.1, let ks = try? LectorJSON.fragmentosRaiz(b.subdata(in: (b.startIndex + r.lowerBound)..<(b.startIndex + r.upperBound))) {
            for (k, _) in ks where !orden.contains(k) { orden.append(k) }
        }
        for k in acc.keys.sorted() where !orden.contains(k) { orden.append(k) }
        for k in Self.cuentasFijas where acc[k] == nil || !JS.verdad(acc[k]) {
            acc[k] = ["name": k.prefix(1).uppercased() + k.dropFirst(), "balance0": 0] as ObjJS
            if !orden.contains(k) { orden.append(k) }
        }
        p["accounts"] = acc
        var cs = (p["categories"] as? [Any])?.compactMap { $0 as? ObjJS } ?? []
        if ((p["categories"] as? [Any]) ?? []).isEmpty { cs = Self.categoriasBase }
        for def in Self.categoriasBase where !cs.contains(where: { JS.clave($0["id"]) == JS.clave(def["id"]) }) { cs.append(def) }
        if let i = cs.firstIndex(where: { $0["id"] as? String == "cat_regalo" }), cs[i]["name"] as? String == "Regalos" { cs[i]["name"] = "Aportaciones" }
        p["categories"] = cs
        pro = p
        txs = (p["transactions"] as? [Any])?.map { JS.nativo($0) as? ObjJS ?? [:] } ?? []
        cats = cs
        accounts = acc
        var vistas = Set<String>()
        cuentas = (Self.cuentasFijas + orden).filter { vistas.insert($0).inserted }
        entries = (leer("entries") as? [Any])?.map { JS.nativo($0) as? ObjJS ?? [:] } ?? []
        perfil = leer("financeProfile").map(JS.nativo) as? ObjJS ?? [:]
        self.precios = precios
        self.ahora = ahora
        hoy = FechaJS(ahora)
        for c in cs { let k = JS.clave(c["id"]); if catPorId[k] == nil { catPorId[k] = c } }
    }

    static let cuentasFijas = ["efectivo", "bancos", "online"]
    static let meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

    // financeProDefaultCategories() (finanzas.js). CalculoFinanzasTests lo compara con el de la web.
    static let categoriasBaseJSON = ##"[{"id":"cat_comida","name":"Comida y bebida","icon":"food","type":"expense","color":"#ef4444"},{"id":"cat_vivienda","name":"Vivienda","icon":"home","type":"expense","color":"#f97316"},{"id":"cat_transporte","name":"Transporte","icon":"car","type":"expense","color":"#f59e0b"},{"id":"cat_compras","name":"Compras","icon":"bag","type":"expense","color":"#84cc16"},{"id":"cat_ocio","name":"Ocio","icon":"ticket","type":"expense","color":"#22c55e"},{"id":"cat_salud","name":"Salud","icon":"heart","type":"expense","color":"#10b981"},{"id":"cat_comunicacion","name":"Comunicación","icon":"phone","type":"expense","color":"#14b8a6"},{"id":"cat_finanzas_gasto","name":"Comisiones e impuestos","icon":"bank","type":"expense","color":"#06b6d4"},{"id":"cat_educacion","name":"Educación","icon":"book","type":"expense","color":"#3b82f6"},{"id":"cat_familia","name":"Familia y mascotas","icon":"family","type":"expense","color":"#6366f1"},{"id":"cat_otros_gasto","name":"Otros gastos","icon":"other","type":"expense","color":"#78716c"},{"id":"cat_sueldo","name":"Sueldo","icon":"briefcase","type":"income","color":"#8b5cf6"},{"id":"cat_extra","name":"Trabajo extra","icon":"coin","type":"income","color":"#a855f7"},{"id":"cat_inversion_ing","name":"Inversiones","icon":"trend","type":"income","color":"#d946ef"},{"id":"cat_regalo","name":"Aportaciones","icon":"gift","type":"income","color":"#ec4899"},{"id":"cat_reembolso","name":"Reembolsos","icon":"repeat","type":"income","color":"#f43f5e"},{"id":"cat_otros_ingreso","name":"Otros ingresos","icon":"other","type":"income","color":"#78716c"},{"id":"cat_viajes","name":"Viajes y vacaciones","icon":"plane","type":"expense","color":"#3b82f6"},{"id":"cat_mascotas","name":"Mascotas","icon":"paw","type":"expense","color":"#6366f1"},{"id":"cat_deporte","name":"Deporte","icon":"dumbbell","type":"expense","color":"#f59e0b"},{"id":"cat_tecnologia","name":"Tecnología","icon":"laptop","type":"expense","color":"#14b8a6"},{"id":"cat_bienestar","name":"Bienestar y belleza","icon":"sparkle","type":"expense","color":"#ec4899"},{"id":"cat_alquileres","name":"Alquileres","icon":"key","type":"income","color":"#06b6d4"},{"id":"cat_inversion_gasto","name":"Inversiones","icon":"trend","type":"expense","color":"#d946ef"},{"id":"cat_coleccionables","name":"Coleccionables","icon":"star","type":"expense","color":"#f43f5e"},{"id":"cat_gasolina","name":"Gasolina","icon":"fuel","type":"expense","color":"#f59e0b"},{"id":"cat_comida_ing","name":"Comida y bebida","icon":"food","type":"income","color":"#ef4444"},{"id":"cat_coleccionables_ing","name":"Coleccionables","icon":"star","type":"income","color":"#f43f5e"}]"##
    static let categoriasBase: [ObjJS] = (try? JSONSerialization.jsonObject(with: Data(categoriasBaseJSON.utf8))) as? [ObjJS] ?? []

    // MARK: - reglas básicas (finanzas-pro.js)

    func categoria(_ id: Any?) -> ObjJS? { catPorId[JS.clave(id)] }
    func categoria(texto id: String) -> ObjJS? { catPorId["s:" + id] }

    func esAjuste(_ t: ObjJS) -> Bool { JS.verdad(t["ajuste"]) || JS.cadena(t["id"] ?? "").hasPrefix("ptx_adj_") }

    func esInversion(_ t: ObjJS) -> Bool {
        let tipo = t["type"] as? String
        guard tipo == "expense" || tipo == "income" else { return false }
        if let c = t["category"] as? String, c == "cat_inversion_gasto" || c == "cat_inversion_ing" { return true }
        let k = JS.clave(t["category"])
        if let v = inversionPorCat[k] { return v }
        let v = JS.trim(JS.normalizar(categoria(t["category"])?["name"])) == "inversiones"
        inversionPorCat[k] = v
        return v
    }

    func neutro(_ t: ObjJS) -> Bool {
        JS.verdad(t["ahorro"]) || esAjuste(t) || esInversion(t) || (t["type"] as? String == "income" && JS.verdad(t["reembolsoDe"]))
    }

    func fueraDeCategoria(_ t: ObjJS) -> Bool { JS.verdad(t["ahorro"]) || esAjuste(t) }

    func enSaldo(_ t: ObjJS) -> Bool {
        if JS.verdad(t["date"]), JS.mayor(t["date"], hoy.iso) { return false }
        return !(JS.verdad(t["pendiente"]) && t["type"] as? String == "income")
    }

    func saldos() -> [String: Double] {
        if let s = saldosMemo { return s }
        var s: [String: Double] = [:]
        for k in cuentas { s[k] = JS.n0((accounts[k] as? ObjJS)?["balance0"]) }
        for t in txs where enSaldo(t) {
            let imp = JS.n(t["amount"])
            let cuenta = JS.claveObjeto(t["account"])
            if t["type"] as? String == "transfer" {
                if s[cuenta] != nil { s[cuenta]! -= imp }
                let destino = JS.claveObjeto(t["transferTo"])
                if s[destino] != nil { s[destino]! += imp }
            } else if s[cuenta] != nil {
                s[cuenta]! += (t["type"] as? String == "income" ? 1 : -1) * imp
            }
        }
        saldosMemo = s
        return s
    }

    func saldo(_ k: String) -> Double { saldos()[k] ?? 0 }
    func saldoLiquido() -> Double { JS.r2(cuentas.reduce(0) { $0 + (saldos()[$1] ?? 0) }) }
    func fondoEmergenciaCuentas() -> Double {
        JS.r2(cuentasInversion().filter { a in
            JS.verdad(a["esEmergencia"]) && !(JS.esBool(a["enPatrimonio"]) && (a["enPatrimonio"] as? Bool) == false)
        }.reduce(0) { $0 + valorCuenta($1) })
    }
    func fondoEmergenciaTotal() -> Double { JS.r2(JS.r2(perfil["emergency"]) + fondoEmergenciaCuentas()) }
    func patrimonioOperativo() -> Double { JS.r2(saldoLiquido() + JS.r2(perfil["invested"]) + fondoEmergenciaTotal()) }

    func porId(_ id: Any?) -> ObjJS? {
        if txPorId == nil {
            var m: [String: ObjJS] = [:]
            for t in txs where t["id"] != nil && !(t["id"] is NSNull) { m[JS.cadena(t["id"])] = t }
            txPorId = m
        }
        return txPorId?[JS.cadena(id)]
    }

    /// saludCompraDe: la compra que devuelve un reembolso.
    func compraDe(_ t: ObjJS) -> ObjJS? {
        guard t["type"] as? String == "income", JS.verdad(t["reembolsoDe"]), let c = porId(t["reembolsoDe"]), c["type"] as? String == "expense" else { return nil }
        return c
    }

    // Por mes en una sola pasada: el histórico de ahorro pide un mes tras otro y recorrer todo cada vez costaba cientos de ms.
    private var reembolsosMemo: [String: Double]?
    private var totalesMemo: [String: (income: Double, expense: Double)]?

    func reembolsosMes(_ mes: String) -> Double {
        if reembolsosMemo == nil {
            var r: [String: Double] = [:]
            for t in txs where t["type"] as? String == "income" && JS.verdad(t["reembolsoDe"]) {
                guard let k = JS.slice(JS.tx(t["date"]), 0, 7), k.utf8.count == 7, let c = compraDe(t), !neutro(c) else { continue }
                r[k, default: 0] += JS.n(t["amount"])
            }
            reembolsosMemo = r
        }
        return mes.utf8.count == 7 ? reembolsosMemo?[mes] ?? 0 : 0
    }

    func totalesMes(_ mes: String) -> (income: Double, expense: Double) {
        if totalesMemo == nil {
            var r: [String: (income: Double, expense: Double)] = [:]
            for t in txs {
                guard let k = JS.slice(t["date"], 0, 7), !neutro(t) else { continue }
                if t["type"] as? String == "income" { r[k, default: (0, 0)].income += JS.n(t["amount"]) }
                else if t["type"] as? String == "expense" { r[k, default: (0, 0)].expense += JS.n(t["amount"]) }
            }
            totalesMemo = r
        }
        let t = totalesMemo?[mes] ?? (0, 0)
        return (t.income, max(0, t.expense - reembolsosMes(mes)))
    }

    // MARK: - suscripciones (suscripciones.js)

    func vigente(_ e: ObjJS, _ fecha: String) -> Bool {
        if JS.verdad(e["altaDesde"]), JS.menor(fecha, e["altaDesde"]) { return false }
        let bajas = (JS.verdad(e["bajas"]) ? e["bajas"] as? [Any] : nil)?.map { $0 as? ObjJS ?? [:] } ?? []
        if bajas.contains(where: { JS.mayorIgual(fecha, $0["desde"]) && (!JS.verdad($0["hasta"]) || JS.menor(fecha, $0["hasta"])) }) { return false }
        if (e["active"] as? Bool) == false && JS.esBool(e["active"]), !bajas.contains(where: { !JS.verdad($0["hasta"]) }) { return false }
        return true
    }

    func cargoDelCiclo(_ e: ObjJS, _ mes: String) -> Bool {
        let id = JS.clave(e["id"])
        if txs.contains(where: { t in
            JS.clave(t["recurringEntryId"]) == id && (JS.verdad(t["cicloMes"]) ? JS.cadena(t["cicloMes"]) : JS.slice(JS.tx(t["date"]), 0, 7)) == mes
                && !(JS.cadena(t["id"] ?? "").hasPrefix("ptx_rec_") && !JS.verdad(t["conciliado"]))
        }) {
            return true
        }
        let cobro = Cobro(e)
        if (e["type"] as? String) == "fixed_expense" && cobro.importe > 0 {
            let imp = cobro.importe
            let dia = cobro.dia
            return txs.contains { t in
                guard (t["type"] as? String) == "expense",
                      JS.slice(JS.tx(t["date"]), 0, 7) == mes,
                      (JS.verdad(t["ahorro"]) || esInversion(t)),
                      !JS.verdad(t["recurringEntryId"]),
                      !(JS.cadena(t["id"] ?? "").hasPrefix("ptx_rec_") && !JS.verdad(t["conciliado"])),
                      abs(JS.numero(t["amount"]) - imp) <= 0.02 else { return false }
                let diaT = Int(JS.slice(JS.tx(t["date"]), 8, 10) ?? "") ?? 0
                return abs(diaT - dia) <= 4
            }
        }
        return false
    }

    func activa(_ e: ObjJS) -> Bool { !(JS.esBool(e["active"]) && (e["active"] as? Bool) == false) }

    func cobrosActivos() -> [(e: ObjJS, c: Cobro)] {
        entries.compactMap { e -> (e: ObjJS, c: Cobro)? in
            let tipo = e["type"] as? String
            guard tipo == "subscription" || tipo == "fixed_expense", activa(e) else { return nil }
            let c = Cobro(e)
            return c.importe > 0 ? (e, c) : nil
        }
    }

    /// cobroVale: un gasto fijo mensual cuenta este mes aunque se diera de alta después de su día.
    private func vale(_ e: ObjJS, _ c: Cobro, _ fecha: String) -> Bool {
        (e["type"] as? String == "fixed_expense" && c.cada == 1) || vigente(e, fecha)
    }

    /// cobrosPendientesMes: los de este mes que el banco aún no ha cobrado.
    func suscripcionesPorCobrarMes() -> Double {
        cobrosActivos().filter { $0.c.toca(hoy.mes) && vale($0.e, $0.c, $0.c.fecha(hoy.mes)) && !cargoDelCiclo($0.e, hoy.mes) }
            .reduce(0) { $0 + $1.c.importe }
    }

    // MARK: - lo que cuesta un plan y lo ya comprometido (asistente.js)

    /// planCoste(e).queda: lo previsto menos lo ya pagado.
    func planQueda(_ e: ObjJS) -> Double {
        let coste = e["coste"] as? ObjJS
        let previsto = max(0, JS.n(coste?["previsto"]))
        var total = 0.0
        if e["type"] as? String == "travel" {
            let ini = JS.tx(e["startDate"]), fin = JS.verdad(e["endDate"]) ? JS.tx(e["endDate"]) : ini, id = JS.clave(e["id"])
            for t in txs where t["type"] as? String == "expense" && JS.verdad(t["viaje"]) {
                let f = JS.tx(t["date"])
                if JS.verdad(t["viajeId"]) ? JS.clave(t["viajeId"]) == id : (!ini.isEmpty && f >= ini && f <= fin) { total += JS.n(t["amount"]) }
            }
            for x in e["expenses"] as? [Any] ?? [] { total += JS.n((x as? ObjJS)?["amount"]) }
        } else {
            let ids = Set((coste?["gastos"] as? [Any] ?? []).map { JS.cadena($0) })
            if !ids.isEmpty { for t in txs where t["type"] as? String == "expense" && ids.contains(JS.cadena(t["id"])) { total += JS.n(t["amount"]) } }
        }
        return JS.r2(max(0, previsto - JS.r2(total)))
    }

    /// mesComprometido: los cobros que faltan, los gastos programados y lo que queda por pagar de los planes con precio.
    func comprometido() -> (cobros: Double, programados: Double, planes: Double) {
        let fin = FechaJS.iso(hoy.y, hoy.m, FechaJS.diasMes(hoy.y, hoy.m))
        let programados = (pro["programados"] as? [Any] ?? []).compactMap { v -> (fecha: String, importe: Double)? in
            guard let p = v as? ObjJS, let f = p["date"] as? String, f > hoy.iso, f <= fin, JS.numero(p["amount"]) > 0 else { return nil }
            return (f, JS.numero(p["amount"]))
        }
        let planes = entries.compactMap { e -> (ini: String, ult: String, importe: Double)? in
            let viaje = e["type"] as? String == "travel"
            guard viaje || e["type"] as? String == "event", JS.numero((e["coste"] as? ObjJS)?["previsto"]) > 0 else { return nil }
            let ini = JS.tx(viaje ? e["startDate"] : e["date"]), otra = JS.tx(e["endDate"])
            let ult = viaje ? (otra.isEmpty ? ini : otra) : max(ini, otra)
            guard !ini.isEmpty, ini <= fin, ult >= hoy.iso else { return nil }
            let queda = planQueda(e)
            return queda > 0 ? (ini, ult, queda) : nil
        }
        // Un plan cuyo pago ya está programado (mismo importe, dentro de sus fechas) se cuenta una sola vez.
        var usados = Set<Int>()
        let sueltos = JS.ordenEstable(planes) { JS.localeCmp($0.ini, $1.ini) }.filter { p in
            guard let i = programados.indices.first(where: { !usados.contains($0) && abs(programados[$0].importe - p.importe) < 0.005
                && programados[$0].fecha >= p.ini && programados[$0].fecha <= p.ult }) else { return true }
            usados.insert(i)
            return false
        }
        return (JS.r2(suscripcionesPorCobrarMes()), JS.r2(programados.reduce(0) { $0 + $1.importe }), JS.r2(sueltos.reduce(0) { $0 + $1.importe }))
    }

    // MARK: - plan del mes (presupuesto.js, finanzas.js)

    /// presupuestoPlanDe(month).plan; `recorded` si viene del historial.
    func planDe(_ mes: String) -> (plan: ObjJS, recorded: Bool) {
        if let h = ((perfil["budgetHistory"] as? [Any]) ?? []).compactMap({ $0 as? ObjJS }).first(where: { $0["month"] as? String == mes }) {
            return (h, true)
        }
        var plan: ObjJS = ["salary": 0, "contributions": 0, "allocations": [Any]()]
        if let g = (perfil["budgetPlans"] as? ObjJS)?[mes], let o = g as? ObjJS { plan = o }
        if !(plan["allocations"] is [Any]) { plan["allocations"] = [Any]() }
        if let n = plan["contributions"] as? NSNumber, !JS.esBool(n), n.doubleValue.isFinite {} else { plan["contributions"] = 0 }
        // asegurarCasillasAutomaticas: las casillas automáticas no salen en las cifras que se devuelven (solo cuentan
        // `normales`), así que no hace falta añadirlas.
        return (plan, false)
    }

    func sueldoPrevisto(_ mes: String) -> Double { JS.n(planDe(mes).plan["salary"]) }

    func sueldoPorEntrar(_ mes: String) -> Double {
        let previsto = sueldoPrevisto(mes)
        guard previsto != 0 else { return 0 }
        let cobrado = txs.filter { t in
            guard t["type"] as? String == "income", let d = t["date"] as? String, d.hasPrefix(mes), !neutro(t) else { return false }
            return JS.busca(JS.tx(categoria(t["category"])?["name"]), "sueldo|n[oó]mina|salario") || JS.busca(JS.tx(t["note"]), "n[oó]mina|salario")
        }.reduce(0) { $0 + JS.n($1["amount"]) }
        return max(0, previsto - cobrado)
    }

    // MARK: - inversión (finanzas.js, inversion.js)

    func cuentasInversion() -> [ObjJS] { (JS.verdad(perfil["investmentAccounts"]) ? perfil["investmentAccounts"] as? [Any] : nil)?.map { $0 as? ObjJS ?? [:] } ?? [] }

    func lista(_ v: Any?) -> [ObjJS] { (JS.verdad(v) ? v as? [Any] : nil)?.map { $0 as? ObjJS ?? [:] } ?? [] }

    func posicionDatos(_ p: ObjJS) -> (cantidad: Double, coste: Double, valor: Double?, comprado: Double, vendido: Double, conPrecio: Bool) {
        var cantidad = 0.0, coste = 0.0, comprado = 0.0, vendido = 0.0
        let ops = JS.ordenEstable(lista(p["operaciones"])) { JS.localeCmp(JS.cadena($0["fecha"]), JS.cadena($1["fecha"])) }
        for o in ops {
            let q = JS.n(o["cantidad"]), pr = JS.n(o["precio"]), com = JS.n(o["comision"])
            if o["tipo"] as? String == "venta" {
                let medio = cantidad > 0 ? coste / cantidad : 0
                let ingreso = q * pr - com
                coste -= medio * min(q, cantidad)
                cantidad -= q
                vendido += ingreso
            } else {
                cantidad += q
                coste += q * pr + com
                comprado += q * pr + com
            }
        }
        cantidad = max(0, JS.redondo(cantidad * 1e10) / 1e10)
        let precio = precios[JS.cadena(p["fuente"]) + ":" + JS.cadena(p["idPrecio"])]
        let valor = precio.map { cantidad * $0 }
        return (cantidad, JS.r2(coste), valor.map { JS.r2($0) }, JS.r2(comprado), JS.r2(vendido), precio != nil)
    }

    func invertido(_ acc: ObjJS) -> Double { lista(acc["contributions"]).reduce(0) { $0 + JS.n0($1["amount"]) } }

    func valorConPosiciones(_ acc: ObjJS) -> (valor: Double, sinPrecio: Bool)? {
        let pos = lista(acc["posiciones"]).filter { !lista($0["operaciones"]).isEmpty }
        guard !pos.isEmpty else { return nil }
        var valor = 0.0, neto = 0.0, sinPrecio = false
        for p in pos {
            let d = posicionDatos(p)
            valor += d.valor ?? d.coste
            neto += d.comprado - d.vendido
            if !d.conPrecio { sinPrecio = true }
        }
        let efectivo = max(0, JS.r2(invertido(acc) - neto))
        return (JS.r2(valor + efectivo), sinPrecio)
    }

    static func conValor(_ c: ObjJS) -> Bool { c["value"] != nil && !(c["value"] is NSNull) && (c["value"] as? String) != "" }

    func valorCuenta(_ acc: ObjJS) -> Double {
        if let v = valorConPosiciones(acc), !v.sinPrecio { return v.valor }
        let cs = lista(acc["contributions"])
        let con = cs.filter(Self.conValor)
        if con.isEmpty { return cs.reduce(0) { $0 + JS.n($1["amount"]) } }
        let ord = JS.ordenEstable(con) { JS.localeCmp(JS.cadena($0["month"]), JS.cadena($1["month"])) }
        let ultimo = ord[ord.count - 1]
        let despues = cs.filter { JS.mayor($0["month"], ultimo["month"]) }.reduce(0) { $0 + JS.n($1["amount"]) }
        return JS.n(ultimo["value"]) + despues
    }

    // MARK: - serie diaria (financeSerieDiaria, financeExtrasPorDia)

    func extrasPorDia() -> (String) -> Double {
        let historia = JS.ordenEstable(lista(perfil["history"])) { JS.localeCmp(JS.cadena($0["month"]), JS.cadena($1["month"])) }
        let desde = JS.verdad(perfil["inversionDesde"]) ? perfil["inversionDesde"] as? String : nil
        let primeraInv = historia.first { JS.numero($0["invested"]) > 0 }
        let primeraEmer = historia.first { JS.numero($0["emergency"]) > 0 }
        let ultimo = historia.last
        let invertidoHoy = JS.n0(perfil["invested"]), emergenciaHoy = fondoEmergenciaTotal()
        let cal = hoy.cal
        let cuentasInv = cuentasInversion()
        var movsExtra: [(date: String, mes: String, delta: Double)] = []
        for t in txs {
            guard let date = t["date"] as? String, !date.isEmpty, t["type"] as? String != "transfer", date <= hoy.iso else { continue }
            if JS.verdad(t["pendiente"]) && t["type"] as? String == "income" { continue }
            let esInv = esInversion(t), esAho = JS.verdad(t["ahorro"])
            if !esInv && !esAho { continue }
            if esInv {
                let accId = cuentaDeMovimiento(t)
                if let accId, let acc = cuentasInv.first(where: { JS.clave($0["id"]) == JS.clave(accId) }),
                   JS.esBool(acc["enPatrimonio"]) && (acc["enPatrimonio"] as? Bool) == false { continue }
            }
            let delta = (t["type"] as? String == "income" ? -1.0 : 1.0) * JS.n(t["amount"])
            movsExtra.append((date: date, mes: String(date.prefix(7)), delta: delta))
        }
        // La serie pide la foto de cada día: se guarda por mes.
        var fotos: [String: Double?] = [:]
        func foto(_ mes: String, _ campo: String) -> Double? {
            if let v = fotos[campo + mes] { return v }
            var v: Double?
            for h in historia { if JS.menorIgual(h["month"], mes) { v = JS.n0(h[campo]) } else { break } }
            fotos[campo + mes] = .some(v)
            return v
        }
        func mediodia(_ iso: String) -> Date? { FechaJS.dia(iso).flatMap { cal.date(from: DateComponents(year: $0.y, month: $0.m, day: $0.d, hour: 12)) } }
        let iniFijo = desde.flatMap(mediodia), finFijo = primeraInv.flatMap { mediodia(JS.cadena($0["month"]) + "-01") }
        return { f in
            let mes = String(f.prefix(7))
            var inv = 0.0, emer = 0.0
            var conFoto = false
            if let p = primeraInv, JS.mayorIgual(mes, p["month"]) { inv = JS.oCero(foto(mes, "invested")); conFoto = true }
            else if let desde, f >= desde, let p = primeraInv {
                let ini = iniFijo, fin = finFijo
                if let ini, let fin, let fd = mediodia(f) {
                    let total = max(1, fin.timeIntervalSince(ini) / 86400)
                    inv = JS.numero(p["invested"]) * min(1, max(0, fd.timeIntervalSince(ini) / 86400 / total))
                } else { inv = .nan }
            } else if primeraInv == nil, let desde, f >= desde { inv = invertidoHoy; conFoto = true }
            if let p = primeraEmer, JS.mayorIgual(mes, p["month"]) { emer = JS.oCero(foto(mes, "emergency")); conFoto = true }
            if let u = ultimo, JS.mayor(mes, u["month"]) { inv = invertidoHoy; emer = emergenciaHoy; conFoto = true }
            let base = inv + emer
            if !conFoto || !(base > 0) { return base }
            var posterior = 0.0
            for m in movsExtra where m.mes == mes && m.date > f { posterior += m.delta }
            return max(0, base - posterior)
        }
    }

    func serieDiaria(_ meses: Int?, _ conExtras: Bool) -> [(f: String, v: Double)] {
        guard !txs.isEmpty else { return [] }
        let clave = "\(meses ?? 0)|\(conExtras)"
        if let s = serieMemo[clave] { return s }
        let ord = JS.ordenEstable(txs) { a, b in
            let x = a["date"] as? String, y = b["date"] as? String
            guard let x, let y else { return 0 }
            return x < y ? -1 : x > y ? 1 : 0
        }
        let keys = Set(cuentas)
        let fin = hoy.iso
        let extra = extrasPorDia()
        var bal = cuentas.reduce(0) { $0 + JS.n0((accounts[$1] as? ObjJS)?["balance0"]) }
        var serie: [(f: String, v: Double)] = []
        var idx = 0
        if let d0 = FechaJS.dia(JS.cadena(ord[0]["date"])) {
            var y = d0.y, m = d0.m, d = d0.d
            while true {
                let f = FechaJS.iso(y, m, d)
                guard f <= fin else { break }
                var delta = 0.0
                while idx < ord.count, let td = ord[idx]["date"] as? String, td <= f {
                    let t = ord[idx]; idx += 1
                    guard enSaldo(t) else { continue }
                    let imp = JS.n(t["amount"])
                    let a = keys.contains(JS.claveObjeto(t["account"])), b = keys.contains(JS.claveObjeto(t["transferTo"]))
                    if t["type"] as? String == "transfer" {
                        if a && !b { delta -= imp }
                        if b && !a { delta += imp }
                    } else if a { delta += (t["type"] as? String == "income" ? 1 : -1) * imp }
                }
                bal += delta
                serie.append((f, bal + (conExtras ? extra(f) : 0)))
                d += 1
                if d > FechaJS.diasMes(y, m) { d = 1; m += 1; if m > 12 { m = 1; y += 1 } }
            }
        }
        var res = serie
        if let meses, meses != 0 {
            let desde = hoy.sumandoMeses(-meses)
            res = serie.filter { $0.f >= desde }
        }
        serieMemo[clave] = res
        return res
    }

    // MARK: - ritmo (financeRitmoDatos): solo lo que usa la previsión de fin de mes

    func ritmoProyeccion() -> (proyeccion: Double, llevas: Double)? {
        let fuera: Set<String> = ["cat_inversion_gasto", "cat_coleccionables"]
        var ajusteCat: [String: Bool] = [:]
        func esAjusteCat(_ id: Any?) -> Bool {
            let k = JS.clave(id)
            if let v = ajusteCat[k] { return v }
            let v = JS.trim(JS.normalizar(categoria(id)?["name"])) == "ajuste de saldo"
            ajusteCat[k] = v
            return v
        }
        var gastoPorNombre: [String: Any] = [:]
        for c in cats where c["type"] as? String == "expense" {
            guard let n = c["name"] as? String else { return nil }
            gastoPorNombre[n.lowercased()] = c["id"]
        }
        var movs: [(date: String, valor: Double)] = []
        for t in txs {
            guard JS.verdad(t["date"]), !JS.verdad(t["viaje"]), !neutro(t) else { continue }
            if t["type"] as? String == "expense" {
                if JS.verdad(t["recurringEntryId"]) || fuera.contains(JS.cadena(t["category"] ?? "")) && t["category"] is String || esAjusteCat(t["category"]) { continue }
                movs.append((JS.cadena(t["date"]), JS.n(t["amount"])))
            } else if t["type"] as? String == "income", JS.verdad(t["category"]) {
                let nombre = JS.tx(categoria(t["category"])?["name"]).lowercased()
                guard let gasto = gastoPorNombre[nombre], JS.verdad(gasto) else { continue }
                if let g = gasto as? String, fuera.contains(g) { continue }
                if esAjusteCat(gasto) { continue }
                movs.append((JS.cadena(t["date"]), -JS.n(t["amount"])))
            }
        }
        let dia = hoy.d
        let actual = hoy.mes
        var porMes: [String: [(d: Double, valor: Double)]] = [:]
        for mv in movs { porMes[JS.slice(mv.date, 0, 7) ?? "", default: []].append((JS.numero(JS.slice(mv.date, 8, 10)), mv.valor)) }
        var primero: String?
        for t in txs { if let d = t["date"] as? String, !d.isEmpty, primero == nil || d < primero! { primero = d } }
        var validos = Set(porMes.keys.filter { m in
            guard m < actual, let p = primero else { return false }
            return m > String(p.prefix(7)) || JS.numero(JS.slice(p, 8, 10)) <= 5
        })
        for (m, h) in historicoMeses() {
            if m >= actual || Double(h.n) < Double(porMes[m]?.count ?? 0) { continue }
            porMes[m] = h.lista
            validos.insert(m)
        }
        let todos = validos.sorted()
        let meses = Array(todos.suffix(12))
        func acumulado(_ m: String, _ hasta: Double) -> Double { (porMes[m] ?? []).filter { $0.d <= hasta }.reduce(0) { $0 + $1.valor } }
        let llevas = acumulado(actual, Double(dia))
        guard meses.count >= 2 else { return nil }
        let resto = JS.cuantil(meses.map { acumulado($0, 31) - acumulado($0, Double(dia)) }, 0.5)
        return (llevas + resto, llevas)
    }

    func historicoMeses() -> [String: (n: Double, lista: [(d: Double, valor: Double)])] {
        var r: [String: (n: Double, lista: [(d: Double, valor: Double)])] = [:]
        let fuentes = ((pro["historico"] as? ObjJS)?["fuentes"] as? ObjJS) ?? [:]
        for f in fuentes.values {
            for (m, datos) in ((f as? ObjJS)?["meses"] as? ObjJS) ?? [:] {
                let o = datos as? ObjJS ?? [:]
                var mes = r[m] ?? (0, [])
                mes.n += JS.n(o["n"])
                for (_, dias) in (o["c"] as? ObjJS) ?? [:] {
                    for (d, cent) in (dias as? ObjJS) ?? [:] { mes.lista.append((JS.numero(d), JS.numero(cent) / 100)) }
                }
                r[m] = mes
            }
        }
        return r
    }

    // MARK: - pestaña resumen (pestanas.resumen del puente y finanzas-resumen.js)

    func finResMes(_ desp: Int) -> (clave: String, nombre: String) {
        let (y, m) = FechaJS.normalizar(hoy.y, hoy.m + desp)
        return (FechaJS.mesClave(y, m), Self.meses[m - 1])
    }

    func tasaAhorro(_ mes: String) -> Double? {
        let t = totalesMes(mes)
        return t.income > 0 ? (t.income - t.expense) / t.income * 100 : nil
    }

    func saldoHace(_ cuenta: String, _ dias: Double) -> Double {
        let desde = FechaJS(ahora.addingTimeInterval(-dias * 86400)).iso
        var s = saldo(cuenta)
        for t in txs {
            guard JS.verdad(t["date"]), !JS.menorIgual(t["date"], desde), enSaldo(t) else { continue }
            let imp = JS.n(t["amount"])
            if t["type"] as? String == "transfer" {
                if JS.claveObjeto(t["account"]) == cuenta { s += imp }
                if JS.claveObjeto(t["transferTo"]) == cuenta { s -= imp }
            } else if JS.claveObjeto(t["account"]) == cuenta { s -= (t["type"] as? String == "income" ? 1 : -1) * imp }
        }
        return s
    }

    func activos() -> [ObjJS] {
        var filas: [ObjJS] = cuentas.map { k in
            let ahoraV = saldo(k), antes = saldoHace(k, 30)
            let util = antes >= 50
            let nombre = JS.o((accounts[k] as? ObjJS)?["name"], k)
            let pct = JS.nulo(util ? (ahoraV - antes) / antes * 100 : nil)
            let cambio = JS.nulo(util ? nil : ahoraV - antes)
            return ["nombre": JS.cadena(nombre).lowercased(), "valor": ahoraV, "pct": pct, "cambio": cambio, "ficha": ""]
        }
        for a in cuentasInversion() {
            let cs = lista(a["contributions"])
            let con = JS.ordenEstable(cs.filter(Self.conValor)) { JS.localeCmp(JS.cadena($0["month"]), JS.cadena($1["month"])) }
            let valor = valorCuenta(a)
            let aportado = cs.reduce(0) { $0 + JS.n($1["amount"]) }
            let prev: Double? = con.count > 1 ? JS.n(con[con.count - 2]["value"]) : nil
            let pct: Double? = aportado > 0 ? (valor - aportado) / aportado * 100 : (prev.map { $0 != 0 } == true ? (valor - prev!) / prev! * 100 : nil)
            filas.append(["nombre": JS.cadena(JS.o(a["name"], "inversión")).lowercased(), "valor": valor, "pct": JS.nulo(pct),
                          "cambio": NSNull(), "ficha": JS.o(a["id"], "")])
        }
        if cuentasInversion().isEmpty, JS.verdad(JS.n0(perfil["invested"])) {
            filas.append(["nombre": "inversión", "valor": JS.numero(perfil["invested"]), "pct": NSNull(), "cambio": NSNull(), "ficha": ""])
        }
        let emergencia = JS.n0(perfil["emergency"])
        if emergencia != 0, !emergencia.isNaN {
            let hist = JS.ordenEstable(lista(perfil["history"]).filter { JS.menor($0["month"], hoy.mes) && JS.verdad(JS.numero($0["emergency"])) }) {
                JS.localeCmp(JS.cadena($1["month"]), JS.cadena($0["month"]))
            }
            let prev = hist.first.map { JS.numero($0["emergency"]) }
            let pct: Double? = prev.map { JS.verdad($0) } == true ? (emergencia - prev!) / prev! * 100 : nil
            filas.append(["nombre": "fondo de emergencia", "valor": emergencia, "pct": JS.nulo(pct), "cambio": NSNull(), "ficha": ""])
        }
        return filas
    }

    func resumen() -> ObjJS {
        func mesPanel(_ desp: Int, _ conSueldo: Bool) -> ObjJS {
            let mes = finResMes(desp), t = totalesMes(mes.clave)
            return ["nombre": mes.nombre, "entra": t.income, "sale": t.expense,
                    "sueldo": conSueldo ? sueldoPrevisto(mes.clave) : 0, "falta": conSueldo ? sueldoPorEntrar(mes.clave) : 0]
        }
        // finResHistoricoAhorro
        let actual = hoy.mes
        var primero = actual
        for t in txs {
            guard let d = t["date"] as? String else { continue }
            let m = JS.slice(d, 0, 7) ?? ""
            if FechaJS.esMes(m) && JS.menor(m, primero) { primero = m }
        }
        var meses: [(nombre: String, anio: Int, tasa: Double?)] = []
        if let inicio = FechaJS.mesDe(primero) {
            var (y, m) = inicio
            while FechaJS.mesClave(y, m) < actual {
                meses.append((Self.meses[m - 1], y, tasaAhorro(FechaJS.mesClave(y, m))))
                m += 1; if m > 12 { m = 1; y += 1 }
            }
        }
        let conTasa = meses.compactMap(\.tasa)
        // finResCaminoObjetivo
        let serie = serieDiaria(12, true)
        var porMes: [String: Double] = [:]
        var ordenMeses: [String] = []
        for p in serie { let k = String(p.f.prefix(7)); if porMes[k] == nil { ordenMeses.append(k) }; porMes[k] = p.v }
        let puntos = ordenMeses.sorted().map { (m: $0, v: porMes[$0]!) }
        let actualV = puntos.last?.v ?? patrimonioOperativo()
        let base = puntos.isEmpty ? nil : (puntos.count > 6 ? puntos.count - 7 : 0)
        let n = base.map { puntos.count - 1 - $0 } ?? 0
        let ritmo = n > 0 ? (actualV - puntos[base!].v) / Double(n) : 0
        let objetivo = JS.n0(perfil["cashTarget"]) + JS.n0(perfil["investedTarget"]) + JS.n0(perfil["emergencyTarget"])
        var mesesHasta: Int?
        if objetivo > actualV && ritmo > 0 { let q = ((objetivo - actualV) / ritmo).rounded(.up); if q.isFinite && q < 1e12 { mesesHasta = Int(q) } }
        var fechaObj = ""
        if let mh = mesesHasta, mh != 0 { let (y, m) = FechaJS.normalizar(hoy.y, hoy.m + mh); fechaObj = "\(Self.meses[m - 1]) \(y)" }
        // suscripciones y fijos
        let dia = hoy.d
        let subs = JS.ordenEstable(cobrosActivos().filter { $0.e["type"] as? String != "subscription" || vigente($0.e, hoy.iso) }
            .map { e, c -> (e: ObjJS, c: Cobro, proximo: String?, faltan: Int) in
                if c.cada > 1 {
                    let f = c.proximo(desde: hoy.iso) { vigente(e, $0) }
                    return (e, c, f, f.map { Cobro.dias(hoy.iso, $0) } ?? 9999)
                }
                return (e, c, nil, c.dia >= dia ? c.dia - dia : c.dia + FechaJS.diasMes(hoy.y, hoy.m) - dia)
            }) { JS.signo(Double($0.faltan - $1.faltan)) }
        // fin de mes (finResPanelPrevision)
        let saldoV = saldoLiquido()
        let comp = comprometido()
        let comprometidoTotal = JS.r2(comp.cobros + comp.programados + comp.planes)
        var variable = 0.0
        if let r = ritmoProyeccion() { variable = max(0, r.proyeccion - r.llevas) }
        let porEntrar = sueldoPorEntrar(actual)
        let gastos = [1, 2, 3].map { totalesMes(finResMes(-$0).clave).expense }.filter { $0 > 0 }
        let medio = gastos.isEmpty ? 0 : gastos.reduce(0, +) / Double(gastos.count)
        var catsGasto: [(String, Double)] = []
        var indice: [String: Int] = [:]
        for t in txs where t["type"] as? String == "expense" && (t["date"] as? String)?.hasPrefix(actual) == true && !neutro(t) {
            let k = JS.verdad(t["category"]) ? JS.cadena(t["category"]) : ""
            if let i = indice[k] { catsGasto[i].1 += JS.n(t["amount"]) } else { indice[k] = catsGasto.count; catsGasto.append((k, JS.n(t["amount"]))) }
        }
        let top = JS.ordenEstable(JS.ordenClavesObjeto(catsGasto)) { JS.signo($1.1 - $0.1) }.first
        let topNombre = top.map { k -> String in
            let n = categoria(texto: k.0)?["name"]
            return JS.cadena(JS.o(n, "sin categoría")).lowercased()
        } ?? ""
        return [
            "esteMes": mesPanel(0, true), "mesAnterior": mesPanel(-1, false),
            "ahorro": [
                "meses": meses.map { ["nombre": $0.nombre, "anio": $0.anio, "tasa": JS.nulo($0.tasa)] as ObjJS },
                "media": JS.nulo(conTasa.count > 1 ? conTasa.reduce(0, +) / Double(conTasa.count) : nil),
                "enCurso": ["nombre": Self.meses[hoy.m - 1], "anio": hoy.y, "tasa": JS.nulo(tasaAhorro(actual))] as ObjJS,
                "anioActual": hoy.y
            ] as ObjJS,
            "objetivo": [
                "puntos": puntos.map { [$0.m, JS.r2($0.v)] as [Any] }, "actual": actualV, "ritmo": ritmo, "objetivo": objetivo,
                "mesesHasta": mesesHasta.map { $0 as Any } ?? NSNull(), "conseguido": objetivo > 0 && actualV >= objetivo, "fecha": fechaObj
            ] as ObjJS,
            "activos": activos(),
            "suscripciones": subs.map { x -> ObjJS in
                ["id": JS.cadena(x.e["id"]), "titulo": JS.cadena(JS.o(x.e["title"], "sin nombre")), "tipo": JS.cadena(x.e["type"]),
                 "importe": x.c.importe, "alMes": x.c.alMes, "dia": x.c.dia, "faltan": x.faltan, "cuando": x.c.cuando(hoy.iso, x.proximo)]
            },
            "prevision": [
                "fin": saldoV - comprometidoTotal - variable + porEntrar, "ultimoDia": FechaJS.diasMes(hoy.y, hoy.m), "fijos": comp.cobros,
                "programados": comp.programados, "planes": comp.planes, "variable": variable,
                "porEntrar": porEntrar, "colchon": JS.nulo(medio != 0 ? (saldoV + fondoEmergenciaTotal()) / medio : nil), "top": topNombre
            ] as ObjJS
        ]
    }

    // MARK: - pestaña movimientos

    func ordenados() -> [ObjJS] {
        func claveDia(_ t: ObjJS) -> String {
            if JS.verdad(t["hora"]) { return JS.cadena(t["hora"]) }
            guard let o = t["orden"], !(o is NSNull) else { return "" }
            let s = JS.cadena(o)
            return "o" + String(repeating: "0", count: max(0, 6 - s.utf16.count)) + s
        }
        if let o = ordenadosMemo { return o }
        let claves = txs.map { (f: JS.tx($0["date"]), d: claveDia($0), id: JS.cadena($0["id"])) }
        let o = JS.ordenEstable(Array(claves.indices)) { ib, ia in
            let a = claves[ia], b = claves[ib]
            let c1 = JS.localeCmp(a.f, b.f)
            if c1 != 0 { return c1 }
            let c2 = JS.localeCmp(a.d, b.d)
            if c2 != 0 { return c2 }
            return JS.localeCmp(a.id, b.id)
        }.map { txs[$0] }
        ordenadosMemo = o
        return o
    }

    func fechaCorta(_ iso: Any?) -> String {
        let s = JS.verdad(iso) ? JS.cadena(iso) : hoy.iso
        guard let f = FechaJS.dia(s) else { return "" }
        return "\(f.d) " + String(Self.meses[f.m - 1].prefix(3))
    }

    func etiquetaNeutro(_ t: ObjJS) -> String {
        let ingreso = t["type"] as? String == "income"
        if JS.verdad(t["ahorro"]) { return ingreso ? "de tus ahorros." : "a tus ahorros." }
        if esInversion(t) { return ingreso ? "de tu inversión." : "a tu inversión." }
        if ingreso && JS.verdad(t["reembolsoDe"]) { return "devolución de una compra." }
        return "ajuste de saldo."
    }

    func fila(_ t: ObjJS) -> ObjJS {
        let esNeutro = neutro(t)
        let cat: ObjJS? = esNeutro ? ["name": String(etiquetaNeutro(t).dropLast())] : categoria(t["category"])
        func de(_ o: ObjJS?, _ k: String) -> Any? { o.flatMap { JS.verdad($0[k]) ? $0[k] : nil } }
        let catNombre = de(cat, "name")
        let cuenta = accounts[JS.claveObjeto(t["account"])] as? ObjJS
        let meta = [catNombre, de(cuenta, "name")].compactMap { $0 }.map { JS.cadena($0) }.joined(separator: ", ").lowercased()
        let importe = JS.n(t["amount"])
        let transfer = t["type"] as? String == "transfer"
        func o(_ k: String) -> Any { JS.verdad(t[k]) ? t[k]! : "" }
        return [
            "id": JS.cadena(t["id"]), "fecha": o("date"), "dia": fechaCorta(t["date"]), "tipo": o("type"),
            "titulo": JS.cadena(de(t, "note") ?? de(t, "bankNote") ?? catNombre ?? "movimiento"),
            "pendiente": JS.verdad(t["pendiente"]), "meta": meta, "importe": importe, "cifra": JS.numTexto(importe),
            "cuenta": o("account"), "destino": o("transferTo"), "categoria": o("category"), "nota": JS.cadena(de(t, "note") ?? ""),
            "hora": o("hora"), "futuro": JS.verdad(t["date"]) && JS.mayor(t["date"], hoy.iso), "neutro": esNeutro, "revisar": JS.verdad(t["needsReview"]),
            "icono": transfer ? "" : esNeutro ? (esInversion(t) ? "trend" : "coin") : JS.cadena(de(cat, "icon") ?? "other"),
            "color": transfer || esNeutro ? "" as Any : (de(cat, "color") ?? ""),
            "categoriaNombre": JS.cadena(catNombre ?? "").lowercased()
        ]
    }

    func porAjustar() -> ObjJS {
        let inc = lista(pro["incidencias"]).map { t -> ObjJS in
            let nota: Any = de(t, "note") ?? de(t, "bankNote") ?? ""
            let n: Any = JS.verdad(nota) ? nota : (de(t, "id") ?? "sin nombre")
            return ["nota": JS.cadena(n), "motivo": JS.cadena(de(t, "motivoIncidencia") ?? "")]
        }
        return ["n": txs.filter { JS.verdad($0["needsReview"]) }.count, "incidencias": inc]
    }

    private func de(_ o: ObjJS, _ k: String) -> Any? { JS.verdad(o[k]) ? o[k] : nil }

    func movimientos(_ o: ObjJS) -> ObjJS {
        let todos = ordenados()
        let pedido = JS.n(o["n"])
        let n = Int(max(30, pedido != 0 ? pedido : 30))
        return ["total": todos.count, "porAjustar": porAjustar(), "filas": todos.prefix(n).map(fila), "anioActual": hoy.y]
    }

    // MARK: - pestaña cuentas (pestanas.cuentas del puente)

    static let rangos: [(key: String, label: String, corto: String, months: Int?)] = [
        ("1m", "1 mes.", "mes.", 1), ("3m", "3 meses.", "3 m.", 3), ("6m", "6 meses.", "6 m.", 6), ("1y", "1 año.", "año.", 12), ("all", "todo.", "todo.", nil)
    ]

    // FINANCE_GRAF_VER
    static let vistasGrafica: [(id: String, nombre: String, sub: String)] = [
        ("patrimonio", "patrimonio.", "tus cuentas, la inversión y la emergencia."),
        ("liquido", "líquido.", "lo que tienes hoy en tus cuentas."),
        ("todo", "todo.", "también lo que tienes aparte del patrimonio.")
    ]

    // activosTotales (getAllAccounts)
    func activosTotales() -> Double {
        let estabilizacion = JS.numero((perfil["estabilizacion"] as? ObjJS)?["saldo"]), fuera = JS.numero(perfil["investedFuera"])
        var t = saldoLiquido() + fondoEmergenciaTotal() + JS.r2(perfil["vacation"])
        if estabilizacion > 0 { t += JS.r2(estabilizacion) }
        t += JS.r2(perfil["invested"])
        if fuera > 0 { t += JS.r2(fuera) }
        for a in lista(perfil["customAccounts"]) { t += JS.r2(a["balance"]) }
        return JS.r2(t)
    }

    // financeAparteDelPatrimonio
    private func aparteDelPatrimonio() -> (String) -> Double {
        let ahora = JS.r2(activosTotales() - patrimonioOperativo()), mesActual = hoy.mes
        let fotos = JS.ordenEstable(lista(perfil["history"]).filter { JS.menor($0["month"], mesActual) }) {
            JS.menor($0["month"], $1["month"]) ? -1 : 1
        }.map { h -> (mes: String, v: Double) in
            guard let cuentas = h["accounts"] as? ObjJS else { return (JS.cadena(h["month"]), JS.n(h["vacation"])) }
            return (JS.cadena(h["month"]), cuentas.reduce(0) { $0 + (["cash", "invested", "emergency"].contains($1.key) ? 0 : JS.n($1.value)) })
        }
        return { mes in mes >= mesActual ? ahora : (fotos.last { $0.mes <= mes }?.v ?? 0) }
    }

    // financeGrafSerie
    private func serieGrafica(_ meses: Int?, _ ver: String) -> (serie: [(f: String, v: Double)], total: Double) {
        let total = ver == "todo" ? activosTotales() : ver == "patrimonio" ? patrimonioOperativo() : saldoLiquido()
        var serie = serieDiaria(meses, ver != "liquido")
        guard !serie.isEmpty else { return ([], total) }
        if ver == "todo" {
            let aparte = aparteDelPatrimonio()
            var mes = "", suma = 0.0
            for i in serie.indices {
                let m = String(serie[i].f.prefix(7))
                if m != mes { mes = m; suma = aparte(m) }
                serie[i].v += suma
            }
        }
        serie[serie.count - 1].v = total
        return (serie, total)
    }

    func grafica(_ rangoKey: Any?, _ verId: Any?) -> ObjJS {
        let rango = Self.rangos.first { $0.key == rangoKey as? String } ?? Self.rangos[2]
        let ver = Self.vistasGrafica.first { $0.id == verId as? String } ?? Self.vistasGrafica[0]
        let (serie, total) = serieGrafica(rango.months, ver.id)
        let periodo = rango.months == 1 ? "en el último mes" : rango.months == 12 ? "en el último año" : rango.months.map { "en los últimos \($0) meses" } ?? "desde el primer movimiento"
        return [
            "rango": rango.key, "rangos": Self.rangos.map { ["key": $0.key, "corto": $0.corto, "largo": $0.label] },
            "ver": ver.id, "vistas": Self.vistasGrafica.map { ["id": $0.id, "nombre": $0.nombre] }, "sub": ver.sub,
            "inversionDesde": JS.o(perfil["inversionDesde"], ""),
            "total": total, "cambio": serie.count > 1 ? total - serie[0].v : 0, "periodo": periodo, "serie": serie.map { [$0.f, JS.r2($0.v)] as [Any] }
        ]
    }

    func avisosPresupuesto() -> [ObjJS] {
        let mes = hoy.mes
        let quedanDias = FechaJS.diasMes(hoy.y, hoy.m) - hoy.d + 1
        let plan = (perfil["budgetPlans"] as? ObjJS)?[mes] as? ObjJS
        let casillas = lista(plan?["allocations"]).filter { JS.verdad($0["categoryId"]) && !JS.verdad($0["auto"]) && JS.numero($0["amount"]) > 0 }
        var porCat: [(String, [ObjJS])] = []
        var indice: [String: Int] = [:]
        for a in casillas {
            let k = JS.cadena(a["categoryId"])
            if let i = indice[k] { porCat[i].1.append(a) } else { indice[k] = porCat.count; porCat.append((k, [a])) }
        }
        let filas = JS.ordenClavesObjeto(porCat).compactMap { par -> (nombre: String, pct: Double, gastado: Double, limite: Double)? in
            let (id, l) = par
            guard let cat = categoria(texto: id) else { return nil }
            let limite0 = l.reduce(0) { $0 + JS.numero($1["amount"]) }
            let nombre = l.count == 1 ? JS.trim(JS.tx(l[0]["label"])) : ""
            let cuenta = cuentaDeCasillas(id, l).flatMap { c in cuentasInversion().first { JS.clave($0["id"]) == JS.clave(c["id"]) } }
            let devuelto = JS.redondo(devolucionesCategoria(id, mes) * 100) / 100
            let gastado = JS.redondo((cuenta.map { gastoDeCuenta($0, mes) } ?? gastoCategoria(id, mes)) * 100) / 100
            let limite = (limite0.isNaN ? 0 : limite0) + devuelto
            let pct = limite != 0 && !limite.isNaN ? gastado / limite : 0
            return ((nombre.isEmpty ? JS.cadena(cat["name"]) : nombre).lowercased(), pct, gastado, limite)
        }.filter { $0.pct >= 0.8 }
        return JS.ordenEstable(filas) { JS.signo($1.pct - $0.pct) }.prefix(3).map {
            ["nombre": $0.nombre, "pct": JS.redondo($0.pct * 100), "queda": $0.limite - $0.gastado, "dias": quedanDias]
        }
    }

    func ritmoMes() -> Any {
        let mes = hoy.mes
        let (py, pm) = FechaJS.normalizar(hoy.y, hoy.m - 1)
        let mesPasado = FechaJS.mesClave(py, pm)
        let dia = hoy.d, diasMes = FechaJS.diasMes(hoy.y, hoy.m)
        var g1 = 0.0, antes = 0.0
        for x in txs where x["type"] as? String == "expense" && !neutro(x) && !JS.verdad(x["viaje"]) {
            let clave = JS.slice(JS.tx(x["date"]), 0, 7)
            if clave == mes { g1 += JS.n(x["amount"]) }
            else if clave == mesPasado && JS.numero(JS.slice(JS.cadena(x["date"]), 8, 1000)) <= Double(dia) { antes += JS.n(x["amount"]) }
        }
        if g1 == 0 && antes == 0 { return NSNull() }
        return ["gasto": g1, "antes": antes, "dif": g1 - antes, "dia": dia, "mesPasado": Self.meses[pm - 1],
                "previsto": JS.nulo(dia >= 5 ? JS.redondo(g1 / Double(dia) * Double(diasMes)) : nil)] as ObjJS
    }

    func listaCuentas() -> [ObjJS] {
        let desde = FechaJS(ahora.addingTimeInterval(-60 * 86400)).iso
        var r: [String: Double] = [:]
        for t in txs {
            guard JS.verdad(t["date"]), !JS.menorIgual(t["date"], desde), enSaldo(t) else { continue }
            let v = JS.n(t["amount"]), cuenta = JS.claveObjeto(t["account"])
            if t["type"] as? String == "transfer" {
                r[cuenta, default: 0] -= v
                if JS.verdad(t["transferTo"]) { r[JS.claveObjeto(t["transferTo"]), default: 0] += v }
            } else { r[cuenta, default: 0] += t["type"] as? String == "income" ? v : -v }
        }
        return cuentas.map { k in
            let s = saldo(k), d = JS.r2(r[k] ?? 0)
            let dir = abs(d) >= max(10, abs(s - d) * 0.02) ? (d > 0 ? 1 : -1) : 0
            let nombre = JS.o((accounts[k] as? ObjJS)?["name"], k.isEmpty ? "" : k)
            return ["id": k, "nombre": JS.cadena(nombre).lowercased(), "saldo": s, "cambio60": d, "tendencia": dir]
        }
    }

    func cargos(_ maximo: Int) -> ObjJS {
        let actual = Cobro.indice(hoy.iso)
        // suscripcionesPrevistas(14): lo que ya tiene su cargo este mes pasa al siguiente que toque.
        let l = JS.ordenEstable(cobrosActivos().compactMap { e, c -> (e: ObjJS, c: Cobro, fecha: String, faltan: Int)? in
            for i in actual...(actual + c.cada) {
                let mes = Cobro.mesDe(i), f = c.fecha(mes)
                if !c.toca(mes) || !vale(e, c, f) || (i == actual && cargoDelCiclo(e, mes)) { continue }
                return (e, c, f, Cobro.dias(hoy.iso, f))
            }
            return nil
        }.filter { $0.faltan <= 14 }) { JS.signo(Double($0.faltan - $1.faltan)) }
        return [
            "total": l.reduce(0) { $0 + $1.c.importe },
            "lista": l.prefix(maximo).map { x -> ObjJS in
                let cuando = x.faltan < 0 ? "por cobrar" : x.faltan == 0 ? "hoy" : x.faltan == 1 ? "mañana" : "\(Int(x.fecha.suffix(2)) ?? 0) " + String(Self.meses[Cobro.indice(x.fecha) % 12].prefix(3))
                return ["id": JS.cadena(x.e["id"]), "titulo": JS.tx(x.e["title"]), "importe": x.c.importe, "cuando": cuando]
            }
        ]
    }

    func patrimonio() -> ObjJS {
        var crudo: [(String, Any?)] = [("fondo de emergencia", perfil["emergency"]), ("reserva de vacaciones", perfil["vacation"])]
        if let e = perfil["estabilizacion"] as? ObjJS, JS.numero(e["saldo"]) > 0 { crudo.append(("reserva de estabilización", e["saldo"])) }
        for a in lista(perfil["customAccounts"]) { crudo.append((JS.cadena(JS.o(a["name"], "cuenta")).lowercased(), a["balance"])) }
        let ahorro = crudo.filter { JS.numero($0.1) > 0 }.map { (nombre: $0.0, valor: JS.r2($0.1)) }
        let horizonte = ["corto": "corto plazo", "medio": "medio plazo", "largo": "largo plazo"]
        let riesgo = ["bajo": "riesgo bajo", "medio": "riesgo medio", "alto": "riesgo alto"]
        let inversiones = cuentasInversion().map { acc -> (acc: ObjJS, valor: Double, aportado: Double, ganancia: Double, vivo: Bool) in
            let valor = JS.r2(valorCuenta(acc)), aportado = JS.r2(invertido(acc))
            return (acc, valor, aportado, JS.r2(valor - aportado), valorConPosiciones(acc) != nil)
        }
        func fuera(_ a: ObjJS) -> Bool { JS.esBool(a["enPatrimonio"]) && (a["enPatrimonio"] as? Bool) == false }
        func esEmer(_ a: ObjJS) -> Bool { JS.verdad(a["esEmergencia"]) }
        let liquido = saldoLiquido()
        let emerCuentas = inversiones.filter { esEmer($0.acc) }
        let invNormales = inversiones.filter { !esEmer($0.acc) }
        let sumaAhorro = JS.r2(ahorro.reduce(0) { $0 + $1.valor } + emerCuentas.reduce(0) { $0 + $1.valor })
        let dentro = JS.r2(invNormales.filter { !fuera($0.acc) }.reduce(0) { $0 + $1.valor })
        let fueraV = JS.r2(invNormales.filter { fuera($0.acc) }.reduce(0) { $0 + $1.valor })
        return [
            "total": JS.r2(liquido + sumaAhorro + dentro + fueraV), "patrimonio": JS.nulo(fueraV != 0 ? JS.r2(patrimonioOperativo()) : nil),
            "liquido": JS.r2(liquido), "apartado": JS.r2(sumaAhorro), "dentro": JS.r2(dentro), "fuera": JS.r2(fueraV),
            "ahorro": ahorro.map { ["nombre": $0.nombre, "valor": JS.r2($0.valor)] as ObjJS },
            "inversiones": inversiones.map { x -> ObjJS in
                let etiquetas = [esEmer(x.acc) ? "fondo de emergencia" : nil, horizonte[JS.tx(x.acc["horizonte"])], riesgo[JS.tx(x.acc["riesgo"])], fuera(x.acc) ? "fuera del patrimonio" : nil]
                    .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
                return ["id": JS.cadena(x.acc["id"]), "nombre": JS.cadena(JS.o(x.acc["name"], "inversión")).lowercased(), "valor": JS.r2(x.valor),
                        "aportado": JS.r2(x.aportado), "ganancia": JS.r2(x.ganancia), "pct": JS.nulo(x.aportado > 0 ? x.ganancia / x.aportado * 100 : nil),
                        "etiquetas": etiquetas, "vivo": x.vivo, "fuera": fuera(x.acc)]
            }
        ]
    }

    /// `extra`: salud y suscripciones detectadas, que siguen saliendo del motor JS (`cuentasExtra`).
    func cuentasTab(_ o: ObjJS, extra: ObjJS?) -> ObjJS {
        let t = totalesMes(hoy.mes)
        return [
            "grafica": grafica(o["rango"], o["ver"]),
            "porAjustar": porAjustar(), "avisosPresupuesto": avisosPresupuesto(),
            "detectadas": extra?["detectadas"] ?? ["siguenCobrando": [Any](), "propuestas": [Any]()] as ObjJS,
            "ingresos": t.income, "gastos": t.expense,
            "ratio": t.income > 0 ? t.expense / t.income : (t.expense > 0 ? 1 : 0),
            "ritmo": ritmoMes(), "cuentas": listaCuentas(), "cargos": cargos(3),
            "ultimos": ordenados().prefix(5).map(fila),
            "salud": extra?["salud"] ?? NSNull(), "patrimonio": patrimonio()
        ]
    }

    // MARK: - pestaña planificación (financeBudgetUnifiedModel)

    func cuentaDeMovimiento(_ t: ObjJS) -> Any? {
        let cs = cuentasInversion()
        if JS.verdad(t["investmentAccountId"]), cs.contains(where: { JS.clave($0["id"]) == JS.clave(t["investmentAccountId"]) }) { return t["investmentAccountId"] }
        func clave(_ a: ObjJS) -> String { JS.trim(JS.normalizar(a["traspasoTexto"])) }
        let texto = JS.normalizar(JS.cadena(de(t, "note") ?? "") + " " + JS.cadena(de(t, "bankNote") ?? ""))
        let coinciden = cs.filter { !clave($0).isEmpty && texto.contains(clave($0)) }
        if !coinciden.isEmpty { return coinciden.count == 1 ? coinciden[0]["id"] : nil }
        return cs.count == 1 && clave(cs[0]).isEmpty ? cs[0]["id"] : nil
    }

    func gastoDeCuenta(_ acc: ObjJS, _ mes: String) -> Double {
        txs.filter { t in
            esInversion(t) && abs(JS.n(t["amount"])) >= 1 && JS.busca(JS.cadena(de(t, "date") ?? ""), "^\\d{4}-\\d{2}", sinMayusculas: false)
                && JS.clave(cuentaDeMovimiento(t)) == JS.clave(acc["id"])
                && t["type"] as? String == "expense" && JS.slice(t["date"], 0, 7) == mes && !JS.verdad(t["viaje"]) && !fueraDeCategoria(t)
        }.reduce(0) { $0 + JS.n($1["amount"]) }
    }

    func cuentaDeCasillas(_ catId: String, _ casillas: [ObjJS]) -> ObjJS? {
        let cs = cuentasInversion()
        guard cs.count >= 2, esInversion(["type": "expense", "category": catId]) else { return nil }
        func palabras(_ x: Any?) -> [String] {
            JS.normalizar(x).split(whereSeparator: { c in !(c.isASCII && (c.isLetter || c.isNumber)) || c.isUppercase }).map(String.init).filter { $0.utf16.count >= 3 }
        }
        let encajan = cs.filter { acc in casillas.allSatisfy { a in let w = palabras(a["label"]); return !w.isEmpty && w.allSatisfy { palabras(acc["name"]).contains($0) } } }
        return encajan.count == 1 ? encajan[0] : nil
    }

    // Como financeProEsCategoriaViajes: lo marcado como viaje cuenta entero en la categoría de viajes y en ninguna otra.
    func esCategoriaViajes(_ catId: String) -> Bool {
        guard let c = categoria(texto: catId), c["type"] as? String == "expense" else { return false }
        let n = JS.normalizar(c["name"])
        return catId == "cat_viajes" || n.contains("viaje") || n.contains("vacacion")
    }

    func gastoCategoria(_ catId: String, _ mes: String) -> Double {
        let viajes = esCategoriaViajes(catId)
        return txs.filter { t in
            guard t["type"] as? String == "expense", JS.slice(t["date"], 0, 7) == mes, !fueraDeCategoria(t) else { return false }
            let enViaje = JS.verdad(t["viaje"])
            return viajes ? (enViaje || t["category"] as? String == catId) : (t["category"] as? String == catId && !enViaje)
        }
            .reduce(0) { $0 + JS.n($1["amount"]) }
    }

    func devolucionesCategoria(_ catId: String, _ mes: String) -> Double {
        guard let cat = categoria(texto: catId) else { return 0 }
        var vinculados = 0.0
        let viajes = esCategoriaViajes(catId)
        for t in txs where t["type"] as? String == "income" && JS.verdad(t["reembolsoDe"]) && JS.cadena(de(t, "date") ?? "").hasPrefix(mes) {
            if let c = compraDe(t), JS.verdad(c["viaje"]) ? viajes : c["category"] as? String == catId { vinculados += JS.n(t["amount"]) }
        }
        let nombre = JS.cadena(cat["name"]).lowercased()
        guard let ing = cats.first(where: { $0["type"] as? String == "income" && JS.cadena($0["name"]).lowercased() == nombre }) else { return vinculados }
        return vinculados + txs.filter { t in
            t["type"] as? String == "income" && !JS.verdad(t["reembolsoDe"]) && JS.clave(t["category"]) == JS.clave(ing["id"]) && JS.slice(t["date"], 0, 7) == mes && !fueraDeCategoria(t)
        }.reduce(0) { $0 + JS.n($1["amount"]) }
    }

    func planificacion() -> ObjJS {
        let mes = hoy.mes
        let plan = planDe(mes).plan
        let allocations = lista(plan["allocations"])
        let salary = JS.n(plan["salary"])
        let previstas = JS.n(plan["contributions"])
        let reales = JS.r2(txs.filter { t in
            t["type"] as? String == "income" && (t["date"] as? String)?.hasPrefix(mes) == true && !neutro(t) && JS.busca(JS.tx(categoria(t["category"])?["name"]), "aportaci")
        }.reduce(0) { $0 + JS.n($1["amount"]) })
        let income = JS.r2(salary + max(previstas, reales))
        let normales = allocations.filter { !JS.verdad($0["auto"]) }
        var porCat: [(String, [ObjJS])] = []
        var indice: [String: Int] = [:]
        for a in normales where JS.verdad(a["categoryId"]) {
            let k = JS.cadena(a["categoryId"])
            if let i = indice[k] { porCat[i].1.append(a) } else { indice[k] = porCat.count; porCat.append((k, [a])) }
        }
        let anterior = { () -> String in let (y, m) = FechaJS.normalizar(hoy.y, hoy.m - 1); return FechaJS.mesClave(y, m) }()
        let categorias = JS.ordenEstable(JS.ordenClavesObjeto(porCat).map { par -> ObjJS in
            let (categoryId, l) = par
            let cat = categoria(texto: categoryId)
            let planned = JS.r2(l.reduce(0) { $0 + JS.n($1["amount"]) })
            let refunded = JS.r2(devolucionesCategoria(categoryId, mes))
            let deCuenta = cuentaDeCasillas(categoryId, l)
            let gasto = { (m: String) in deCuenta.map { self.gastoDeCuenta($0, m) } ?? self.gastoCategoria(categoryId, m) }
            let spent = JS.r2(gasto(mes))
            let available = JS.r2(planned + refunded)
            let remaining = JS.r2(available - spent)
            let percentage = available > 0 ? spent / available * 100 : spent > 0 ? 100 : 0
            let status = remaining < 0 ? "superado" : percentage >= 80 ? "aviso" : "normal"
            let nombre: Any = de(cat ?? [:], "name") ?? de(l[0], "label") ?? "categoría"
            return ["id": categoryId, "nombre": JS.cadena(nombre), "planned": planned, "spent": spent, "available": available, "refunded": refunded,
                    "lastMonth": JS.r2(gasto(anterior)), "casillas": l.count, "percentage": percentage, "status": status, "remaining": remaining,
                    "estado": remaining < 0 ? JS.euros(-remaining) + " por encima" : "quedan " + JS.euros(remaining),
                    "color": cat.flatMap { de($0, "color") } ?? "", "icono": cat.flatMap { de($0, "icon") } ?? ""]
        }) { JS.signo(JS.n($1["planned"]) - JS.n($0["planned"])) }
        let otros = normales.filter { !JS.verdad($0["categoryId"]) }.map { a -> ObjJS in
            ["label": JS.cadena(de(a, "label") ?? "sin nombre"), "amount": JS.n(a["amount"])]
        }
        return ["ingresos": income, "categorias": categorias, "otros": otros]
    }
}

// MARK: - fechas en hora local, como Date de JavaScript

struct FechaJS {
    let y, m, d: Int
    let cal: Calendar

    init(_ fecha: Date) {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = .current
        cal = c
        let k = c.dateComponents([.year, .month, .day], from: fecha)
        y = k.year ?? 1970; m = k.month ?? 1; d = k.day ?? 1
        iso = Self.iso(y, m, d); mes = Self.mesClave(y, m)
    }

    let iso: String
    let mes: String

    static func dos(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }
    static func iso(_ y: Int, _ m: Int, _ d: Int) -> String { "\(y)-\(dos(m))-\(dos(d))" }
    static func mesClave(_ y: Int, _ m: Int) -> String { "\(y)-\(dos(m))" }
    static func diasMes(_ y: Int, _ m: Int) -> Int {
        switch m {
        case 2: return (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 ? 29 : 28
        case 4, 6, 9, 11: return 30
        default: return 31
        }
    }
    /// new Date(y, m - 1, 1): un mes fuera de 1...12 pasa al año que toca.
    static func normalizar(_ y: Int, _ m: Int) -> (Int, Int) {
        let i = y * 12 + (m - 1)
        let a = Int((Double(i) / 12).rounded(.down))
        return (a, i - a * 12 + 1)
    }
    /// AAAA-MM-DD (lo que entiende new Date(iso + 'T12:00:00')).
    static func dia(_ s: String) -> (y: Int, m: Int, d: Int)? {
        let u = Array(s.utf8)
        guard u.count == 10, u[4] == 45, u[7] == 45, let y = Int(s.prefix(4)), let m = Int(s.dropFirst(5).prefix(2)), let d = Int(s.suffix(2)),
              (1...12).contains(m), (1...31).contains(d), u.allSatisfy({ $0 == 45 || (48...57).contains($0) }) else { return nil }
        if d > diasMes(y, m) { return nil }
        return (y, m, d)
    }
    static func esMes(_ s: String) -> Bool {
        let u = Array(s.utf8)
        return u.count == 7 && u[4] == 45 && u.enumerated().allSatisfy { $0.offset == 4 || (48...57).contains($0.element) }
    }
    static func mesDe(_ s: String) -> (Int, Int)? {
        guard s.utf8.count >= 7, let y = Int(s.prefix(4)), let m = Int(s.dropFirst(5).prefix(2)) else { return nil }
        return (y, m)
    }
    /// setMonth(getMonth() + n) sobre hoy a mediodía: un día que no existe en ese mes pasa al siguiente.
    func sumandoMeses(_ n: Int) -> String {
        var (a, mm) = Self.normalizar(y, m + n)
        var dd = d
        let dim = Self.diasMes(a, mm)
        if dd > dim { dd -= dim; mm += 1; if mm > 12 { mm = 1; a += 1 } }
        return Self.iso(a, mm, dd)
    }
}

// MARK: - JavaScript

enum JS {
    static func esBool(_ v: Any?) -> Bool {
        guard let n = v as? NSNumber else { return false }
        return CFGetTypeID(n) == CFBooleanGetTypeID()
    }

    /// Number(v)
    static func numero(_ v: Any?) -> Double {
        switch v {
        case nil: return .nan
        case is NSNull: return 0
        case let s as String: return deTexto(s)
        case let n as NSNumber: return n.doubleValue
        case let a as [Any]: return a.isEmpty ? 0 : a.count == 1 ? deTexto(cadena(a[0])) : .nan
        default: return .nan
        }
    }

    static func deTexto(_ s0: String) -> Double {
        let s = trim(s0)
        if s.isEmpty { return 0 }
        switch s {
        case "Infinity", "+Infinity": return .infinity
        case "-Infinity": return -.infinity
        default: break
        }
        let u = Array(s.utf8)
        if u.count > 2, u[0] == 48, [120, 88, 111, 79, 98, 66].contains(u[1]) {
            let base = [120, 88].contains(u[1]) ? 16 : [111, 79].contains(u[1]) ? 8 : 2
            return Int(s.dropFirst(2), radix: base).map(Double.init) ?? .nan
        }
        var i = 0
        if i < u.count, u[i] == 43 || u[i] == 45 { i += 1 }
        var digitos = 0
        while i < u.count, (48...57).contains(u[i]) { i += 1; digitos += 1 }
        if i < u.count, u[i] == 46 { i += 1; while i < u.count, (48...57).contains(u[i]) { i += 1; digitos += 1 } }
        guard digitos > 0 else { return .nan }
        if i < u.count, u[i] == 101 || u[i] == 69 {
            i += 1
            if i < u.count, u[i] == 43 || u[i] == 45 { i += 1 }
            var e = 0
            while i < u.count, (48...57).contains(u[i]) { i += 1; e += 1 }
            guard e > 0 else { return .nan }
        }
        guard i == u.count else { return .nan }
        return Double(s) ?? .nan
    }

    /// Number(v) || 0
    static func n(_ v: Any?) -> Double { let x = numero(v); return x.isNaN ? 0 : x }
    /// Number(v || 0)
    static func n0(_ v: Any?) -> Double { verdad(v) ? numero(v) : 0 }
    /// Copia con diccionarios y textos de Swift: los de JSONSerialization se puentean en cada lectura y eso se notaba.
    static func nativo(_ v: Any) -> Any {
        switch v {
        case let s as String: var c = s; c.makeContiguousUTF8(); return c
        case let d as [String: Any]:
            var r = [String: Any](minimumCapacity: d.count)
            for (k, x) in d { var c = k; c.makeContiguousUTF8(); r[c] = nativo(x) }
            return r
        case let a as [Any]: return a.map(nativo)
        default: return v
        }
    }

    /// v || '' convertido con String
    static func tx(_ v: Any?) -> String { verdad(v) ? cadena(v) : "" }
    /// v || otro
    static func o(_ v: Any?, _ otro: Any) -> Any { verdad(v) ? v! : otro }
    static func oCero(_ v: Double?) -> Double { guard let v, !v.isNaN else { return 0 }; return v }

    static func verdad(_ v: Any?) -> Bool {
        switch v {
        case nil: return false
        case is NSNull: return false
        case let s as String: return !s.isEmpty
        case let n as NSNumber: return esBool(n) ? n.boolValue : (n.doubleValue != 0 && !n.doubleValue.isNaN)
        default: return true
        }
    }
    static func verdad(_ d: Double) -> Bool { d != 0 && !d.isNaN }

    /// String(v)
    static func cadena(_ v: Any?) -> String {
        switch v {
        case nil: return "undefined"
        case is NSNull: return "null"
        case let s as String: return s
        case let n as NSNumber: return esBool(n) ? (n.boolValue ? "true" : "false") : numTexto(n.doubleValue)
        case let a as [Any]: return a.map { $0 is NSNull ? "" : cadena($0) }.joined(separator: ",")
        default: return "[object Object]"
        }
    }

    /// Number.prototype.toString
    static func numTexto(_ d: Double) -> String {
        if d.isNaN { return "NaN" }
        if d.isInfinite { return d < 0 ? "-Infinity" : "Infinity" }
        if d == 0 { return "0" }
        if d == d.rounded(), abs(d) < 1e18 { return String(Int64(d)) }
        return "\(d)"
    }

    /// Una clave para comparar con === (el tipo cuenta; undefined es «u»).
    static func clave(_ v: Any?) -> String {
        switch v {
        case nil: return "u"
        case is NSNull: return "null"
        case let s as String: return "s:" + s
        case let n as NSNumber: return esBool(n) ? "b:\(n.boolValue)" : "n:" + numTexto(n.doubleValue)
        default: return "o"
        }
    }
    /// Lo que es v como clave de un objeto (obj[v]).
    static func claveObjeto(_ v: Any?) -> String { cadena(v) }

    /// Math.round
    static func redondo(_ x: Double) -> Double {
        guard x.isFinite else { return x }
        let r = x.rounded(.down)
        let v = x - r >= 0.5 ? r + 1 : r
        return v == 0 && x < 0 ? -0.0 : v
    }
    /// finRedondo, invRedondo, presRedondo, n2
    static func r2(_ v: Any?) -> Double { redondo(n(v) * 100) / 100 }
    static func r2(_ d: Double) -> Double { redondo((d.isNaN ? 0 : d) * 100) / 100 }

    static func nulo(_ d: Double?) -> Any { guard let d, d.isFinite else { return NSNull() }; return d }
    static func signo(_ d: Double) -> Int { d < 0 ? -1 : d > 0 ? 1 : 0 }

    static func trim(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// financeProNormalizar(s): minúsculas y sin tildes.
    static func normalizar(_ v: Any?) -> String {
        let s = verdad(v) ? cadena(v) : ""
        let d = s.lowercased().decomposedStringWithCanonicalMapping
        return String(String.UnicodeScalarView(d.unicodeScalars.filter { !(0x300...0x36F).contains($0.value) }))
    }

    /// String(v).slice(a, b) si v es texto (las fechas); nil si no lo es (en la web sería un error o undefined).
    static func slice(_ v: Any?, _ a: Int, _ b: Int) -> String? {
        guard let s = v as? String else { return nil }
        let u8 = s.utf8
        if u8.allSatisfy({ $0 < 0x80 }) {
            let e = min(b, u8.count)
            guard a < e else { return "" }
            return String(s[u8.index(u8.startIndex, offsetBy: a)..<u8.index(u8.startIndex, offsetBy: e)])
        }
        let u = Array(s.utf16), e = min(b, u.count)
        guard a < e else { return "" }
        return String(decoding: u[a..<e], as: UTF16.self)
    }

    // Comparaciones de JavaScript entre textos (por unidades UTF-16); con algo que no es texto, false.
    static func cmp(_ a: Any?, _ b: Any?) -> Int? {
        guard let x = a as? String, let y = b as? String else { return nil }
        return x.utf16.lexicographicallyPrecedes(y.utf16) ? -1 : x.utf16.elementsEqual(y.utf16) ? 0 : 1
    }
    static func menor(_ a: Any?, _ b: Any?) -> Bool { cmp(a, b) == -1 }
    static func mayor(_ a: Any?, _ b: Any?) -> Bool { cmp(a, b) == 1 }
    static func menorIgual(_ a: Any?, _ b: Any?) -> Bool { (cmp(a, b) ?? 1) <= 0 }
    static func mayorIgual(_ a: Any?, _ b: Any?) -> Bool { (cmp(a, b) ?? -1) >= 0 }

    static let locale = Locale.current

    /// localeCompare. Vía rápida: textos ASCII con la misma forma (cifras donde el otro tiene cifras, el resto igual),
    /// como fechas, horas o «o000012»: ahí la colación da lo mismo que comparar byte a byte.
    static func localeCmp(_ a: String, _ b: String) -> Int {
        if a.utf8.count == b.utf8.count {
            var misma = true, r = 0
            for (x, y) in zip(a.utf8, b.utf8) {
                if x == y { continue }
                guard (48...57).contains(x), (48...57).contains(y) else { misma = false; break }
                if r == 0 { r = x < y ? -1 : 1 }
            }
            if misma && a.utf8.allSatisfy({ $0 < 0x80 }) { return r }
        }
        switch a.compare(b, options: [], range: nil, locale: locale) {
        case .orderedAscending: return -1
        case .orderedDescending: return 1
        case .orderedSame: return 0
        }
    }

    /// Array.prototype.sort con comparador: estable.
    static func ordenEstable<T>(_ l: [T], _ cmp: (T, T) -> Int) -> [T] {
        l.enumerated().sorted { a, b in
            let c = cmp(a.element, b.element)
            return c != 0 ? c < 0 : a.offset < b.offset
        }.map(\.element)
    }

    /// Object.entries: las claves que parecen índices de array van primero y en orden numérico.
    static func ordenClavesObjeto<T>(_ l: [(String, T)]) -> [(String, T)] {
        func indice(_ k: String) -> UInt32? {
            guard let n = UInt32(k), n < UInt32.max, String(n) == k else { return nil }
            return n
        }
        let num = l.filter { indice($0.0) != nil }.sorted { indice($0.0)! < indice($1.0)! }
        return num + l.filter { indice($0.0) == nil }
    }

    static func busca(_ s: String, _ patron: String, sinMayusculas: Bool = true) -> Bool {
        s.range(of: patron, options: sinMayusculas ? [.regularExpression, .caseInsensitive] : [.regularExpression]) != nil
    }

    static func cuantil(_ valores: [Double], _ q: Double) -> Double {
        let v = valores.sorted()
        guard !v.isEmpty else { return 0 }
        let pos = Double(v.count - 1) * q, i = Int(pos.rounded(.down))
        return v[i] + ((i + 1 < v.count ? v[i + 1] : v[i]) - v[i]) * (pos - Double(i))
    }

    /// financeMoney: Intl.NumberFormat('es-ES', 2 decimales) y «€». Cifras con su representación más corta y redondeo
    /// hacia fuera en el empate, como ICU; los miles con punto a partir de 10.000.
    static func euros(_ v: Double) -> String {
        let x = v.isNaN ? 0 : v
        // Number(value || 0): un -0 llega como 0.
        let negativo = x < 0
        var d = Decimal(string: numTexto(abs(x)), locale: Locale(identifier: "en_US_POSIX")) ?? 0
        var r = Decimal()
        NSDecimalRound(&r, &d, 2, .plain)
        let s = NSDecimalNumber(decimal: r).stringValue
        let partes = s.split(separator: ".", omittingEmptySubsequences: false)
        let entero = String(partes[0])
        var dec = partes.count > 1 ? String(partes[1]) : ""
        while dec.count < 2 { dec += "0" }
        var conPuntos = entero
        if entero.count >= 5 {
            var grupos: [String] = []
            var resto = Substring(entero)
            while resto.count > 3 { grupos.insert(String(resto.suffix(3)), at: 0); resto = resto.dropLast(3) }
            grupos.insert(String(resto), at: 0)
            conPuntos = grupos.joined(separator: ".")
        }
        return (negativo ? "-" : "") + conPuntos + "," + dec + "\u{00A0}€"
    }

    /// Lo que JSON.stringify haría con NaN e infinitos (null), para que JSONSerialization no falle.
    static func limpio(_ v: Any) -> Any {
        switch v {
        case let d as Double where !d.isFinite: return NSNull()
        case let o as ObjJS: return o.mapValues { limpio($0) }
        case let a as [Any]: return a.map { limpio($0) }
        default: return v
        }
    }
}

/// Para RendimientoAppTests, que también compila contra versiones sin este archivo: la llama por nombre.
@objc(CalculoFinanzasMedida) final class CalculoFinanzasMedida: NSObject {
    @objc static func pestana(_ tab: NSString, _ caja: AnyObject) {
        guard let doc = caja as? DocumentoBitacora else { return }
        _ = CalculoFinanzas.pestana(tab as String, doc: doc, opciones: tab == "movimientos" ? ["n": 30] : [:])
    }
}
