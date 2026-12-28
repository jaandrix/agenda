import XCTest
@testable import BitacoraNative

// Un cambio hecho en el iPhone no se pierde sin que el usuario lo decida: ni al caducar la sesión, ni al salir, ni porque
// otro cambio de la cola no se entienda o la nube lo rechace. Datos inventados.

private func tarea(_ id: String, _ titulo: String) -> OperacionBitacora {
    .crearTarea(id: id, dia: "2026-12-28", titulo: titulo, hora: nil)
}

private func titulos(_ datos: Data) throws -> [String] {
    try DocumentoBitacora(datos: datos).valor(de: "dayPlanner")?["days"]?["2026-12-28"]?.lista?.compactMap { $0["title"]?.texto } ?? []
}

private func carpetaTemporal() -> URL { FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString) }

// MARK: sesión caducada

final class SesionCaducadaTests: XCTestCase {
    func testLaColaSobreviveYSaleAlVolverConLaMismaCuenta() async throws {
        let almacen = almacenTemporal()
        let auth = AuthFalsa(sesion("A"))
        let remoto = RemotoFalso(docInicial)
        let sync = SyncEngine(auth: auth, remoto: remoto, almacen: almacen)
        await sync.ponerEsperaBase(100)
        await sync.iniciar(uid: "A")
        await sync.sincronizar()
        await remoto.fallar(.sinConexion)
        try await sync.encolar(tarea("t1", "sin red"))
        await sync.sincronizar()
        await sync.detenerConservandoCola(de: "A")
        let base = await almacen.leerBase(uid: "A")
        let esperan = await almacen.cambiosConservados()
        XCTAssertNil(base, "la copia de los datos no se queda sin sesión")
        XCTAssertEqual(esperan, 1)

        // Entra otra cuenta: ni lo ve ni lo sube.
        await remoto.fallar(nil)
        await auth.poner(sesion("B"))
        await sync.iniciar(uid: "B")
        await sync.sincronizar()
        let visibleB = await sync.documentoVisible()
        let parchesB = await remoto.parches
        XCTAssertNil(try visibleB?.valor(de: "dayPlanner")?["days"]?["2026-12-28"])
        XCTAssertTrue(parchesB.isEmpty)

        // Vuelve la suya.
        await auth.poner(sesion("A"))
        await sync.iniciar(uid: "A")
        await sync.subirPendientes()
        let nube = await remoto.datos
        XCTAssertEqual(try titulos(nube), ["sin red"])
        let quedan = await sync.cambiosSinSubir()
        let conservados = await almacen.cambiosConservados()
        XCTAssertEqual(quedan, 0)
        XCTAssertEqual(conservados, 0)
    }

    func testSinNadaPendienteNoQuedaNada() async throws {
        let almacen = almacenTemporal()
        try await almacen.guardarBase(Data("{}".utf8), uid: "A")
        try await almacen.actualizarEstado(uid: "A") { $0.actualizadoNube = "t" }
        let n = await almacen.conservarCola("A")
        let estado = try await almacen.estado(uid: "A")
        XCTAssertEqual(n, 0)
        XCTAssertNil(estado.actualizadoNube)
    }

    func testLoConservadoCaducaALosTreintaDias() async throws {
        let almacen = almacenTemporal()
        let dia = Date(timeIntervalSince1970: 1_800_000_000)
        try await almacen.actualizarEstado(uid: "A") { $0.pendientes = [OperacionPendiente(tarea("t1", "x"))] }
        _ = await almacen.conservarCola("A", ahora: dia)
        let antes = await almacen.cambiosConservados(ahora: dia.addingTimeInterval(29 * 86400))
        let despues = await almacen.cambiosConservados(ahora: dia.addingTimeInterval(31 * 86400))
        let estado = try await almacen.estado(uid: "A")
        XCTAssertEqual(antes, 1)
        XCTAssertEqual(despues, 0)
        XCTAssertTrue(estado.pendientes.isEmpty)
    }

    func testSiOtraPeticionDescubrioLaRevocacionElCicloTambienAvisa() async {
        let auth = AuthFalsa(sesion("A"))
        let sync = SyncEngine(auth: auth, remoto: RemotoFalso(docInicial), almacen: almacenTemporal())
        await sync.iniciar(uid: "A")
        await auth.poner(nil)
        await sync.sincronizar()
        let informe = await sync.informeActual()
        XCTAssertTrue(informe.sesionRevocada)
    }
}

// MARK: bandeja del conector

