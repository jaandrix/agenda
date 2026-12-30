import XCTest
@testable import BitacoraNative

// 3.11: cartas con llave, tu gente, lo que cuesta un plan y el mando de presentar.
final class Pendientes311Tests: XCTestCase {
    private func doc(_ json: String) throws -> DocumentoBitacora { try DocumentoBitacora(datos: Data(json.utf8)) }
    private func nota(_ d: DocumentoBitacora, _ id: String) throws -> JSONValue {
        try XCTUnwrap(d.valor(de: "notes")?.lista?.first { $0["id"]?.comoId == id })
    }

    func testCartaSeCierraYSeAbreSinPerderElTexto() throws {
        let d = try doc(#"{"notes":[{"id":"a","date":"","suelta":true,"content":"hola\n<b>","otra":7},{"id":"b","date":"2026-12-01","content":"del día"}]}"#)
        let cerrar = CartaOp.opCerrar(id: "a", hasta: "2027-01-01", cuando: "2026-12-30T10:00:00.000Z")
        let (c, _) = AplicarOperaciones.sobre(d, [cerrar, cerrar, CartaOp.opCerrar(id: "b", hasta: "2027-01-01")])
        XCTAssertEqual(try nota(c, "a")["content"]?.texto, "")
        XCTAssertEqual(try nota(c, "a")["carta"]?["texto"]?.texto, "hola\n<b>")
        XCTAssertEqual(try nota(c, "a")["otra"], .number("7"))
        XCTAssertNil(try nota(c, "b")["carta"], "una nota del día no se cierra")
        let abrir = CartaOp.opAbrir(id: "a", cuando: "2027-01-01T10:00:00.000Z")
        // Un reintento de «cerrar» que llega tarde no la vuelve a cerrar.
        let (r, _) = AplicarOperaciones.sobre(c, [abrir, abrir, cerrar])
        XCTAssertEqual(try nota(r, "a")["content"]?.texto, "hola\n<b>")
        XCTAssertNil(try nota(r, "a")["carta"]?["texto"])
    }

    func testCambiosDeUnaPersonaCampoACampo() throws {
        let d = try doc(#"{"perfilPersonal":{"cumple":"2000-01-01","personas":[{"id":"per_a","nombre":"Ana","notas":"n","x":1},{"id":"per_b","nombre":"Berta"}]}}"#)
        let r = try LectorJSON.valor(Data(#"{"cambios":[{"id":"per_a","poner":{"gustos":"té"},"quitar":["notas"]},{"id":"per_c","poner":{"nombre":"Carla"},"quitar":[]},{"id":"per_z","poner":{"gustos":"nada"},"quitar":[]}],"borrar":["per_b"]}"#.utf8))
        let op = try XCTUnwrap(PersonaOp.op(r))
        let (n, _) = AplicarOperaciones.sobre(d, [op, op])
        let p = try XCTUnwrap(n.valor(de: "perfilPersonal"))
        XCTAssertEqual(p["cumple"]?.texto, "2000-01-01")
        XCTAssertEqual(p["personas"]?.lista?.compactMap { $0["nombre"]?.texto }, ["Ana", "Carla"])
        XCTAssertEqual(p["personas"]?.lista?.first?["gustos"]?.texto, "té")
        XCTAssertNil(p["personas"]?.lista?.first?["notas"])
        XCTAssertNotNil(p["personas"]?.lista?.first?["x"])
        XCTAssertNil(PersonaOp.op(try LectorJSON.valor(Data(#"{"cambios":[],"borrar":[]}"#.utf8))))
    }

    func testMotorDeTuGente() async throws {
        let d = try doc(#"{"entries":[{"id":"c1","type":"birthday","title":"Marta Gil","birthDate":"1998-03-04"},{"id":"v1","type":"travel","title":"Lisboa","startDate":"2026-05-01","endDate":"2026-05-04","companions":"Marta Gil, Hugo"}],"notes":[]}"#)
        let motor = MotorGente()
        try await motor.cargar(d)
        let g = SocialGrupo(id: "g1", nombre: "Piso", descripcion: nil, creadorId: "u1",
                            miembros: [SocialMiembro(id: "m1", userId: "u1", nombre: "Yo"), SocialMiembro(id: "m2", userId: nil, nombre: "Hugo")], gastos: [])
        try await motor.grupos([g], yo: "u1")
        let l = try await motor.lista()
        XCTAssertEqual(l.personas.map(\.nombre), ["Hugo", "Marta Gil"])
        let leida = try await motor.ficha(l.personas[1].clave)
        let f = try XCTUnwrap(leida)
        XCTAssertEqual(f.pasados.map(\.id), ["v1"])
        XCTAssertTrue(f.cumple.hasPrefix("4 de marzo"), f.cumple)
        let nadie = try await motor.ficha("no-esta")
        XCTAssertNil(nadie)
        let r = try await motor.cambiar(["que": .string("regaloNuevo"), "clave": .string(f.clave), "texto": .string("un libro")])
        XCTAssertEqual(r["cambios"]?.lista?.first?["poner"]?["nombre"]?.texto, "Marta Gil")
        let mal = try await motor.cambiar(["que": .string("guardar"), "nombre": .string("x")])
        XCTAssertNotNil(mal["error"]?.texto)
    }

    func testLoQueCuestaUnPlan() throws {
        let d = try doc(#"{"entries":[{"id":"e","type":"event","coste":{"previsto":30,"gastos":["t1"]}},{"id":"f","type":"event"}],"financePro":{"transactions":[{"id":"t1","type":"expense","amount":12.5},{"id":"t2","type":"expense","amount":9}]}}"#)
        XCTAssertEqual(CostePlan.texto(d, id: "e", tapar: false), "\(Dinero.formato(Decimal(string: "12.5")!)) de \(Dinero.formato(30)) previstos.")
        XCTAssertNil(CostePlan.texto(d, id: "f", tapar: false))
        XCTAssertFalse(try XCTUnwrap(CostePlan.texto(d, id: "e", tapar: true)).contains("12"))
    }

    func testCodigoDeLaPantalla() {
        XCTAssertEqual(CodigoPantalla.limpiar("abcd efgh-jkmn"), "ABCDEFGHJKMN")
        XCTAssertEqual(CodigoPantalla.limpiar("https://appbitacora.es/app/#presentar=ABCDEFGHJKMN"), "ABCDEFGHJKMN")
        XCTAssertNil(CodigoPantalla.limpiar("ABCDEFGHJKM0"))
        XCTAssertNil(CodigoPantalla.delQR("ABCDEFGHJKMN"))
        XCTAssertEqual(CodigoPantalla.delQR("https://appbitacora.es/app/#presentar=ABCDEFGHJKMN"), "ABCDEFGHJKMN")
        XCTAssertEqual(CodigoPantalla.delQR("https://appbitacora.es/p/m/#presentar=ABCDEFGHJKMN"), "ABCDEFGHJKMN")
        XCTAssertEqual(EnlaceProfundo.interpretar(URL(string: "bitacora://presentar?codigo=ABCDEFGHJKMN")!), .presentar(codigo: "ABCDEFGHJKMN"))
        XCTAssertNil(EnlaceProfundo.interpretar(URL(string: "bitacora://presentar?codigo=ABC")!))
    }

    func testPasosDeUnaPresentacion() {
        let m = { (p: Paso, a: Int) in p.mover(a, total: 3, pasos: [2, 0, 1], diapositivas: true) }
        XCTAssertEqual(m(Paso(n: 0, paso: 0), 1), Paso(n: 0, paso: 1))
        XCTAssertEqual(m(Paso(n: 0, paso: 2), 1), Paso(n: 1, paso: 0))
        XCTAssertEqual(m(Paso(n: 1, paso: 0), -1), Paso(n: 0, paso: 2))
        XCTAssertEqual(m(Paso(n: 2, paso: 1), 1), Paso(n: 2, paso: 1))
        XCTAssertEqual(m(Paso(), -1), Paso())
        XCTAssertEqual(Presentacion(nombre: "1767000000000_mi_tema.html").titulo, "mi tema")
    }

    @MainActor
    func testLaPaginaDelMandoLlevaSusArchivos() throws {
        let p = try XCTUnwrap(Mando.pagina())
        XCTAssertTrue(p.contains("presCanal") && p.contains("window.mando"))
        XCTAssertEqual(p.components(separatedBy: "</script>").count, 3, "un cierre dentro de los archivos partiría la página")
    }
}
