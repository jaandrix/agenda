import XCTest
@testable import BitacoraNative

// 3.5: rutinas con contador y recurrentes «desde que la completo» / «sin amontonar» (js/planificador.js).
final class RutinasRecurrentes35Tests: XCTestCase {
    private func t(_ s: String) -> [String: JSONValue] { try! LectorJSON.valor(Data(s.utf8)).objeto! }

    func testContarRutinaLlegaAlObjetivoYConservaLoDemas() throws {
        let doc = try DocumentoBitacora(datos: Data(#"""
        {"habits": [{"id": "h1", "texto": "agua", "objetivoDia": 8, "unidad": "vasos", "raro": {"x": 1}, "completadas": {"2026-11-17": true}}]}
        """#.utf8))
        let op = RutinasRecurrentesOp.opContar(id: "h1", dia: "2026-11-18", valor: 3)
        let (tres, parche) = AplicarOperaciones.sobre(doc, [op])
        XCTAssertEqual(Set(parche.keys), ["habits"])
        XCTAssertEqual(AplicarOperaciones.sobre(tres, [op]).1.count, 0)
        var h = try tres.valor(de: "habits")?.lista?.first?.objeto ?? [:]
        XCTAssertEqual(h["cuentas"]?["2026-11-18"], .number("3"))
        XCTAssertNil(h["completadas"]?["2026-11-18"])
        XCTAssertEqual(h["raro"], .object(["x": .number("1")]))

        let (ocho, _) = AplicarOperaciones.sobre(tres, [RutinasRecurrentesOp.opContar(id: "h1", dia: "2026-11-18", valor: 8)])
        h = try ocho.valor(de: "habits")?.lista?.first?.objeto ?? [:]
        XCTAssertEqual(h["completadas"]?["2026-11-18"], .bool(true))
        XCTAssertEqual(RutinasRecurrentesOp.cuenta(h, "2026-11-17"), 8)

        let v = LecturaRutinas.vista(ocho, hoy: LocalDay(iso: "2026-11-18")!)
        XCTAssertEqual(v.rutinas.first?.objetivo, 8)
        XCTAssertEqual(v.rutinas.first?.cuenta, 8)
        XCTAssertEqual(v.rutinas.first?.hecha, true)
        XCTAssertEqual(v.rutinas.first?.racha, 2)
        XCTAssertEqual(v.rutinas.first?.textoCuenta, "8 de 8 vasos.")

        let (cero, _) = AplicarOperaciones.sobre(ocho, [RutinasRecurrentesOp.opContar(id: "h1", dia: "2026-11-18", valor: 0)])
        h = try cero.valor(de: "habits")?.lista?.first?.objeto ?? [:]
        XCTAssertNil(h["cuentas"]?["2026-11-18"])
        XCTAssertNil(h["completadas"]?["2026-11-18"])
    }

    func testGuardarRutinaCreaYCambiaSinPisar() throws {
        let doc = try DocumentoBitacora(datos: Data(#"{"habits": [{"id": "h1", "texto": "leer", "pasos": ["a"], "frecuencia": {"tipo": "dias", "dias": [1]}, "objetivoDia": 20}]}"#.utf8))
        let (d, _) = AplicarOperaciones.sobre(doc, [
            RutinasRecurrentesOp.opGuardarRutina(id: "h1", texto: "leer", momento: "noche", objetivo: 0, unidad: ""),
            RutinasRecurrentesOp.opGuardarRutina(id: "h2", texto: "agua", momento: "manana", objetivo: 8, unidad: " vasos "),
        ])
        let l = try d.valor(de: "habits")?.lista ?? []
        XCTAssertEqual(l.count, 2)
        XCTAssertNil(l[0]["objetivoDia"])
        XCTAssertEqual(l[0]["pasos"]?.lista?.count, 1)
        XCTAssertEqual(l[0]["frecuencia"]?["tipo"], .string("dias"))
        XCTAssertEqual(l[1]["objetivoDia"], .number("8"))
        XCTAssertEqual(l[1]["unidad"], .string("vasos"))
        XCTAssertEqual(l[1]["activo"], .bool(true))
    }

    func testRecurrenteDesdeQueLaCompleto() {
        let r = #"{"activo":true,"frecuencia":"intervalo","intervaloDias":3,"intervaloInicio":"2026-11-01","desdeCompletada":true,"completadas":{"2026-11-10":true}}"#
        XCTAssertFalse(LecturaPlanificador.tocaHoy(t(r), LocalDay(iso: "2026-11-12")!))
        XCTAssertTrue(LecturaPlanificador.tocaHoy(t(r), LocalDay(iso: "2026-11-13")!))
        // Sin hacer, sigue (una sola) los días siguientes.
        XCTAssertTrue(LecturaPlanificador.tocaHoy(t(r), LocalDay(iso: "2026-11-16")!))
        XCTAssertEqual(LecturaPlanificador.atrasadaDesde(t(r), LocalDay(iso: "2026-11-16")!), "2026-11-13")
        // Hecha el día que se marca, aunque no fuera el que tocaba.
        let hecha = #"{"activo":true,"frecuencia":"intervalo","intervaloDias":3,"desdeCompletada":true,"completadas":{"2026-11-10":true,"2026-11-15":true}}"#
        XCTAssertTrue(LecturaPlanificador.tocaHoy(t(hecha), LocalDay(iso: "2026-11-15")!))
        XCTAssertFalse(LecturaPlanificador.tocaHoy(t(hecha), LocalDay(iso: "2026-11-17")!))
        XCTAssertTrue(LecturaPlanificador.tocaHoy(t(hecha), LocalDay(iso: "2026-11-18")!))
    }

    func testRecurrenteSinAmontonar() {
        // Los lunes; 2026-11-16 es lunes.
        let base = #""activo":true,"frecuencia":"semanal","diasSemana":[1],"creada":"2026-11-01""#
        let r = "{\(base),\"sinAmontonar\":true,\"completadas\":{\"2026-11-09\":true}}"
        XCTAssertTrue(LecturaPlanificador.tocaHoy(t(r), LocalDay(iso: "2026-11-18")!))
        XCTAssertEqual(LecturaPlanificador.atrasadaDesde(t(r), LocalDay(iso: "2026-11-18")!), "2026-11-16")
        // Sin la opción, lo no hecho desaparece como siempre.
        XCTAssertFalse(LecturaPlanificador.tocaHoy(t("{\(base),\"completadas\":{}}"), LocalDay(iso: "2026-11-18")!))
        // Marcada hoy (miércoles): ya no queda nada atrasado mañana.
        let hecha = "{\(base),\"sinAmontonar\":true,\"completadas\":{\"2026-11-18\":true}}"
        XCTAssertTrue(LecturaPlanificador.tocaHoy(t(hecha), LocalDay(iso: "2026-11-18")!))
        XCTAssertFalse(LecturaPlanificador.tocaHoy(t(hecha), LocalDay(iso: "2026-11-19")!))
        // Una nueva no trae un lunes de antes de existir.
        let nueva = #"{"activo":true,"frecuencia":"semanal","diasSemana":[1],"creada":"2026-11-17","sinAmontonar":true,"completadas":{}}"#
        XCTAssertFalse(LecturaPlanificador.tocaHoy(t(nueva), LocalDay(iso: "2026-11-18")!))
    }

    func testGuardarRecurrente() throws {
        let doc = try DocumentoBitacora(datos: Data(#"{"recurringTasks": [{"id": "r1", "texto": "regar", "activo": false, "frecuencia": "diaria", "sinAmontonar": true, "completadas": {"2026-11-01": true}}]}"#.utf8))
        var a = AjustesRecurrente()
        a.frecuencia = "intervalo"
        a.intervaloDias = 3
        a.desdeCompletada = true
        let (d, _) = AplicarOperaciones.sobre(doc, [
            RutinasRecurrentesOp.opGuardarRecurrente(id: "r1", texto: "regar las plantas", ajustes: a, hoy: "2026-11-18"),
            RutinasRecurrentesOp.opGuardarRecurrente(id: "r2", texto: "basura", ajustes: AjustesRecurrente(), hoy: "2026-11-18"),
        ])
        let l = try d.valor(de: "recurringTasks")?.lista ?? []
        XCTAssertEqual(l.count, 2)
        XCTAssertEqual(l[0]["activo"], .bool(false))
        XCTAssertEqual(l[0]["desdeCompletada"], .bool(true))
        XCTAssertNil(l[0]["sinAmontonar"])
        XCTAssertEqual(l[0]["intervaloInicio"], .string("2026-11-18"))
        XCTAssertEqual(l[0]["completadas"]?["2026-11-01"], .bool(true))
        XCTAssertEqual(l[1]["creada"], .string("2026-11-18"))
        XCTAssertEqual(l[1]["frecuencia"], .string("diaria"))
        XCTAssertEqual(AjustesRecurrente.de(l[0].objeto ?? [:]).intervaloDias, 3)
    }
}
