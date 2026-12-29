import XCTest
@testable import BitacoraNative

// Las reglas de fechas de js/planificador.js, js/calendario.js y syncExamCalendarEvent. Datos inventados.
final class ReglasFechasTests: XCTestCase {
    private func dia(_ s: String) -> LocalDay { LocalDay(iso: s)! }
    private func doc(_ s: String) throws -> DocumentoBitacora { try DocumentoBitacora(datos: Data(s.utf8)) }
    private func madrid(_ iso: String, _ hora: Int, _ minuto: Int) -> Date {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = CalendarioBitacora.madrid.zona
        let d = dia(iso)
        return cal.date(from: DateComponents(year: d.year, month: d.month, day: d.day, hour: hora, minute: minuto))!
    }

    func testLaMensualDelTreintaYUnoSaleElUltimoDiaDeLosMesesCortos() {
        let t: [String: JSONValue] = ["activo": .bool(true), "frecuencia": .string("mensual"), "diaMes": .number("31")]
        for d in ["2026-02-28", "2028-02-29", "2026-04-30", "2026-12-31"] { XCTAssertTrue(LecturaPlanificador.tocaHoy(t, dia(d)), d) }
        for d in ["2028-02-28", "2026-04-29", "2026-12-30", "2026-05-01"] { XCTAssertFalse(LecturaPlanificador.tocaHoy(t, dia(d)), d) }
        let del12: [String: JSONValue] = ["activo": .bool(true), "frecuencia": .string("mensual"), "diaMes": .number("12")]
        XCTAssertFalse(LecturaPlanificador.tocaHoy(del12, dia("2026-02-28")))
    }