final class BandejaConfirmadaTests: XCTestCase {
    func testLaPropuestaSoloSePuedeBorrarCuandoLaNubeLaTiene() async throws {
        let remoto = RemotoFalso(docInicial)
        let sync = SyncEngine(auth: AuthFalsa(sesion("A")), remoto: remoto, almacen: almacenTemporal())
        await sync.ponerEsperaBase(100)
        await sync.iniciar(uid: "A")
        await sync.sincronizar()
        await remoto.fallar(.servidor(503))
        let op = OperacionesExtra.op(OperacionesExtra.descartarConector, ["ref": .string("ia_7"), "tipo": .string("tarea"), "resumen": .string("x"), "cuando": .string("t")])
        try await sync.encolar(op)
        await sync.sincronizar()
        var enCola = await sync.bandejaSinConfirmar()
        var porBorrar = await sync.bandejaPorBorrar()
        XCTAssertEqual(enCola, ["ia_7"])
        XCTAssertEqual(porBorrar, [])

        await remoto.fallar(nil)
        await sync.subirPendientes()
        enCola = await sync.bandejaSinConfirmar()
        porBorrar = await sync.bandejaPorBorrar()
        XCTAssertEqual(enCola, [])
        XCTAssertEqual(porBorrar, ["ia_7"])
        await sync.bandejaBorrada(["ia_7"])
        porBorrar = await sync.bandejaPorBorrar()
        XCTAssertEqual(porBorrar, [])

        // Si volviera a llegar la misma fila, no deja otra línea.
        try await sync.encolar(op)
        await sync.subirPendientes()
        let nube = await remoto.datos
        XCTAssertEqual(try DocumentoBitacora(datos: nube).valor(de: "registroConector")?.lista?.count, 1)
    }
}

// MARK: cuarentena

