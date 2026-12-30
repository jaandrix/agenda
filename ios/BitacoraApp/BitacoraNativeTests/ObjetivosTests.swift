import XCTest
@testable import BitacoraNative

// Objetivos nativos contra saveEntry (type goal) y la op `objetivo` del conector: hitos por texto, progreso numérico,
// y lo que la app no conoce (método Harada, etiquetas) se queda.
final class ObjetivosTests: XCTestCase {
    func testObjetivoHitosYProgreso() throws {
        let doc = try DocumentoBitacora(datos: Data(#"""
        {"entries": [{"id": "g1", "type": "goal", "title": "Leer", "term": "medium", "status": "En progreso", "goalType": "numeric",
                      "currentValue": 3, "targetValue": 12, "unit": "libros", "milestones": [{"text": "Primer trimestre", "done": false}],
                      "harada": {"pilares": [1]}, "tags": ["2026"]},
                     {"id": "e1", "type": "event", "title": "cine"}]}
        """#.utf8))
        let ops: [OperacionBitacora] = [
            .cambiarObjetivo(objetivoId: "g1", cambio: .hito(texto: "Verano")),
            .cambiarObjetivo(objetivoId: "g1", cambio: .hito(texto: "verano")),
            .cambiarObjetivo(objetivoId: "g1", cambio: .hitoHecho(texto: "primer trimestre", hecho: true)),
            .cambiarObjetivo(objetivoId: "g1", cambio: .progreso(actual: "6")),
            .cambiarObjetivo(objetivoId: "e1", cambio: .hito(texto: "no")),
            .guardarObjetivo(id: "g2", titulo: "Correr", plazo: "long", numerico: false, actual: "", meta: "", unidad: "", estado: "Pendiente", notas: ""),
        ]
        let (r, _) = AplicarOperaciones.sobre(doc, ops)
        let (dos, _) = AplicarOperaciones.sobre(r, ops)
        let lista = LecturaObjetivos.objetivos(dos)
        let g1 = try XCTUnwrap(lista.first { $0.id == "g1" })
        XCTAssertEqual(g1.hitos, [HitoObjetivo(texto: "Primer trimestre", hecho: true), HitoObjetivo(texto: "Verano", hecho: false)])
        XCTAssertEqual(g1.actual, 6)
        XCTAssertEqual(g1.porcentaje, 50)
        let g2 = try XCTUnwrap(lista.first { $0.id == "g2" })
        XCTAssertEqual(g2.plazo, "long")
        XCTAssertFalse(g2.numerico)
        XCTAssertNil(g2.porcentaje)
        let crudo = try XCTUnwrap(dos.valor(de: "entries")?.lista)
        XCTAssertNotNil(crudo.first { $0["id"]?.comoId == "g1" }?["harada"])
        XCTAssertNil(crudo.first { $0["id"]?.comoId == "e1" }?["milestones"])
        XCTAssertEqual(crudo.first { $0["id"]?.comoId == "g2" }?["categoryId"], .string("cat_general"))

        let (editado, _) = AplicarOperaciones.sobre(dos, [.guardarObjetivo(id: "g1", titulo: "Leer más", plazo: "short", numerico: true, actual: "7", meta: "20",
                                                                            unidad: "libros", estado: "Completado", notas: ""),
                                                          .cambiarObjetivo(objetivoId: "g1", cambio: .quitarHito(texto: "Verano"))])
        let g = try XCTUnwrap(LecturaObjetivos.objetivos(editado).first { $0.id == "g1" })
        XCTAssertEqual(g.titulo, "Leer más")
        XCTAssertEqual(g.porcentaje, 35)
        XCTAssertEqual(g.hitos.map(\.texto), ["Primer trimestre"])
        XCTAssertEqual(g.estado, "Completado")
    }

    // 0.24: mandala, paso kaizen y tablero como js/bajo-demanda/metodo.js; lo demás del objetivo se queda.
    func testMandalaKaizenYTablero() throws {
        let doc = try DocumentoBitacora(datos: Data(#"""
        {"entries": [{"id": "g1", "type": "goal", "title": "Correr", "status": "Pendiente", "proposito": {"yo": "salud"}},
                     {"id": "e1", "type": "event", "title": "cine"}],
         "habits": [{"id": "h0", "texto": "otra", "completadas": {}}]}
        """#.utf8))
        let hoy = LocalDay(iso: "2026-11-17")!
        let ops: [OperacionBitacora] = [
            MetodoOp.opPilar(objetivo: "g1", indice: 2, texto: " Constancia ", acciones: ["salir", "", "estirar"]),
            MetodoOp.opPilar(objetivo: "g1", indice: 9, texto: "no", acciones: []),
            MetodoOp.opKaizen(objetivo: "g1", habito: "habit_1", texto: "ponerme las zapatillas"),
            MetodoOp.opEstado(objetivo: "g1", estado: "En progreso"),
            MetodoOp.opEstado(objetivo: "g1", estado: "raro"),
            MetodoOp.opKaizen(objetivo: "e1", habito: "habit_9", texto: "no"),
            .marcarRutina(id: "habit_1", dia: "2026-11-16", hecha: true),
            .marcarRutina(id: "habit_1", dia: "2026-11-17", hecha: true),
        ]
        let (r, _) = AplicarOperaciones.sobre(doc, ops)
        let (dos, _) = AplicarOperaciones.sobre(r, ops)
        let g = try XCTUnwrap(LecturaObjetivos.objetivos(dos).first { $0.id == "g1" })
        XCTAssertEqual(g.estado, "En progreso")
        XCTAssertEqual(g.pilares.count, 8)
        XCTAssertEqual(g.pilares[2].texto, "Constancia")
        XCTAssertEqual(g.pilares[2].acciones.count, 8)
        XCTAssertEqual(g.pilares[2].hechas, 2)
        XCTAssertEqual(g.pilares[0].texto, "")
        XCTAssertEqual(g.kaizen?.texto, "ponerme las zapatillas")
        XCTAssertEqual(g.kaizen?.racha(hoy: hoy), 2)
        XCTAssertEqual(try dos.valor(de: "habits")?.lista?.count, 2)
        let crudo = try XCTUnwrap(dos.valor(de: "entries")?.lista)
        XCTAssertNotNil(crudo.first { $0["id"]?.comoId == "g1" }?["proposito"])
        XCTAssertNil(crudo.first { $0["id"]?.comoId == "e1" }?["kaizenHabitId"])

        let (sin, _) = AplicarOperaciones.sobre(dos, [MetodoOp.opQuitarKaizen(objetivo: "g1")])
        XCTAssertNil(LecturaObjetivos.objetivos(sin).first { $0.id == "g1" }?.kaizen)
        let h = try XCTUnwrap(sin.valor(de: "habits")?.lista?.first { $0["id"]?.comoId == "habit_1" })
        XCTAssertEqual(h["activo"], .bool(false))
        XCTAssertEqual(h["completadas"]?.objeto?.count, 2)
    }

    // 3.13: lo que devuelve objetivos-puente.js se guarda campo a campo; lo demás del objetivo se queda.
    func testCamposDeUnObjetivoAutomatico() throws {
        let doc = try DocumentoBitacora(datos: Data(#"""
        {"entries": [{"id": "g1", "type": "goal", "title": "Leer", "status": "En progreso", "goalType": "numeric", "currentValue": 1, "targetValue": 2,
                      "auto": {"fuente": "libros", "desde": "2026-01-01"}, "mandala": {"pilares": []}},
                     {"id": "e1", "type": "event", "title": "cine"}]}
        """#.utf8))
        let hecho = Data(#"{"poner": {"status": "Completado", "completadoEn": "2026-12-30", "currentValue": 2, "id": "otro"}, "quitar": []}"#.utf8)
        let crear = Data(#"{"poner": {"title": "Correr", "goalType": "numeric", "targetValue": 10, "date": "2026-12-30"}, "quitar": []}"#.utf8)
        let ops = [try XCTUnwrap(MetodoOp.opCampos(objetivo: "g1", cambio: hecho)),
                   try XCTUnwrap(MetodoOp.opCampos(objetivo: "e1", cambio: hecho)),
                   try XCTUnwrap(MetodoOp.opCampos(objetivo: "borrado", cambio: hecho)),
                   try XCTUnwrap(MetodoOp.opCampos(objetivo: "g2", cambio: crear, nuevo: true)),
                   .cambiarObjetivo(objetivoId: "g1", cambio: .progreso(actual: "9"))]
        let (r, _) = AplicarOperaciones.sobre(doc, ops)
        let (dos, _) = AplicarOperaciones.sobre(r, ops)
        let crudo = try XCTUnwrap(dos.valor(de: "entries")?.lista)
        XCTAssertEqual(crudo.count, 3)
        let g1 = try XCTUnwrap(crudo.first { $0["id"]?.comoId == "g1" })
        XCTAssertEqual(g1["status"], .string("Completado"))
        XCTAssertEqual(g1["currentValue"], .number("2"))
        XCTAssertNotNil(g1["mandala"])
        XCTAssertNil(crudo.first { $0["id"]?.comoId == "e1" }?["status"])
        XCTAssertEqual(crudo.first { $0["id"]?.comoId == "g2" }?["date"], .string("2026-12-30"))
        XCTAssertNil(MetodoOp.opCampos(objetivo: "g1", cambio: Data(#"{"poner": {}, "quitar": []}"#.utf8)))

        // Volver a abrir con el tablero: queda anotado para que no se complete solo otra vez con la misma meta.
        let (abierto, _) = AplicarOperaciones.sobre(dos, [MetodoOp.opEstado(objetivo: "g1", estado: "En progreso")])
        let g = try XCTUnwrap(abierto.valor(de: "entries")?.lista?.first { $0["id"]?.comoId == "g1" })
        XCTAssertNil(g["completadoEn"])
        XCTAssertEqual(g["auto"]?["reabierto"], .number("2"))
    }

    // El motor de verdad: carga objetivos.js y su puente dentro de la app y mide.
    func testElMotorMideLosObjetivos() async throws {
        let doc = try DocumentoBitacora(datos: Data(#"""
        {"entries": [{"id": "b1", "type": "book", "title": "Uno", "status": "Completado", "endDate": "2026-02-01"},
                     {"id": "g1", "type": "goal", "title": "Leer", "status": "En progreso", "goalType": "numeric", "currentValue": 0, "targetValue": 4,
                      "auto": {"fuente": "libros", "desde": ""}}]}
        """#.utf8))
        let d = try await MotorFinanzas.compartido.objetivos(doc)
        let datos = try JSONDecoder().decode(DatosObjetivos.self, from: d)
        let m = try XCTUnwrap(datos.objetivos.first)
        XCTAssertEqual(m.pct, 25)
        XCTAssertEqual(m.avance, "1 de 4 libros, faltan 3.")
        XCTAssertFalse(m.llega)
        XCTAssertTrue(datos.fuentes.contains { $0.id == "libros" })
    }
}