    // El 2026-12-28 es lunes. Hasta las 4:00 del martes siguen saliendo las del lunes.
    func testDeMadrugadaSiguenLasRecurrentesDeAyer() throws {
        let d = try doc(#"{"recurringTasks": [{"id": "lunes", "texto": "a", "activo": true, "frecuencia": "semanal", "diasSemana": [1], "completadas": {"2026-12-28": true}}, {"id": "martes", "texto": "b", "activo": true, "frecuencia": "semanal", "diasSemana": [2], "completadas": {}}]}"#)
        let madrugada = LecturaPlanificador.vista(d, ahora: madrid("2026-12-29", 1, 10))
        XCTAssertEqual(madrugada.dia, dia("2026-12-28"))
        XCTAssertEqual(madrugada.recurrentes.map(\.id), ["lunes"])
        XCTAssertEqual(madrugada.recurrentes.map(\.hecha), [true])
        XCTAssertEqual(madrugada.hoyCivil, dia("2026-12-29"))
        let manana = LecturaPlanificador.vista(d, ahora: madrid("2026-12-29", 4, 0))
        XCTAssertEqual(manana.recurrentes.map(\.id), ["martes"])
    }

    // rutinaHoy (js/planificador.js): hasta las 4:00 se marca y se cuenta el día anterior, también las noches en que cambia
    // la hora (el 28-3-2027 las 2:00 pasan a las 3:00; el 25-10-2026 las 3:00 vuelven a las 2:00).
    func testLasRutinasCuentanHastaLasCuatro() throws {
        let c = CalendarioBitacora.madrid
        for (iso, hora, minuto, espera) in [("2026-12-29", 1, 30, "2026-12-28"), ("2026-12-29", 3, 59, "2026-12-28"), ("2026-12-29", 4, 0, "2026-12-29"),
                                            ("2027-01-01", 0, 0, "2026-12-31"), ("2028-03-01", 2, 0, "2028-02-29"),
                                            ("2027-03-28", 3, 30, "2027-03-27"), ("2027-03-28", 4, 0, "2027-03-28"),
                                            ("2026-10-25", 2, 30, "2026-10-24"), ("2026-10-25", 4, 0, "2026-10-25")] {
            XCTAssertEqual(c.diaRutinas(madrid(iso, hora, minuto)).iso, espera, "\(iso) \(hora):\(minuto)")
        }
        let d = try doc(#"{"habits": [{"id": "h1", "texto": "leer", "activo": true, "completadas": {"2026-12-27": true}}]}"#)
        let noche = madrid("2026-12-29", 1, 30)
        XCTAssertEqual(MenuMas.desde(d, ahora: noche).cuentas["habits"], 1)
        let (r, _) = AplicarOperaciones.sobre(d, [.marcarRutina(id: "h1", dia: c.diaRutinas(noche).iso, hecha: true)])
        XCTAssertEqual(MenuMas.desde(r, ahora: noche).cuentas["habits"], 0)
        XCTAssertEqual(MenuMas.desde(r, ahora: madrid("2026-12-29", 4, 0)).cuentas["habits"], 1)
        // Sin hueco: la del 28 se marcó a la 1:30 del 29 y la racha sigue.
        XCTAssertEqual(LecturaRutinas.vista(r, hoy: c.diaRutinas(noche)).rutinas.first?.racha, 2)
    }

    func testUnViajeSaleTodosSusDias() throws {
        let d = try doc(#"{"entries": [{"id": "v1", "type": "travel", "title": "escapada", "destination": "Lisboa", "date": "2026-12-30", "startDate": "2026-12-30", "endDate": "2027-01-02", "time": "10:00"}, {"id": "v2", "type": "travel", "title": "un día", "startDate": "2026-12-05", "endDate": "2026-12-05"}, {"id": "v3", "type": "travel", "title": "mal", "startDate": "2026-12-10", "endDate": "2026-12-08"}]}"#)
        let dic = LecturaCalendario.mes(d, YearMonth(year: 2026, month: 12)!).porDia
        let ene = LecturaCalendario.mes(d, YearMonth(year: 2027, month: 1)!).porDia
        XCTAssertEqual(dic.keys.sorted(), [dia("2026-12-05"), dia("2026-12-10"), dia("2026-12-30"), dia("2026-12-31")])
        XCTAssertEqual(ene.keys.sorted(), [dia("2027-01-01"), dia("2027-01-02")])
        XCTAssertEqual(ene[dia("2027-01-02")]?.map(\.titulo), ["viaje: Lisboa"])
        // El aviso de una hora antes, solo el día que empieza.
        XCTAssertEqual(dic[dia("2026-12-30")]?.map(\.sinAviso), [false])
        XCTAssertEqual(dic[dia("2026-12-31")]?.map(\.sinAviso), [true])
    }

    func testElCumpleDelVeintinueveDeFebreroSaleElVeintiocho() throws {
        let d = try doc(#"{"entries": [{"id": "c1", "type": "birthday", "title": "ana", "birthDate": "2000-02-29"}]}"#)
        XCTAssertEqual(LecturaCalendario.mes(d, YearMonth(year: 2027, month: 2)!).porDia.keys.sorted(), [dia("2027-02-28")])
        XCTAssertEqual(LecturaCalendario.mes(d, YearMonth(year: 2028, month: 2)!).porDia.keys.sorted(), [dia("2028-02-29")])
    }

    func testLosExamenesVanComoEstudios() throws {
        let d = try doc(#"{"studies": {"subjects": [{"id": "s", "name": "Mates", "exams": [{"id": "x1", "title": "viejo", "date": "2027-01-10"}, {"id": "x2", "title": "sin evento"}], "assignments": []}]}, "entries": [{"id": "evt_x1", "type": "event", "eventType": "otro", "linkedItemId": "x1", "date": "2027-01-10"}]}"#)
        let (r, _) = AplicarOperaciones.sobre(d, [
            .crearEntrega(asignaturaId: "s", lista: "exams", id: "x3", titulo: "nuevo", fecha: "2027-01-12", hora: nil),
            .editarItemEstudio(asignaturaId: "s", lista: "exams", id: "x1", titulo: "viejo", fecha: "2027-01-11", hora: nil, nota: "", peso: ""),
            .editarItemEstudio(asignaturaId: "s", lista: "exams", id: "x2", titulo: "sin evento", fecha: "2027-01-13", hora: nil, nota: "", peso: "")])
        let entradas = try r.valor(de: "entries")?.lista ?? []
        XCTAssertEqual(Set(entradas.compactMap { $0["linkedItemId"]?.texto }), ["x1", "x2", "x3"])
        XCTAssertEqual(entradas.map { $0["eventType"]?.texto }, ["estudios", "estudios", "estudios"])
    }
}
