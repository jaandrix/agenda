import XCTest
@testable import BitacoraNative

// La red de seguridad del cálculo nativo de Finanzas (CalculoFinanzas): sobre los mismos documentos, cada pestaña portada
// tiene que dar lo mismo que el motor JS (las funciones de la web en JavaScriptCore) al céntimo. Los documentos: uno
// pequeño, uno sintético con todo lo raro (traspasos, ahorros, ajustes, viajes, reembolsos, inversión con posiciones,
// presupuestos, suscripciones dadas de baja, varios meses hasta hoy) y los extractos anonimizados de pruebas/extractos
// importados con el motor (CasosFinanzas.json, de node pruebas/finanzas-swift-casos.mjs), con y sin prepararFinanzas.
final class CalculoFinanzasTests: XCTestCase {
    private static let opciones: [(String, String)] = [("resumen", "{}"), ("planificacion", "{}"), ("movimientos", #"{"n":30}"#), ("movimientos", #"{"n":5000}"#),
                                                        ("cuentas", #"{"rango":"6m","ver":"liquido"}"#), ("cuentas", #"{"rango":"all","ver":"patrimonio"}"#), ("cuentas", #"{"rango":"1m","ver":"patrimonio"}"#), ("cuentas", #"{"rango":"all","ver":"todo"}"#)]

    private func comparar(_ doc: DocumentoBitacora, _ caso: String, motor: MotorFinanzas? = nil, file: StaticString = #filePath, line: UInt = #line) async throws {
        let m: MotorFinanzas
        if let motor { m = motor } else { m = MotorFinanzas(); try await m.cargar(doc) }
        for (tab, op) in Self.opciones {
            let js = try await m.pestanaDatos(tab, opciones: op)
            let o = (try JSONSerialization.jsonObject(with: Data(op.utf8))) as? ObjJS ?? [:]
            // Salud y detectadas siguen en el motor JS (cuentasExtra): se le pasan las suyas y tienen que ser las mismas.
            let jsObj = try JSONSerialization.jsonObject(with: js) as? ObjJS ?? [:]
            var extra: ObjJS?
            if tab == "cuentas" {
                let e = try JSONSerialization.jsonObject(with: try await m.crudo("cuentasExtra")) as? ObjJS ?? [:]
                var d: [String] = []
                Self.diferencias(e["salud"] ?? NSNull(), jsObj["salud"] ?? NSNull(), "salud", &d)
                Self.diferencias(e["detectadas"] ?? NSNull(), jsObj["detectadas"] ?? NSNull(), "detectadas", &d)
                XCTAssert(d.isEmpty, "cuentasExtra: " + d.joined(separator: "\n"), file: file, line: line)
                extra = e
            }
            let sw = try XCTUnwrap(CalculoFinanzas.pestana(tab, doc: doc, opciones: o, precios: [:], extra: extra), "\(caso) \(tab)", file: file, line: line)
            var dif: [String] = []
            Self.diferencias(try JSONSerialization.jsonObject(with: js), try JSONSerialization.jsonObject(with: sw), "\(tab)", &dif)
            XCTAssert(dif.isEmpty, "\(caso), \(tab) \(op): \(dif.count) diferencias\n" + dif.prefix(25).joined(separator: "\n"), file: file, line: line)
            // Y la vista lo entiende igual.
            switch tab {
            case "resumen": XCTAssertNoThrow(try JSONDecoder().decode(ModeloResumen.self, from: sw), caso, file: file, line: line)
            case "planificacion": XCTAssertNoThrow(try JSONDecoder().decode(ModeloPlanificacion.self, from: sw), caso, file: file, line: line)
            case "cuentas": XCTAssertNoThrow(try JSONDecoder().decode(ModeloCuentas.self, from: sw), caso, file: file, line: line)
            default: XCTAssertNoThrow(try JSONDecoder().decode(ModeloMovimientos.self, from: sw), caso, file: file, line: line)
            }
        }
    }

    static func diferencias(_ a: Any, _ b: Any, _ ruta: String, _ r: inout [String]) {
        switch (a, b) {
        case let (x as [String: Any], y as [String: Any]):
            for k in Set(x.keys).union(y.keys).sorted() {
                guard let vx = x[k], let vy = y[k] else { r.append("\(ruta).\(k): js \(x[k].map { "\($0)" } ?? "falta"), swift \(y[k].map { "\($0)" } ?? "falta")"); continue }
                diferencias(vx, vy, ruta + "." + k, &r)
            }
        case let (x as [Any], y as [Any]):
            if x.count != y.count { r.append("\(ruta): js \(x.count) elementos, swift \(y.count)") }
            for i in 0..<min(x.count, y.count) { diferencias(x[i], y[i], "\(ruta)[\(i)]", &r) }
        case let (x as NSNumber, y as NSNumber):
            let bx = JS.esBool(x), by = JS.esBool(y)
            if bx || by {
                if bx != by || x.boolValue != y.boolValue { r.append("\(ruta): js \(x), swift \(y)") }
            } else if abs(x.doubleValue - y.doubleValue) > 0.005 {
                r.append("\(ruta): js \(x), swift \(y)")
            }
        case let (x as String, y as String):
            if x != y { r.append("\(ruta): js «\(x)», swift «\(y)»") }
        case (is NSNull, is NSNull): break
        default: r.append("\(ruta): js \(a), swift \(b)")
        }
    }

    private func doc(_ o: Any) throws -> DocumentoBitacora {
        try DocumentoBitacora(datos: JSONSerialization.data(withJSONObject: o))
    }

    // MARK: - casos

    func testLasCategoriasDeBaseSonLasDeLaWeb() async throws {
        let m = MotorFinanzas()
        try await m.cargar(try doc(["financePro": ["categories": []]]))
        let js = try await m.pestana("movimientos", opciones: #"{"n":30}"#, como: ModeloMovimientos.self)
        XCTAssertNotNil(js)
        // La web normaliza un financePro sin categorías con financeProDefaultCategories(): las mismas que aquí.
        let c = CalculoFinanzas(try doc(["financePro": ["categories": [], "transactions": [["id": "a", "type": "expense", "amount": 1, "date": "2026-01-02", "category": "cat_gasolina"]]]]))
        XCTAssertEqual(c.cats.count, CalculoFinanzas.categoriasBase.count)
        try await comparar(try doc(["financePro": ["categories": [], "transactions": CalculoFinanzas.categoriasBase.enumerated().map { i, cat in
            ["id": "t\(i)", "type": cat["type"]!, "amount": 1 + i, "date": "2026-01-0\(1 + i % 9)", "category": cat["id"]!]
        }]]), "categorías de base")
    }

    func testDocumentoPequeno() async throws {
        let base = #"""
        {"financePro": {"accounts": {"efectivo": {"name": "Efectivo", "balance0": 0}, "bancos": {"name": "Ibercaja", "balance0": 100}, "online": {"name": "Revolut", "balance0": 0}},
         "categories": [], "transactions": [{"id": "t1", "type": "expense", "amount": 12.5, "account": "bancos", "date": "2026-11-02", "note": "Café", "rara": {"x": 1}}]},
         "entries": [{"id": "sub_1", "type": "subscription", "title": "Netflix", "amount": 12.99, "renewalDay": 3, "active": true}],
         "financeProfile": {}, "otra": [1, 2, 3]}
        """#
        try await comparar(try DocumentoBitacora(datos: Data(base.utf8)), "pequeño")
        try await comparar(try doc(["otra": 1]), "vacío")
    }

    func testExtractosImportados() async throws {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "CasosFinanzas", withExtension: "json"))
        let casos = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        XCTAssertEqual(casos.count, 2)
        for (nombre, d) in casos.sorted(by: { $0.key < $1.key }) { try await comparar(try doc(d), nombre) }
    }

    func testSintetico() async throws {
        try await comparar(try doc(Self.sintetico()), "sintético")
    }

    /// El camino de la app: el motor prepara Finanzas, la diferencia va a la cola como operación y el cálculo en Swift
    /// sobre el documento nuevo da lo mismo que el motor (que ya tiene el estado preparado en memoria). Y lo mismo tras
    /// guardar un movimiento como el editor.
    func testTrasPrepararYGuardarComoLaApp() async throws {
        var d = try doc(Self.sintetico())
        let m = MotorFinanzas()
        try await m.cargar(d)
        if let p = try await m.preparar(), let cambios = try LectorJSON.valor(p)["cambios"], cambios != .null,
           let op = CambioFinanzas.operacion(cambios, sobre: d) {
            d = AplicarOperaciones.sobre(d, [op]).0
        }
        try await m.cargar(d)
        try await comparar(d, "preparado", motor: m)
        var b = try await m.llamar("movimientoDatos", ["", "expense"], como: EditorMovimientoView.Borrador.self)
        b.id = "ptx_q_calculo"; b.importe = "3,20"; b.nota = "café"; if b.cuenta.isEmpty { b.cuenta = "bancos" }
        let r = try await m.crudo("guardarMovimiento", [String(data: try JSONEncoder().encode(b), encoding: .utf8) ?? "{}"])
        let op = try XCTUnwrap(CambioFinanzas.operacion(try XCTUnwrap(LectorJSON.valor(r)["cambios"]), sobre: d))
        d = AplicarOperaciones.sobre(d, [op]).0
        try await m.cargar(d)
        try await comparar(d, "tras guardar", motor: m)
    }

    func testFormatoDeEurosComoIntl() {
        XCTAssertEqual(JS.euros(1234.5), "1234,50\u{00A0}€")
        XCTAssertEqual(JS.euros(12345.678), "12.345,68\u{00A0}€")
        XCTAssertEqual(JS.euros(1234567), "1.234.567,00\u{00A0}€")
        XCTAssertEqual(JS.euros(0.125), "0,13\u{00A0}€")
        XCTAssertEqual(JS.euros(1.005), "1,01\u{00A0}€")
        XCTAssertEqual(JS.euros(-3.5), "-3,50\u{00A0}€")
        XCTAssertEqual(JS.euros(-0.0), "0,00\u{00A0}€")
        XCTAssertEqual(JS.redondo(-0.5), -0.0)
        XCTAssertEqual(JS.redondo(2.5), 3)
        XCTAssertEqual(JS.numero(" 12.5 "), 12.5)
        XCTAssertTrue(JS.numero("12,5").isNaN)
        XCTAssertEqual(JS.numero(""), 0)
        XCTAssertEqual(JS.numTexto(12), "12")
        XCTAssertEqual(JS.numTexto(12.5), "12.5")
    }

    /// Lo que cuesta cada pestaña en Swift y en el motor JS sobre el documento de los extractos (para el informe).
    func testMedirSwiftFrenteAJS() async throws {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "CasosFinanzas", withExtension: "json"))
        let casos = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        let d = try doc(try XCTUnwrap(casos["extractos preparados"]))
        for (tab, op) in Self.opciones.prefix(5) where !op.contains("5000") {
            let o = (try JSONSerialization.jsonObject(with: Data(op.utf8))) as? ObjJS ?? [:]
            var sw: [Double] = [], js: [Double] = []
            for _ in 0..<5 {
                let t0 = Date()
                _ = CalculoFinanzas.pestana(tab, doc: d, opciones: o, precios: [:])
                sw.append(Date().timeIntervalSince(t0) * 1000)
                let m = MotorFinanzas()
                try await m.cargar(d)
                let t1 = Date()
                _ = try await m.pestanaDatos(tab, opciones: op)
                js.append(Date().timeIntervalSince(t1) * 1000)
            }
            print(String(format: "MEDIDA-FINANZAS|%@|swift %.1f ms|js %.1f ms", tab, sw.sorted()[2], js.sorted()[2]))
        }
    }

    // MARK: - documento sintético

    static func sintetico() -> [String: Any] {
        let hoy = FechaJS(Date())
        func dia(_ atras: Int, _ d: Int) -> String {
            let (y, m) = FechaJS.normalizar(hoy.y, hoy.m - atras)
            return FechaJS.iso(y, m, min(d, FechaJS.diasMes(y, m)))
        }
        func mes(_ atras: Int) -> String { String(dia(atras, 1).prefix(7)) }
        var txs: [[String: Any]] = []
        for k in 0..<9 {
            let p = "m\(k)_"
            txs.append(["id": p + "sueldo", "type": "income", "amount": 1500 + k, "account": "bancos", "date": dia(k, 1), "category": "cat_sueldo", "note": "NOMINA EMPRESA"])
            txs.append(["id": p + "comida", "type": "expense", "amount": 30.55 + Double(k), "account": "bancos", "date": dia(k, 3), "category": "cat_comida", "note": "Mercadona", "orden": 2])
            txs.append(["id": p + "comida2", "type": "expense", "amount": "12.40", "account": "bancos", "date": dia(k, 3), "category": "cat_comida", "orden": 1])
            txs.append(["id": p + "ocio", "type": "expense", "amount": 12.35, "account": "online", "date": dia(k, 10), "category": "cat_ocio", "hora": "21:30"])
            txs.append(["id": p + "tras", "type": "transfer", "amount": 200, "account": "bancos", "transferTo": "online", "date": dia(k, 5)])
            txs.append(["id": p + "colchon", "type": "transfer", "amount": 25, "account": "online", "transferTo": "colchon", "date": dia(k, 6)])
            txs.append(["id": p + "ahorro", "type": "expense", "amount": 50, "account": "online", "date": dia(k, 6), "ahorro": true, "note": "To pocket"])
            txs.append(["id": "ptx_adj_" + p, "type": "income", "amount": 3.21, "account": "efectivo", "date": dia(k, 7)])
            txs.append(["id": p + "viaje", "type": "expense", "amount": 80, "account": "online", "date": dia(k, 8), "category": "cat_viajes", "viaje": true])
            txs.append(["id": p + "inv", "type": "expense", "amount": 100, "account": "bancos", "date": dia(k, 2), "category": "cat_inversion_gasto", "note": "Traspaso MyInvestor"])
            txs.append(["id": p + "reemb", "type": "income", "amount": 10, "account": "bancos", "date": dia(k, 4), "reembolsoDe": p + "comida", "category": "cat_reembolso"])
            txs.append(["id": p + "devol", "type": "income", "amount": 5, "account": "bancos", "date": dia(k, 4), "category": "cat_comida_ing"])
            txs.append(["id": p + "aporta", "type": "income", "amount": 60, "account": "bancos", "date": dia(k, 9), "category": "cat_regalo", "note": "Bizum familia"])
            txs.append(["id": "ptx_rec_sub_1_" + mes(k), "type": "expense", "amount": 12.99, "account": "bancos", "date": dia(k, 3), "category": "cat_ocio", "recurringEntryId": "sub_1", "conciliado": k % 2 == 0])
            txs.append(["id": p + "cana", "type": "expense", "amount": 4.5, "account": "efectivo", "date": dia(k, 12), "category": "cat_canas", "needsReview": k == 0])
        }
        txs.append(["id": "pend", "type": "income", "amount": 20, "account": "bancos", "date": dia(0, 1), "pendiente": true, "note": "pendiente"])
        txs.append(["id": "futuro", "type": "expense", "amount": 99, "account": "bancos", "date": FechaJS(Date().addingTimeInterval(3 * 86400)).iso, "category": "cat_compras"])
        txs.append(["id": "sincat", "type": "expense", "amount": 7, "account": "online", "date": dia(1, 15), "needsReview": true])
        txs.append(["id": 42, "type": "expense", "amount": 1, "account": "online", "date": dia(1, 15), "category": "cat_otros_gasto"])
        txs.append(["id": "A_mayus", "type": "expense", "amount": 2, "account": "online", "date": dia(1, 15), "category": "cat_otros_gasto"])
        txs.append(["id": "a_minus", "type": "expense", "amount": 3, "account": "online", "date": dia(1, 15), "category": "cat_otros_gasto"])
        txs.append(["id": "vacio", "type": "expense", "amount": "", "account": "online", "date": dia(2, 15)])
        let cats: [[String: Any]] = CalculoFinanzas.categoriasBase + [["id": "cat_canas", "name": "Cañas", "icon": "beer", "type": "expense", "color": "#123456"]]
        let pro: [String: Any] = [
            "accounts": ["efectivo": ["name": "Efectivo", "balance0": 40], "bancos": ["name": "Ibercaja", "balance0": 2500.5], "online": ["name": "Revolut", "balance0": 0],
                         "colchon": ["name": "Colchón", "balance0": 1000]],
            "categories": cats, "transactions": txs,
            "programados": [["id": "pr1", "date": dia(0, 31), "amount": 33.3, "note": "cena"], ["id": "pr2", "date": dia(0, 31), "amount": 9.99], ["id": "pr3", "date": dia(-2, 1), "amount": 70]],
            "incidencias": [["id": "inc1", "note": "raro", "motivoIncidencia": "sin fecha"], ["id": "inc2"]],
            "historico": ["fuentes": ["f1": ["meses": [mes(11): ["n": 40, "c": ["cat_comida": ["3": 4500, "20": 1250]]]]]]]
        ]
        let perfil: [String: Any] = [
            "history": [["month": mes(1), "invested": 1200, "emergency": 600], ["month": mes(4), "invested": 1000, "emergency": 500]],
            "invested": 1300, "emergency": 650, "cashTarget": 10000, "investedTarget": 5000, "inversionDesde": dia(6, 15),
            "investmentAccounts": [
                ["id": "inv_1", "name": "MyInvestor indexados", "traspasoTexto": "myinvestor",
                 "contributions": [["month": mes(2), "amount": 100, "value": 1150], ["month": mes(1), "amount": 100]],
                 "posiciones": [["id": "p1", "tipo": "etf", "fuente": "yahoo", "idPrecio": "VWCE.DE",
                                 "operaciones": [["id": "o1", "fecha": dia(2, 3), "tipo": "compra", "cantidad": 2, "precio": 100, "comision": 1]]]]],
                ["id": "inv_2", "name": "Cripto", "contributions": [["month": mes(3), "amount": 50]], "enPatrimonio": false]
            ],
            "budgetPlans": [mes(0): ["salary": 1500, "contributions": 40, "allocations": [
                ["id": "a1", "label": "comida", "amount": 300, "categoryId": "cat_comida"],
                ["id": "a2", "label": "comida extra", "amount": 50, "categoryId": "cat_comida"],
                ["id": "a3", "label": "ocio", "amount": 10, "categoryId": "cat_ocio"],
                ["id": "a4", "label": "myinvestor", "amount": 100, "categoryId": "cat_inversion_gasto"],
                ["id": "a5", "label": "cañas", "amount": 4.5, "categoryId": "cat_canas"],
                ["id": "a6", "label": "varios", "amount": 40],
                ["id": "a7", "label": "suscripciones", "amount": 12.99, "auto": "subscription"]
            ]]],
            "budgetHistory": [["month": mes(1), "salary": 1400, "allocations": [["id": "h1", "label": "comida", "amount": 250, "categoryId": "cat_comida"]]]]
        ]
        let entries: [[String: Any]] = [
            ["id": "sub_1", "type": "subscription", "title": "Netflix", "amount": 12.99, "renewalDay": 3, "active": true],
            ["id": "sub_baja", "type": "subscription", "title": "Spotify", "amount": 10.99, "renewalDay": 20, "active": false, "bajas": [["desde": dia(2, 1)]]],
            ["id": "sub_nueva", "type": "subscription", "title": "Nueva", "amount": 5, "renewalDay": 28, "altaDesde": dia(-1, 1)],
            ["id": "fijo", "type": "fixed_expense", "title": "Alquiler", "amount": 550, "renewalDay": 28],
            ["id": "fijo_texto", "type": "fixed_expense", "title": "Gimnasio", "amount": "29.90", "renewalDay": "15"],
            ["id": "evento", "type": "event", "title": "Otra cosa"],
            // Cada varios meses (con amount y renewalDay a cero, como los deja la web) y planes con precio.
            ["id": "anual", "type": "subscription", "title": "Seguro", "amount": 0, "renewalDay": 0, "cobro": ["cada": 12, "importe": 120, "dia": 31, "mes": mes(0)]],
            ["id": "trimestral", "type": "fixed_expense", "title": "Agua", "amount": 0, "renewalDay": 0, "cobro": ["cada": 3, "importe": 45.6, "dia": 9, "mes": mes(-1)]],
            ["id": "bienal", "type": "subscription", "title": "Dominio", "amount": 0, "renewalDay": 0, "active": false, "bajas": [["desde": dia(1, 1)]],
             "cobro": ["cada": 24, "importe": 30, "dia": 5, "mes": mes(0)]],
            ["id": "pagada", "type": "fixed_expense", "title": "Fondo", "amount": 0, "renewalDay": 0, "cobro": ["cada": 2, "importe": 100, "dia": 3, "mes": mes(0)]],
            ["id": "plan_1", "type": "event", "title": "Concierto", "date": dia(0, 28), "endDate": dia(0, 31), "coste": ["previsto": 60, "gastos": ["m0_ocio", 42]]],
            ["id": "plan_2", "type": "event", "title": "Cena", "date": dia(0, 31), "coste": ["previsto": 33.3]],
            ["id": "plan_3", "type": "event", "title": "Lejos", "date": dia(-3, 5), "coste": ["previsto": 500]],
            ["id": "viaje_1", "type": "travel", "title": "Costa", "startDate": dia(0, 8), "endDate": dia(-1, 3), "coste": ["previsto": 300], "expenses": [["amount": 15]]]
        ]
        return ["financePro": pro, "financeProfile": perfil, "entries": entries]
    }
}