final class CambiosApartadosTests: XCTestCase {
    func testLoIlegibleSeApartaYLoDemasSigueEnLaCola() async throws {
        let raiz = carpetaTemporal()
        let uno = AlmacenLocal(raiz: raiz)
        try await uno.actualizarEstado(uid: "A") { $0.pendientes = [OperacionPendiente(tarea("t1", "una")), OperacionPendiente(tarea("t2", "dos"))] }
        let archivo = raiz.appendingPathComponent("A/estado.json")
        var texto = try String(contentsOf: archivo, encoding: .utf8)
        texto = texto.replacingOccurrences(of: #""pendientes":["#, with: #""pendientes":[{"id":"futura","operacion":{"loQueVendra":{"titulo":"de otra versión"}}},"#)
        try texto.write(to: archivo, atomically: true, encoding: .utf8)

        let otro = AlmacenLocal(raiz: raiz)
        let estado = try await otro.estado(uid: "A")
        let fuera = try await otro.apartadas(uid: "A")
        XCTAssertEqual(estado.pendientes.map(\.operacion), [tarea("t1", "una"), tarea("t2", "dos")])
        XCTAssertEqual(fuera.map(\.id), ["futura"])
        XCTAssertEqual(fuera.first?.motivo, .ilegible)
        XCTAssertEqual(fuera.first?.descripcion, "lo que vendra, de otra versión")
        // Volver a intentar no lo pierde si se sigue sin entender, y tras reabrir continúa ahí.
        try await otro.reintentarApartadas(uid: "A")
        let tercero = try await AlmacenLocal(raiz: raiz).apartadas(uid: "A")
        XCTAssertEqual(tercero.map(\.id), ["futura"])
    }

    func testUnaColaRotaEnteraSeConserva() async throws {
        let raiz = carpetaTemporal()
        let a = AlmacenLocal(raiz: raiz)
        try await a.actualizarEstado(uid: "A") { $0.actualizadoNube = "t" }
        let carpeta = raiz.appendingPathComponent("A")
        try Data("{\"pendientes\": [".utf8).write(to: carpeta.appendingPathComponent("estado.json"))
        let b = AlmacenLocal(raiz: raiz)
        _ = try await b.estado(uid: "A")
        let fuera = try await b.apartadas(uid: "A")
        XCTAssertEqual(fuera.map(\.motivo), [.archivo])
        let guardado = carpeta.appendingPathComponent(try XCTUnwrap(fuera.first).crudo)
        XCTAssertEqual(try Data(contentsOf: guardado), Data("{\"pendientes\": [".utf8))
        try await b.descartarApartada(fuera[0].id, uid: "A")
        XCTAssertFalse(FileManager.default.fileExists(atPath: guardado.path))
    }

    func testLoRechazadoSeApartaConLoQueDependiaDeElYSubeElResto() async throws {
        let remoto = RemotoFalso(docInicial)
        let almacen = almacenTemporal()
        let sync = SyncEngine(auth: AuthFalsa(sesion("A")), remoto: remoto, almacen: almacen)
        await sync.ponerEsperaBase(100)
        await sync.iniciar(uid: "A")
        await sync.sincronizar()
        await remoto.rechazarLoQueLleve("prohibida")
        try await sync.encolar([tarea("t1", "una"), tarea("t2", "prohibida"), tarea("t3", "tres"),
                                .parcharTarea(id: "t2", campos: ["notes": "de la segunda"]), tarea("t4", "cuatro")])
        await esperarA { (try? await almacen.estado(uid: "A").pendientes.isEmpty) == true }
        await sync.sincronizar()
        let nube = await remoto.datos
        XCTAssertEqual(try titulos(nube), ["una", "tres", "cuatro"])
        let fuera = await sync.apartadas()
        XCTAssertEqual(fuera.map(\.motivo), [.rechazado, .dependiente])
        let informe = await sync.informeActual()
        XCTAssertEqual(informe.apartadas, 2)

        // El servidor ya lo admite: al volver a intentarlo suben los dos, en su orden.
        await remoto.rechazarLoQueLleve(nil)
        try await sync.reintentarApartadas()
        await sync.subirPendientes()
        let despues = await remoto.datos
        XCTAssertTrue(try titulos(despues).contains("prohibida"))
        let quedan = await sync.cambiosSinSubir()
        XCTAssertEqual(quedan, 0)
    }

    func testUnFalloTemporalNoAparta() async throws {
        for fallo in [ErrorRed.sinConexion, .servidor(500), .servidor(503), .servidor(429), .servidor(400), .noAutorizado] {
            let remoto = RemotoFalso(docInicial)
            let sync = SyncEngine(auth: AuthFalsa(sesion("A")), remoto: remoto, almacen: almacenTemporal())
            await sync.ponerEsperaBase(100)
            await sync.iniciar(uid: "A")
            await sync.sincronizar()
            await remoto.fallar(fallo)
            try await sync.encolar(tarea("t1", "x"))
            await sync.sincronizar()
            let fuera = await sync.apartadas()
            let quedan = await sync.cambiosSinSubir()
            XCTAssertTrue(fuera.isEmpty, "\(fallo)")
            XCTAssertEqual(quedan, 1, "\(fallo)")
        }
    }

    func testQueRechazosSonDeLosDatos() {
        func cuerpo(_ c: String) -> Data { Data(#"{"code":"\#(c)","message":"x"}"#.utf8) }
        XCTAssertTrue(RemotoSupabase.rechazaLosDatos(400, cuerpo("22P05")))
        XCTAssertTrue(RemotoSupabase.rechazaLosDatos(413, Data()))
        // «sin sesión», una columna que falta, un choque entre dos altas o demasiadas peticiones: no es culpa del cambio.
        XCTAssertFalse(RemotoSupabase.rechazaLosDatos(400, cuerpo("P0001")))
        XCTAssertFalse(RemotoSupabase.rechazaLosDatos(400, cuerpo("42703")))
        XCTAssertFalse(RemotoSupabase.rechazaLosDatos(409, cuerpo("23505")))
        XCTAssertFalse(RemotoSupabase.rechazaLosDatos(429, Data()))
        XCTAssertFalse(RemotoSupabase.rechazaLosDatos(503, Data()))
    }

    func testUnArchivoDeLaVersionAnteriorSeLee() async throws {
        let raiz = carpetaTemporal()
        let carpeta = raiz.appendingPathComponent("A")
        try FileManager.default.createDirectory(at: carpeta, withIntermediateDirectories: true)
        try Data(#"{"version":1,"actualizadoNube":"t9","pendientes":[],"confirmadasRecientes":[]}"#.utf8).write(to: carpeta.appendingPathComponent("estado.json"))
        let almacen = AlmacenLocal(raiz: raiz)
        let e = try await almacen.estado(uid: "A")
        let fuera = try await almacen.apartadas(uid: "A")
        XCTAssertEqual(e.actualizadoNube, "t9")
        XCTAssertTrue(fuera.isEmpty)
    }
}

// MARK: salir

private actor Insignia {
    private(set) var valor = -1
    func poner(_ n: Int) { valor = n }
}

@MainActor
final class SalidaTests: XCTestCase {
    private func coordinador(_ auth: AuthFalsa, _ remoto: RemotoFalso, _ almacen: AlmacenLocal) -> AppCoordinator {
        let cliente = ClienteSupabase(transporte: { _ in (Data("[]".utf8), 200) })
        let sync = SyncEngine(auth: auth, remoto: remoto, almacen: almacen)
        return AppCoordinator(entorno: AppEnvironment(cliente: cliente, auth: auth, almacen: almacen, sync: sync,
                                                      servicios: ServiciosRemotos(cliente: cliente, auth: auth)))
    }

    func testSalirConCambiosPreguntaYNoLosBorra() async throws {
        let remoto = RemotoFalso(docInicial), almacen = almacenTemporal()
        let c = coordinador(AuthFalsa(sesion("salida")), remoto, almacen)
        await c.arrancar()
        await remoto.fallar(.sinConexion)
        try await c.encolar(tarea("t1", "x"))
        await c.pedirSalida(espera: 1)
        XCTAssertEqual(c.cambiosAlSalir, 1)
        XCTAssertNotNil(c.sesion)
        let estado = try await almacen.estado(uid: "salida")
        XCTAssertEqual(estado.pendientes.count, 1)

        await c.salir()
        XCTAssertNil(c.sesion)
        XCTAssertNil(c.cambiosAlSalir)
        let tras = try await almacen.estado(uid: "salida")
        XCTAssertTrue(tras.pendientes.isEmpty)
    }

    func testSalirSubeAntesLoPendiente() async throws {
        let remoto = RemotoFalso(docInicial)
        let c = coordinador(AuthFalsa(sesion("salida")), remoto, almacenTemporal())
        await c.arrancar()
        try await c.encolar(tarea("t1", "a tiempo"))
        await c.pedirSalida(espera: 5)
        let nube = await remoto.datos
        XCTAssertNil(c.sesion)
        XCTAssertEqual(try titulos(nube), ["a tiempo"])
    }

    func testLaLimpiezaQuitaAvisosInsigniaYCopiaDeFinanzas() async throws {
        let cuenta = Insignia()
        let hecho = expectation(description: "avisos quitados")
        let avisos = LimpiezaLocal.Avisos(quitarTodos: { hecho.fulfill() }, ponerInsignia: { n in await cuenta.poner(n) })
        let caches = carpetaTemporal()
        let finanzas = caches.appendingPathComponent("finanzas-A"), otra = caches.appendingPathComponent("favicons")
        for u in [finanzas, otra] { try FileManager.default.createDirectory(at: u, withIntermediateDirectories: true) }
        try Data("{}".utf8).write(to: finanzas.appendingPathComponent("cuentas.json"))
        EstadoBandeja.shared.pendientes = [FilaBandeja(id: "1", op: [:], creado: "")]

        await LimpiezaLocal.alSalir("A", avisos: avisos, caches: caches)
        await fulfillment(of: [hecho], timeout: 1)
        let insignia = await cuenta.valor
        XCTAssertEqual(insignia, 0)
        XCTAssertFalse(FileManager.default.fileExists(atPath: finanzas.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: otra.path))
        XCTAssertTrue(EstadoBandeja.shared.pendientes.isEmpty)
    }
}

// MARK: aspecto

final class LegibilidadTests: XCTestCase {
    private func contraste(_ a: UInt32, _ b: UInt32) -> Double {
        func lum(_ c: UInt32) -> Double {
            func canal(_ d: UInt32) -> Double {
                let v = Double((c >> d) & 0xFF) / 255
                return v <= 0.03928 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)
            }
            return 0.2126 * canal(16) + 0.7152 * canal(8) + 0.0722 * canal(0)
        }
        let x = lum(a), y = lum(b)
        return (max(x, y) + 0.05) / (min(x, y) + 0.05)
    }

    func testElGrisTerciarioSeLee() {
        for f in [Lienzo.Hex.fondo, Lienzo.Hex.tarjeta, Lienzo.Hex.sutil] { XCTAssertGreaterThanOrEqual(contraste(Lienzo.Hex.tintaTerciaria, f), 4.5) }
        for f in [Lienzo.HexOscuro.fondo, Lienzo.HexOscuro.tarjeta, Lienzo.HexOscuro.sutil] { XCTAssertGreaterThanOrEqual(contraste(Lienzo.HexOscuro.tintaTerciaria, f), 4.5) }
    }

    @MainActor
    func testElMesEnBolitasVaDeLunesADomingo() throws {
        for m in 1...12 {
            let mes = try XCTUnwrap(YearMonth(year: 2026, month: m))
            let d = BolitasMes.dias(mes)
            XCTAssertEqual(d.count % 7, 0)
            XCTAssertEqual(d.first?.indiceSemanaLunes, 0)
            XCTAssertEqual(d.last?.indiceSemanaLunes, 6)
            XCTAssertGreaterThanOrEqual(d.filter { $0.yearMonth == mes }.count, 28)
        }
    }
}
