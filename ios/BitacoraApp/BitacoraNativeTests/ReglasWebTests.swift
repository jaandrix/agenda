import XCTest
@testable import BitacoraNative

// Las reglas que la web y el iPhone calculan cada uno por su lado. CasosReglas.json sale de js/ con
// `node pruebas/reglas-ios.mjs --escribir`. Datos inventados.
final class ReglasWebTests: XCTestCase {
    private func dia(_ s: String) -> LocalDay { LocalDay(iso: s)! }
    private func doc(_ s: String) throws -> DocumentoBitacora { try DocumentoBitacora(datos: Data(s.utf8)) }
    private func madrid(_ iso: String, _ hora: Int, _ minuto: Int = 0) -> Date {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = CalendarioBitacora.madrid.zona
        let d = dia(iso)
        return cal.date(from: DateComponents(year: d.year, month: d.month, day: d.day, hour: hora, minute: minuto))!
    }
    private func casos() throws -> JSONValue {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "CasosReglas", withExtension: "json"))
        return try LectorJSON.valor(Data(contentsOf: url))
    }
    private func entradas(_ d: DocumentoBitacora) -> [JSONValue] { ((try? d.valor(de: "entries")) ?? nil)?.lista ?? [] }
    private func aplicar(_ d: DocumentoBitacora, _ ops: OperacionBitacora...) -> DocumentoBitacora { AplicarOperaciones.sobre(d, ops).0 }

    // MARK: eventos que se repiten

    func testCadaSerieCaeEnLosMismosDiasQueEnLaWeb() throws {
        let c = try casos()
        let hoy = dia(c["hoy"]!.texto!)
        let series = try XCTUnwrap(c["series"]?.lista)
        XCTAssertGreaterThan(series.count, 10)
        for s in series {
            let e = try XCTUnwrap(s["e"]?.objeto), id = e["id"]!.texto!
            let dias = Repeticion.entre(e, desde: dia("2026-12-01"), hasta: dia("2028-03-01"), max: 900)
            XCTAssertEqual(dias.map(\.iso), s["dias"]!.lista!.compactMap { $0["date"]?.texto }, id)
            XCTAssertEqual(dias.map { Repeticion.idOcurrencia(id, e, $0) }, s["dias"]!.lista!.compactMap { $0["id"]?.texto }, id)
            XCTAssertEqual(Repeticion.diaEnLista(e, hoy: hoy)?.iso, s["enLista"]?.texto, id)
            if let t = s["texto"]?.texto, !t.isEmpty { XCTAssertEqual(Repeticion.texto(e), t) }
            for x in s["soltar"]?.lista ?? [] {
                let f = dia(x["fecha"]!.texto!)
                var lista = [JSONValue.object(e)]
                SeriesOp.soltarDia(id, f, &lista)
                XCTAssertEqual(JSONValue.array(lista), x["queda"], "\(id) \(f.iso)")
                // Reintentar la misma operación no quita otro día.
                let una = lista
                SeriesOp.soltarDia(id, f, &lista)
                XCTAssertEqual(lista, una, "\(id) \(f.iso)")
            }
        }
        for a in c["avisos"]?.lista ?? [] {
            XCTAssertEqual(Repeticion.avisos(a["e"]!.objeto!).map { String($0) }, a["minutos"]!.lista!.compactMap(\.comoId))
        }
    }

    private let serie = #"{"entries": [{"id": "e1", "type": "event", "title": "clase", "date": "2026-12-28", "time": "09:00", "nuevoDeLaWeb": 7, "coste": {"gastos": ["t1"]}, "entradas": [{"id": "q1", "qr": "abc"}], "repite": {"cada": "semana", "dias": [1, 3], "algo": "x"}}, {"id": "otro", "type": "event", "title": "cena", "date": "2026-12-30"}]}"#

    func testElCalendarioYEventosEnsenanCadaDia() throws {
        let d = try doc(serie)
        let enero = LecturaCalendario.mes(d, YearMonth(year: 2027, month: 1)!).porDia
        XCTAssertEqual(enero.keys.sorted().map(\.iso), ["2027-01-04", "2027-01-06", "2027-01-11", "2027-01-13", "2027-01-18", "2027-01-20", "2027-01-25", "2027-01-27"])
        let e = try XCTUnwrap(enero[dia("2027-01-04")]?.first)
        XCTAssertEqual([e.id, e.idGuardado, e.repeticion], ["e1@2027-01-04", "e1", "cada lunes y miércoles"])
        XCTAssertEqual(e.primero, dia("2026-12-28"))
        let primero = LecturaCalendario.mes(d, YearMonth(year: 2026, month: 12)!).porDia[dia("2026-12-28")]?.first
        XCTAssertEqual([primero?.id, primero?.serie], ["e1", "e1"])
        // En la lista de eventos, una fila: la de su próximo día.
        let v = VistaEventos.desde(d, hoy: dia("2026-12-29"))
        XCTAssertEqual(v.proximos.map(\.evento.id).sorted(), ["e1@2026-12-30", "otro"])
        XCTAssertTrue(v.pasados.isEmpty)
    }

    func testSoloEseDiaSacaUnEventoSueltoYConservaLoQueNoConoce() throws {
        let op = SeriesOp.opSuelto(serie: "e1", dia: dia("2027-01-04"), id: "nuevo", campos: ["title": "clase en otra aula", "date": "2027-01-05", "time": "10:00", "noExiste": "x"])
        let d = aplicar(try doc(serie), op)
        let l = entradas(d)
        XCTAssertEqual(l.count, 3)
        XCTAssertEqual(l[0]["repite"]?["salvo"], .array([.string("2027-01-04")]))
        XCTAssertEqual(l[0]["repite"]?["algo"], .string("x"))
        let s = l[2]
        XCTAssertEqual([s["id"], s["serieId"], s["title"], s["date"], s["time"]].map { $0?.texto }, ["nuevo", "e1", "clase en otra aula", "2027-01-05", "10:00"])
        XCTAssertEqual(s["nuevoDeLaWeb"], .number("7"))
        XCTAssertEqual(s["entradas"]?.lista?.count, 1)
        for k in ["repite", "coste", "noExiste"] { XCTAssertNil(s[k], k) }
        XCTAssertEqual(entradas(aplicar(d, op)), l)
        // Borrar la serie se lleva sus días sueltos y nada más.
        XCTAssertEqual(entradas(aplicar(d, SeriesOp.opBorrar(serie: "e1"))).compactMap { $0["id"]?.texto }, ["otro"])
    }

    func testGuardarLaRepeticionComoElFormularioDeLaWeb() throws {
        let base = try doc(#"{"entries": [{"id": "e1", "type": "event", "title": "clase", "date": "2026-12-29", "time": "09:00", "raro": [1]}]}"#)
        func regla(_ s: String) -> JSONValue { try! LectorJSON.valor(Data(s.utf8)) }
        // Un martes con lunes y miércoles: empieza el miércoles.
        let op = SeriesOp.opGuardar(id: "e1", repite: regla(#"{"cada": "semana", "dias": [3, 1]}"#), avisos: [10, 1440])
        var d = aplicar(base, op)
        XCTAssertEqual(entradas(d)[0]["date"], .string("2026-12-30"))
        XCTAssertEqual(entradas(d)[0]["repite"], regla(#"{"cada": "semana", "dias": [1, 3]}"#))
        XCTAssertEqual(entradas(d)[0]["avisos"], regla("[10, 1440]"))
        XCTAssertEqual(entradas(d)[0]["raro"], regla("[1]"))
        XCTAssertEqual(entradas(aplicar(d, op)), entradas(d))
        // Mover la fecha quita los días quitados que ya no cuentan.
        d = aplicar(d, SeriesOp.opSoltar(serie: "e1", dia: dia("2027-01-04")), SeriesOp.opSoltar(serie: "e1", dia: dia("2027-01-13")),
                    SeriesOp.opGuardar(id: "e1", fecha: dia("2027-01-06")))
        XCTAssertEqual(entradas(d)[0]["repite"]?["salvo"], regla(#"["2027-01-13"]"#))
        XCTAssertEqual(entradas(d)[0]["date"], .string("2027-01-06"))
        // El ancla del día 31 se queda si no cambian ni la fecha ni el tipo.
        let mes = try doc(#"{"entries": [{"id": "m", "type": "event", "date": "2027-02-28", "repite": {"cada": "mes", "ancla": "2027-01-31"}}]}"#)
        let igual = aplicar(mes, SeriesOp.opGuardar(id: "m", repite: regla(#"{"cada": "mes", "hasta": "2027-12-31"}"#)))
        XCTAssertEqual(entradas(igual)[0]["repite"], regla(#"{"cada": "mes", "ancla": "2027-01-31", "hasta": "2027-12-31"}"#))
        let movida = aplicar(mes, SeriesOp.opGuardar(id: "m", fecha: dia("2027-03-15")))
        XCTAssertEqual(entradas(movida)[0]["repite"], regla(#"{"cada": "mes"}"#))
        // Dejar de repetirse, y los avisos de siempre sin campos.
        d = aplicar(d, SeriesOp.opGuardar(id: "e1", repite: .null, avisos: [60]))
        XCTAssertNil(entradas(d)[0]["repite"])
        XCTAssertNil(entradas(d)[0]["avisos"])
        XCTAssertEqual(entradas(aplicar(d, SeriesOp.opGuardar(id: "e1", avisos: [])))[0]["sinAviso"], .bool(true))
    }

    // MARK: cobros que no son mensuales

    func testLosCobrosSalenLosMismosDiasQueEnLaWeb() throws {
        let c = try casos(), hoy = c["hoy"]!.texto!
        for x in try XCTUnwrap(c["cobros"]?.lista) {
            let e = x["e"]!.objeto!, id = e["id"]!.texto!, cobro = Cobro(e)
            XCTAssertEqual(cobro.cada, RutinasRecurrentesOp.entero(x["cada"]), id)
            XCTAssertEqual(cobro.dia, RutinasRecurrentesOp.entero(x["dia"]), id)
            XCTAssertEqual(Dinero.decimal(x["importe"]), LecturaFinanzas.importeCobro(e, cobro), id)
            XCTAssertEqual(cobro.proximo(desde: hoy) { LecturaFinanzas.suscripcionVigente(e, fecha: $0) }, x["proximo"]?.texto, id)
            let d = try doc(EscritorJSON.texto(.object(["entries": .array([.object(e)])])))
            var salen: [String] = []
            var mes = YearMonth(year: 2026, month: 12)!
            while mes < YearMonth(year: 2029, month: 6)! {
                for (dia, l) in LecturaCalendario.mes(d, mes).porDia.sorted(by: { $0.key < $1.key }) {
                    for p in l where p.tipo == "pago" {
                        salen.append(dia.iso)
                        XCTAssertNotEqual(p.meta, Dinero.formato(0), id)
                    }
                }
                mes = mes.month == 12 ? YearMonth(year: mes.year + 1, month: 1)! : YearMonth(year: mes.year, month: mes.month + 1)!
            }
            XCTAssertEqual(salen, x["calendario"]!.lista!.compactMap { $0.lista?.first?.texto }, id)
        }
    }

    func testLoAnualNoSeCobraCadaMesEnElFinDeMes() throws {
        // Enero de 2027: un seguro de 120 € que cae en marzo no resta; en marzo, entero; y un plan con precio, lo que falta.
        let d = try doc(#"{"financePro": {"accounts": {"bancos": {"name": "Banco", "balance0": 1000}}, "transactions": [{"id": "g1", "type": "expense", "amount": 20, "account": "efectivo", "date": "2027-03-02"}], "programados": [{"id": "p", "date": "2027-03-20", "amount": 15}]}, "entries": [{"id": "s", "type": "subscription", "title": "seguro", "amount": 0, "renewalDay": 0, "cobro": {"cada": 12, "importe": 120, "dia": 31, "mes": "2026-03"}}, {"id": "v", "type": "event", "title": "cena", "date": "2027-03-25", "coste": {"previsto": 50, "gastos": ["g1"]}}]}"#)
        let enero = CalculoFinanzas(d, ahora: madrid("2027-01-10", 12)).comprometido()
        XCTAssertEqual([enero.cobros, enero.programados, enero.planes], [0, 0, 0])
        let marzo = CalculoFinanzas(d, ahora: madrid("2027-03-10", 12)).comprometido()
        XCTAssertEqual([marzo.cobros, marzo.programados, marzo.planes], [120, 15, 30])
        let s = LecturaFinanzas.leerSuscripciones(entries: entradas(d), pro: [:], hoy: dia("2027-01-10")).first
        XCTAssertEqual(s?.importe, 120)
        XCTAssertEqual(s?.equivalenteMensual, 10)
        XCTAssertEqual(s?.proximaFecha, "2027-03-31")
        XCTAssertEqual(Cobro(entradas(d)[0].objeto!).cuando("2026-12-28", "2027-03-31"), "cada año, el 31 mar 2027")
    }

    // MARK: semana de mínimos y cartas

    func testLasRutinasYRecurrentesParadasComoEnLaWeb() throws {
        let c = try casos(), hoy = dia(c["hoy"]!.texto!)
        for x in try XCTUnwrap(c["rutinas"]?.lista) {
            let id = x["h"]!["id"]!.texto!
            let v = LecturaRutinas.vista(try doc(EscritorJSON.texto(.object(["habits": .array([x["h"]!])]))), hoy: hoy)
            XCTAssertEqual(v.rutinas.count, x["toca"]?.booleano == true ? 1 : 0, id)
            if let r = v.rutinas.first { XCTAssertEqual(r.racha, RutinasRecurrentesOp.entero(x["racha"]), id) }
        }
        for x in try XCTUnwrap(c["recurrentes"]?.lista) {
            XCTAssertEqual(LecturaPlanificador.tocaHoy(x["t"]!.objeto!, hoy), x["toca"]?.booleano, x["t"]!["id"]!.texto!)
        }
    }

    func testLoApartadoNoSaleYVuelveSinMarcaDeAtrasado() throws {
        let p = try XCTUnwrap(try casos()["plan"])
        let d = try doc(EscritorJSON.texto(.object(["dayPlanner": p["dayPlanner"]!])))
        func igual(_ l: [TareaPlan], _ web: JSONValue?) {
            let w = web?.lista ?? []
            XCTAssertFalse(w.isEmpty)
            let mias = l.sorted { $0.id < $1.id }
            XCTAssertEqual(mias.map(\.id), w.compactMap { $0["id"]?.texto })
            XCTAssertEqual(mias.map(\.arrastrada), w.map { $0["atrasada"]?.booleano == true })
        }
        let mediodia = madrid("2026-12-28", 12)
        let hoy = LecturaPlanificador.vista(d, ahora: mediodia)
        igual(hoy.tareas, p["hoy"])
        igual(LecturaPlanificador.vista(d, desplazamiento: 1, ahora: mediodia).tareas, p["manana"])
        XCTAssertEqual(hoy.sinDia.map(\.id), p["sinDia"]!.lista!.compactMap { $0["id"]?.texto })
        // A la 1:30 del 29 aún es el 28: lo apartado solo el 28 sigue fuera; a las 4:00 ya sale.
        XCTAssertFalse(LecturaPlanificador.vista(d, ahora: madrid("2026-12-29", 1, 30)).tareas.contains { $0.id == "apartadaHoy" })
        let t = LecturaPlanificador.vista(d, ahora: madrid("2026-12-29", 4)).tareas.first { $0.id == "apartadaHoy" }
        XCTAssertEqual(t?.arrastrada, false)
        // Al marcarla se trae a hoy sin contarla como atrasada, y conserva lo suyo.
        let ms = Int64(mediodia.timeIntervalSince1970 * 1000)
        let q = aplicar(d, .marcarTarea(id: "volvioHoy", hecha: true, momentoMs: ms), .marcarTarea(id: "atrasada", hecha: true, momentoMs: ms))
        let l = ((try q.valor(de: "dayPlanner"))?["days"]?["2026-12-28"]?.lista ?? [])
        let vuelve = try XCTUnwrap(l.first { $0["id"]?.texto == "volvioHoy" }), tarde = try XCTUnwrap(l.first { $0["id"]?.texto == "atrasada" })
        XCTAssertNil(vuelve["arrastrado"])
        XCTAssertNil(vuelve["fechaPrevista"])
        XCTAssertNotNil(vuelve["apartada"])
        XCTAssertEqual(tarde["fechaPrevista"]?.texto, "2026-12-26")
    }

    func testUnaCartaCerradaNoEnsenaSuTexto() throws {
        let c = try XCTUnwrap(try casos()["cartas"])
        let d = try doc(EscritorJSON.texto(.object(["entries": c["entries"]!, "studies": c["studies"]!, "notes": c["notes"]!])))
        XCTAssertEqual(c["notes"]!.lista!.map { CartaConLlave.texto($0.objeto!, d, hoy: dia("2026-12-28")) }, c["textos"]!.lista!.compactMap(\.texto))
        let fichas = LecturaNotas.fichas(d)
        XCTAssertEqual(fichas.count, c["notes"]!.lista!.count)
        for f in fichas {
            XCTAssertTrue(f.cerrada && f.suelta)
            XCTAssertFalse([f.titulo, f.cuerpo, f.completo, f.extracto, f.clave].joined().contains("secreto"))
        }
        // Abierta en la web es una nota suelta más; y escribir en la nota de hoy no toca ninguna carta.
        let abierta = LecturaNotas.fichas(try doc(#"{"notes": [{"id": "a", "suelta": true, "date": "", "content": "hola", "updatedAt": "2026-12-27T23:30:00.000Z", "carta": {"cerrada": "x", "abierta": "y"}}]}"#))[0]
        XCTAssertEqual([abierta.titulo, abierta.fecha, abierta.mes], ["hola", "28.12.2026", "sueltas"])
        XCTAssertFalse(abierta.cerrada)
        let e = aplicar(d, .anadirANota(id: "nueva", dia: "2026-12-28", texto: "algo", creada: "2026-12-28T10:00:00.000Z", apunteId: "ap"))
        XCTAssertEqual(Array(try e.valor(de: "notes")!.lista!.prefix(c["notes"]!.lista!.count)), c["notes"]!.lista!)
    }

    // MARK: deshacer lo del conector y recurrentes

    func testElParcheSeDeshaceComoEnLaWeb() throws {
        let c = try casos()
        for x in try XCTUnwrap(c["parches"]?.lista) {
            let id = x["id"]!.texto!
            var m = ParcheConector()
            XCTAssertEqual(m.revertir(x["parche"]!.objeto!, x["ahora"]), x["queda"], id)
            XCTAssertEqual(m.saltado, x["saltado"]?.booleano, id)
        }
        for x in try XCTUnwrap(c["planes"]?.lista) {
            let id = x["id"]!.texto!, dh = ["accion": JSONValue.string("tarea"), "parche": .object(["dayPlanner": x["parche"]!])]
            let r = try XCTUnwrap(ParcheConector.deshacer(dh, ["dayPlanner": x["ahora"]!]), id)
            XCTAssertEqual(r.r["dayPlanner"] ?? nil, x["queda"], id)
            XCTAssertEqual(r.saltado, x["saltado"]?.booleano, id)
        }
    }

    func testDeshacerUnaLineaConParcheRespetaLoTuyo() throws {
        let linea = #"{"id": "ia_1", "tipo": "cambio", "resumen": "x", "origen": "auto", "deshacer": {"accion": "restaurar", "id": "e1", "antes": {"title": "cena", "place": "casa"}, "parche": {"entries": {"l": [{"k": "ie1", "p": {"o": {"title": {"a": "cena", "d": "ia"}}}}]}}}}"#
        let d = try doc(#"{"registroConector": [\#(linea)], "entries": [{"id": "e1", "type": "event", "title": "ia", "place": "mía", "nuevoDeLaWeb": 1}]}"#)
        let l = try d.valor(de: "registroConector")!.lista![0].objeto!
        XCTAssertTrue(OperacionesExtra.sePuedeDeshacer(l))
        let q = aplicar(d, OperacionesExtra.op(OperacionesExtra.quitarConector, ["ref": .string("ia_1")]))
        let e = try XCTUnwrap(entradas(q).first)
        XCTAssertEqual([e["title"]?.texto, e["place"]?.texto], ["cena", "mía"])
        XCTAssertEqual(e["nuevoDeLaWeb"], .number("1"))
        XCTAssertEqual(try q.valor(de: "registroConector")!.lista![0]["deshecho"], .bool(true))
        // Lo que rehace cuentas de inversión o del fondo se deshace en la web: aquí ni se ofrece ni se toca.
        for dh in [#"{"accion": "fondo", "parche": {"financeProfile": {"o": {}}}}"#, #"{"accion": "quitar", "coleccion": "movimiento", "id": "t1", "emergencia": 20}"#, #"{"accion": "dia", "parche": {"dailyEffort": {"o": {}}}}"#] {
            XCTAssertFalse(OperacionesExtra.sePuedeDeshacer(["deshacer": try LectorJSON.valor(Data(dh.utf8))]), dh)
        }
    }

    func testLoQueNoSePuedeAplicarQuedaDicho() throws {
        func op(_ ref: String, _ json: String) throws -> OperacionBitacora {
            OperacionesExtra.op(OperacionesExtra.conector, ["ref": .string(ref), "op": try LectorJSON.valor(Data(json.utf8)), "cuando": .string("2026-12-28T10:00:00.000Z"), "hoy": .string("2026-12-28"), "origen": .string("auto")])
        }
        let d = try doc(#"{"dayPlanner": {"days": {}, "backlog": []}, "registroConector": []}"#)
        let falla = try op("ia_1", #"{"tipo": "editar_tarea", "id": "no-existe", "cambios": {"titulo": "x"}, "resumen": "llamar"}"#)
        let q = aplicar(d, falla, try op("ia_2", #"{"tipo": "tarea", "titulo": "buena"}"#), falla)
        let reg = try q.valor(de: "registroConector")!.lista!
        XCTAssertEqual(reg.compactMap { $0["id"]?.texto }, ["ia_2", "ia_1"])
        XCTAssertEqual(reg[1]["origen"]?.texto, "fallido")
        XCTAssertEqual(reg[1]["deshacer"], .null)
        XCTAssertTrue(reg[1]["resumen"]!.texto!.hasPrefix("no se ha podido aplicar: "))
        XCTAssertTrue(OperacionesExtra.fallida("ia_1", en: q))
        XCTAssertFalse(OperacionesExtra.fallida("ia_2", en: q))
    }

    // MARK: avisos dentro de la app

    func testElAvisoDuraLoQueSeTardaEnLeerlo() {
        XCTAssertEqual(AvisoApp(titulo: "deshecho.").segundos, 3.2)
        XCTAssertEqual(AvisoApp(titulo: "no se pudo cambiar.", error: true).segundos, 5)
        XCTAssertEqual(AvisoApp(titulo: String(repeating: "a", count: 60)).segundos, 5.2, accuracy: 0.001)
        XCTAssertEqual(AvisoApp(titulo: String(repeating: "a", count: 400), error: true).segundos, 9)
        XCTAssertEqual(AvisoApp(titulo: "no se pudo cambiar.", error: true).leido, "error: no se pudo cambiar.")
    }

    func testLaTarjetaDeLoQueLlegaDeFuera() throws {
        let uno = try XCTUnwrap(AvisoApp.deFuera(hechos: ["tarea «llamar»."], origenes: ["Siri"], esperan: 0, fallidos: 0))
        XCTAssertEqual([uno.titulo, uno.detalle], ["1 cambio aplicado desde Siri.", "tarea «llamar»."])
        XCTAssertEqual(uno.segundos, 10)
        XCTAssertTrue(uno.conVer)
        let tres = try XCTUnwrap(AvisoApp.deFuera(hechos: ["a", "b", "c"], origenes: ["Claude o ChatGPT", "tu correo"], esperan: 1, fallidos: 2))
        XCTAssertEqual(tres.titulo, "3 cambios aplicados desde fuera de la app.")
        XCTAssertEqual(tres.detalle, "1 espera tu validación. 2 sin aplicar. a; b y 1 más.")
        XCTAssertTrue(tres.error)
        let espera = try XCTUnwrap(AvisoApp.deFuera(hechos: [], origenes: [], esperan: 2, fallidos: 0))
        XCTAssertEqual([espera.titulo, espera.detalle], ["2 esperan tu validación.", ""])
        XCTAssertNil(AvisoApp.deFuera(hechos: [], origenes: ["Siri"], esperan: 0, fallidos: 0))
        XCTAssertEqual(uno.tono, .bien)
        XCTAssertEqual(espera.tono, .neutro)
        XCTAssertEqual(AvisoApp(titulo: "cambio validado.").tono, .bien)
        XCTAssertEqual(AvisoApp(titulo: "aún no hay datos en este iphone.").tono, .neutro)
        XCTAssertEqual(AvisoApp(titulo: "no se pudo cambiar.", error: true).tono, .error)
        XCTAssertEqual(BandejaConector.conFechas("cena el 2026-12-29 y viaje el 2027-01-03, el 2026-02-30", hoy: "2026-12-29"),
                       "cena hoy y viaje el 3 de enero, el 2026-02-30")
    }

    func testUnaRecurrenteAManoGuardaLoElegido() throws {
        var a = AjustesRecurrente()
        a.frecuencia = "semanal"; a.diasSemana = [4, 1]
        var m = AjustesRecurrente()
        m.frecuencia = "mensual"; m.diaMes = 31
        var n = AjustesRecurrente()
        n.frecuencia = "intervalo"; n.intervaloDias = 3; n.intervaloInicio = "2026-12-28"
        let ops = [("s", a), ("m", m), ("n", n)].map { RutinasRecurrentesOp.opGuardarRecurrente(id: $0.0, texto: $0.0, ajustes: $0.1, hoy: "2026-12-28") }
        let l = try AplicarOperaciones.sobre(try doc("{}"), ops).0.valor(de: "recurringTasks")!.lista!.map { $0.objeto! }
        XCTAssertEqual(l.map { $0["frecuencia"]?.texto }, ["semanal", "mensual", "intervalo"])
        XCTAssertEqual(l.map { AjustesRecurrente.de($0) }.map(\.frecuencia), ["semanal", "mensual", "intervalo"])
        let toca = { (o: [String: JSONValue], iso: String) in LecturaPlanificador.tocaHoy(o, self.dia(iso)) }
        XCTAssertEqual(["2026-12-28", "2026-12-29", "2026-12-31"].map { toca(l[0], $0) }, [true, false, true])
        XCTAssertEqual(["2027-02-27", "2027-02-28", "2028-02-28", "2028-02-29"].map { toca(l[1], $0) }, [false, true, false, true])
        XCTAssertEqual(["2026-12-28", "2026-12-29", "2026-12-31"].map { toca(l[2], $0) }, [true, false, true])
    }

    func testCadaAntelacionEsUnAvisoYCabenEnElLimite() throws {
        let d = try doc(#"{"entries": [{"id": "a", "type": "event", "title": "médico", "date": "2027-01-10", "time": "10:00", "place": "centro", "avisos": [0, 60, 1440, 10080]}, {"id": "b", "type": "event", "title": "callado", "date": "2026-12-29", "time": "10:00", "sinAviso": true}]}"#)
        let a = AvisosLocales.deseados(d, ahora: madrid("2026-12-28", 12))
        XCTAssertEqual(a.map(\.id), ["evento-a-2027-01-10-10080", "evento-a-2027-01-10-1440", "evento-a-2027-01-10", "evento-a-2027-01-10-0"])
        XCTAssertEqual(a.map(\.cuando), [madrid("2027-01-03", 10), madrid("2027-01-09", 10), madrid("2027-01-10", 9), madrid("2027-01-10", 10)])
        XCTAssertEqual(a.map(\.cuerpo), ["en una semana, a las 10:00, centro.", "mañana, a las 10:00, centro.", "a las 10:00, centro.", "empieza ahora, a las 10:00, centro."])

        // Una diaria con dos avisos: los más próximos, sin pasar del cupo de iOS.
        let diaria = try doc(#"{"entries": [{"id": "s", "type": "event", "title": "paseo", "date": "2026-12-01", "time": "20:00", "repite": {"cada": "dia"}, "avisos": [0, 30]}]}"#)
        let l = AvisosLocales.deseados(diaria, ahora: madrid("2026-12-28", 12))
        XCTAssertEqual(l.count, 44)
        XCTAssertEqual(l.first?.id, "evento-s@2026-12-28-2026-12-28-30")
        XCTAssertEqual(l.last?.cuando, madrid("2027-01-18", 20))
        XCTAssertEqual(Set(l.map(\.id)).count, 44)

        // «Un día antes» es a la misma hora aunque esa noche se adelante el reloj.
        let marzo = try doc(#"{"entries": [{"id": "m", "type": "event", "title": "x", "date": "2027-03-28", "time": "10:00", "avisos": [1440]}]}"#)
        XCTAssertEqual(AvisosLocales.deseados(marzo, ahora: madrid("2027-03-20", 12)).map(\.cuando), [madrid("2027-03-27", 10)])
    }
}
