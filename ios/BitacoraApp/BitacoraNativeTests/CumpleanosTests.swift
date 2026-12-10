import XCTest
@testable import BitacoraNative

// 3.7: cumpleaños creados y editados en el iPhone (avisos.), con y sin año.
final class CumpleanosTests: XCTestCase {
    func testCumpleCreaYEditaConYSinAnio() throws {
        let d = try DocumentoBitacora(datos: Data(#"{"entries":[{"id":"b1","type":"birthday","title":"Ana","firstName":"Ana","birthDate":"1990-05-03","date":"1990-05-03","tags":["familia"],"regaloAviso":2026}]}"#.utf8))
        let ops = [FichaCumpleOp.op(id: "b1", nombre: "Ana", fecha: "2026-05-03", sinAnio: true, notas: "le gustan los libros"),
                   FichaCumpleOp.op(id: "b2", nombre: "Luis", fecha: "1988-12-10", sinAnio: false, notas: "")]
        let (r, _) = AplicarOperaciones.sobre(d, ops)
        XCTAssertTrue(AplicarOperaciones.sobre(r, ops).1.isEmpty)
        let lista = ((try r.valor(de: "entries")) ?? nil)?.lista ?? []
        let ana = lista.first { $0["id"]?.texto == "b1" }
        XCTAssertEqual(ana?["birthDate"], .string("2000-05-03"))
        XCTAssertEqual(ana?["sinAnio"], .bool(true))
        XCTAssertEqual(ana?["regaloAviso"], .number("2026"))
        XCTAssertEqual(ana?["tags"]?.lista?.count, 1)
        let luis = lista.first { $0["id"]?.texto == "b2" }
        XCTAssertEqual(luis?["type"], .string("birthday"))
        XCTAssertNil(luis?["sinAnio"])

        let cumples = LecturaCumples.leer(r)
        XCTAssertNil(cumples.first { $0.id == "b1" }?.anio)
        XCTAssertEqual(cumples.first { $0.id == "b2" }?.anio, 1988)

        let (r2, _) = AplicarOperaciones.sobre(r, [FichaCumpleOp.op(id: "b1", nombre: "Ana", fecha: "1991-05-03", sinAnio: false, notas: "")])
        let ana2 = (((try r2.valor(de: "entries")) ?? nil)?.lista ?? []).first { $0["id"]?.texto == "b1" }
        XCTAssertEqual(ana2?["birthDate"], .string("1991-05-03"))
        XCTAssertNil(ana2?["sinAnio"])
    }

    func testProximoCumple() {
        let hoy = LocalDay(year: 2026, month: 12, day: 10)!
        let k = Cumple(id: "x", nombre: "x", mes: 5, dia: 3, anio: nil, notas: "")
        XCTAssertEqual(LecturaCumples.proximo(k, hoy: hoy), LocalDay(year: 2027, month: 5, day: 3))
        let hoyMismo = Cumple(id: "y", nombre: "y", mes: 12, dia: 10, anio: 2000, notas: "")
        XCTAssertEqual(LecturaCumples.proximo(hoyMismo, hoy: hoy), hoy)
    }
}
