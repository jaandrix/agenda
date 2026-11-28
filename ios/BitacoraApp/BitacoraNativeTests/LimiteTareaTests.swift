import XCTest
@testable import BitacoraNative

// 3.5: fecha límite de las tareas (LimiteTareaOp), aparte del día en que se hacen. Mismo formato que plazoPoner en
// js/planificador.js: `fechaLimite` y `horaLimite` dentro de la tarea.
final class LimiteTareaTests: XCTestCase {
    private func doc(_ json: String) throws -> DocumentoBitacora { try DocumentoBitacora(datos: Data(json.utf8)) }
    private func tarea(_ d: DocumentoBitacora, _ id: String) -> [String: JSONValue]? {
        let p = AplicarOperaciones.planificador((try? d.valor(de: "dayPlanner")) ?? nil)
        return AplicarOperaciones.buscar(id, en: p).flatMap { AplicarOperaciones.tareaEn($0, p) }
    }
    // 20-11-2026 a las 12:00 en Madrid.
    private let ahora = Date(timeIntervalSince1970: 1_795_172_400)

    private let base = #"{"raro": 1, "dayPlanner": {"days": {"2026-11-20": [{"id": "a", "title": "hoy", "time": "", "done": false, "otro": "se conserva"}], "2026-11-23": [{"id": "b", "title": "luego", "time": "10:00", "done": false, "fechaLimite": "2026-11-21", "horaLimite": "17:45"}], "2026-11-30": [{"id": "c", "title": "lejos", "time": "", "done": false, "fechaLimite": "2026-12-15"}]}, "backlog": [{"id": "d", "title": "sin día", "done": false}]}}"#

    func testPonerYQuitarEsIdempotenteYConservaLoAjeno() throws {
        let d = try doc(base)
        let ops = [LimiteTareaOp.op(id: "a", fecha: "2026-11-22", hora: "09:30"), LimiteTareaOp.op(id: "d", fecha: "2026-11-25", hora: nil)]
        let (r, parche) = AplicarOperaciones.sobre(d, ops)
        XCTAssertEqual(Array(parche.keys), ["dayPlanner"])
        XCTAssertEqual(tarea(r, "a")?["fechaLimite"], .string("2026-11-22"))
        XCTAssertEqual(tarea(r, "a")?["horaLimite"], .string("09:30"))
        XCTAssertEqual(tarea(r, "a")?["otro"], .string("se conserva"))
        XCTAssertEqual(tarea(r, "d")?["fechaLimite"], .string("2026-11-25"))
        XCTAssertNil(tarea(r, "d")?["horaLimite"])
        XCTAssertEqual(try r.valor(de: "raro"), try d.valor(de: "raro"))
        XCTAssertTrue(AplicarOperaciones.sobre(r, ops).1.isEmpty)
        // Sin fecha (o con una que no existe) se quitan las dos claves; una hora sola no pone plazo.
        let (r2, _) = AplicarOperaciones.sobre(r, [LimiteTareaOp.op(id: "a", fecha: nil, hora: "09:30"), LimiteTareaOp.op(id: "d", fecha: "2026-02-30", hora: nil)])
        XCTAssertNil(tarea(r2, "a")?["fechaLimite"])
        XCTAssertNil(tarea(r2, "a")?["horaLimite"])
        XCTAssertNil(tarea(r2, "d")?["fechaLimite"])
        // Una tarea que ya no está no se resucita.
        XCTAssertTrue(AplicarOperaciones.sobre(d, [LimiteTareaOp.op(id: "zz", fecha: "2026-11-22", hora: nil)]).1.isEmpty)
    }

    func testTextoDelPlazo() throws {
        let hoy = try XCTUnwrap(LocalDay(iso: "2026-11-20"))
        let t = { (f: String, h: String?) in LimiteTareaOp.texto(fecha: LocalDay(iso: f)!, hora: h, hoy: hoy) }
        XCTAssertEqual(t("2026-11-20", "17:45").texto, "vence hoy 17:45")
        XCTAssertTrue(t("2026-11-20", nil).urgente)
        XCTAssertEqual(t("2026-11-21", nil).texto, "vence mañana")
        XCTAssertFalse(t("2026-11-21", nil).urgente)
        XCTAssertEqual(t("2026-11-27", nil).texto, "entrega vie 27")
        XCTAssertEqual(t("2026-11-19", nil).texto, "venció ayer")
        XCTAssertEqual(t("2026-11-17", nil).texto, "venció hace 3 días")
        XCTAssertTrue(t("2026-11-17", nil).urgente)
    }

    func testVencenProntoSinRepetirLoDeHoy() throws {
        let d = try doc(base)
        let (r, _) = AplicarOperaciones.sobre(d, [LimiteTareaOp.op(id: "a", fecha: "2026-11-20", hora: nil)])
        let v = LecturaPlanificador.vista(r, ahora: ahora)
        XCTAssertEqual(v.tareas.map(\.id), ["a"])
        XCTAssertEqual(v.tareas.first?.limite?.iso, "2026-11-20")
        // «b» está planificada el 23 y vence el 21: sale; «c» vence en diciembre: no.
        XCTAssertEqual(v.vencenPronto.map(\.id), ["b"])
        XCTAssertEqual(v.vencenPronto.first?.diaPlan?.iso, "2026-11-23")
        XCTAssertEqual(v.vencenPronto.first?.plazo(hoy: LocalDay(iso: "2026-11-20")!)?.texto, "vence mañana 17:45")
        // Otro día que no es hoy no lleva «vence pronto.».
        XCTAssertTrue(LecturaPlanificador.vista(r, desplazamiento: 1, ahora: ahora).vencenPronto.isEmpty)
    }

    // Inglés a las 17:45: la tarea del trabajo va el día de entrega sin hora y con la entrega de fecha límite.
    func testTrabajoDeEstudiosUsaLaFechaLimite() throws {
        let d = try doc(#"{"dayPlanner": {"days": {}, "backlog": []}, "studies": {"subjects": [{"id": "s", "name": "Inglés", "assignments": [{"id": "w1", "title": "essay", "date": "2026-11-27", "done": false}]}]}}"#)
        let op = OperacionBitacora.editarItemEstudio(asignaturaId: "s", lista: "assignments", id: "w1", titulo: "essay", fecha: "2026-11-27", hora: "17:45", nota: "", peso: "")
        let (r, _) = AplicarOperaciones.sobre(d, [op])
        let t = try XCTUnwrap(try r.valor(de: "dayPlanner")?["days"]?["2026-11-27"]?.lista?.first)
        XCTAssertEqual(t["time"], .string(""))
        XCTAssertEqual(t["fechaLimite"], .string("2026-11-27"))
        XCTAssertEqual(t["horaLimite"], .string("17:45"))
        XCTAssertTrue(AplicarOperaciones.sobre(r, [op]).1.isEmpty)
        // La tarea vieja con la hora de entrega pierde la hora; una hora puesta a mano se queda.
        XCTAssertEqual(AplicarOperaciones.horaTareaDeTrabajo(["time": .string("17:45")], horaTrabajo: "17:45"), "")
        XCTAssertEqual(AplicarOperaciones.horaTareaDeTrabajo(["time": .string("23:59")], horaTrabajo: nil), "")
        XCTAssertEqual(AplicarOperaciones.horaTareaDeTrabajo(["time": .string("16:00"), "horaLimite": .string("17:45")], horaTrabajo: "17:45"), "16:00")
    }
}
