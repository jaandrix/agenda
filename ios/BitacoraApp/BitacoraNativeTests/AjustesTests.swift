import XCTest
@testable import BitacoraNative

// 0.22: lo que Ajustes escribe en la fila (avisos automáticos, versión del calendario, tokens de Siri y correo) y el
// perfil y los apartados, que ya existían como operaciones pero no tenían pantalla.
final class AjustesTests: XCTestCase {
    private let base = #"{"raro":{"x":1},"preferenciasAvisos":{"ritmo":false},"servicios":{"admin":{"festivosDiscretos":true}},"calendarioFeedVersion":2,"userName":"Alejandro"}"#

    private func doc() throws -> DocumentoBitacora { try DocumentoBitacora(datos: Data(base.utf8)) }

    // 3.16: las claves pasan de puntos a guiones sin perder lo que cada uno tenía elegido.
    func testLasClavesViejasPasanAGuiones() throws {
        let suite = "prueba-claves"
        let u = try XCTUnwrap(UserDefaults(suiteName: suite))
        u.removePersistentDomain(forName: suite)
        defer { u.removePersistentDomain(forName: suite) }
        u.set("semana", forKey: "bitacora.calendario.modo")
        u.set(7, forKey: "bitacora.toquesMenu")
        u.set("oscuro", forKey: "bitacora.apariencia")
        u.set("claro", forKey: "bitacora-apariencia")
        ClavesAjustes.pasarAGuiones(u)
        ClavesAjustes.pasarAGuiones(u)
        XCTAssertEqual(u.string(forKey: "bitacora-calendario-modo"), "semana")
        XCTAssertEqual(u.integer(forKey: "bitacora-toquesMenu"), 7)
        XCTAssertEqual(u.string(forKey: "bitacora-apariencia"), "claro")
        XCTAssertNil(u.object(forKey: "bitacora.calendario.modo"))
        XCTAssertFalse(ClavesAjustes.nuevas.values.contains { $0.contains(".") })
    }

    func testApagarYEncenderAvisoEsIdempotente() throws {
        let d = try doc()
        let apagar = OperacionesAjustes.avisoOp(tipo: "eventos", activo: false)
        let (r, parche) = AplicarOperaciones.sobre(d, [apagar, apagar])
        XCTAssertEqual(Set(parche.keys), ["preferenciasAvisos"])
        let p = try XCTUnwrap(try r.valor(de: "preferenciasAvisos"))
        XCTAssertEqual(p["eventos"], .bool(false))
        XCTAssertEqual(p["ritmo"], .bool(false))
        let (r2, _) = AplicarOperaciones.sobre(r, [OperacionesAjustes.avisoOp(tipo: "ritmo", activo: true)])
        XCTAssertNil(try r2.valor(de: "preferenciasAvisos")?["ritmo"])
        XCTAssertEqual(try r2.valor(de: "raro"), try d.valor(de: "raro"))
        XCTAssertEqual(OperacionesAjustes.leer(r2).avisosApagados, ["eventos"])
    }

    func testTipoDeAvisoDesconocidoNoEscribe() throws {
        let d = try doc()
        let (r, _) = AplicarOperaciones.sobre(d, [OperacionesAjustes.avisoOp(tipo: "inventado", activo: false)])
        XCTAssertEqual(try r.valor(de: "preferenciasAvisos"), try d.valor(de: "preferenciasAvisos"))
    }

    func testVersionDelCalendarioNoSumaAlReaplicar() throws {
        let d = try doc()
        let op = OperacionesAjustes.feedOp(version: 3)
        let (r, _) = AplicarOperaciones.sobre(d, [op, op])
        XCTAssertEqual(OperacionesAjustes.leer(r).feedVersion, 3)
    }

    func testTokenDeSiriConservaElRestoDeServicios() throws {
        let d = try doc()
        let (r, parche) = AplicarOperaciones.sobre(d, [OperacionesAjustes.tokenOp(clave: "siriToken", token: "abc")])
        XCTAssertEqual(Set(parche.keys), ["servicios"])
        let s = try XCTUnwrap(try r.valor(de: "servicios"))
        XCTAssertEqual(s["siriToken"], .string("abc"))
        XCTAssertEqual(s["admin"]?["festivosDiscretos"], .bool(true))
        let (r2, _) = AplicarOperaciones.sobre(r, [OperacionesAjustes.tokenOp(clave: "otraCosa", token: "x")])
        XCTAssertNil(try r2.valor(de: "servicios")?["otraCosa"])
    }

    func testPerfilYApartadoCambianElMenu() throws {
        let d = try doc()
        XCTAssertTrue(Apartados.visible("work", d))
        let (r, _) = AplicarOperaciones.sobre(d, [.ponerPerfil(perfil: "estudiante"), .ponerApartado(vista: "links", visible: true)])
        XCTAssertFalse(Apartados.visible("work", r))
        XCTAssertTrue(Apartados.visible("links", r))
        XCTAssertEqual(OperacionesAjustes.leer(r).perfil, "estudiante")
        XCTAssertEqual(OperacionesAjustes.leer(r).nombre, "Alejandro")
    }

    func testHashDelTokenComoLaWeb() {
        XCTAssertEqual(ServidorAjustes.hash("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        XCTAssertEqual(ServidorAjustes.tokenNuevo(bytes: 24).count, 48)
    }

    // 2.0: Ajustes ya no elige tema (solo informa de «bitácora.») y «restablecer apariencia.» solo toca la letra. Lo que
    // pintan Menú, Ajustes y Buscar sobre el tema único también cumple: texto que informa y «web» en tintaSecundaria
    // sobre tarjeta, lienzo y segmentos; lo peligroso en rojo sobre blanco; la píldora negra con su texto.
    func testTemaUnicoYContrasteDeMenuYAjustes() {
        XCTAssertEqual(TemaElegido.unico, .bitacora)
        XCTAssertEqual(TemaElegido.unico.nombre, "bitácora.")
        func lum(_ v: UInt32) -> Double {
            let f = { (c: Double) -> Double in c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
            return 0.2126 * f(Double((v >> 16) & 0xFF) / 255) + 0.7152 * f(Double((v >> 8) & 0xFF) / 255) + 0.0722 * f(Double(v & 0xFF) / 255)
        }
        func cr(_ a: UInt32, _ b: UInt32) -> Double { let x = lum(a), y = lum(b); return (max(x, y) + 0.05) / (min(x, y) + 0.05) }
        typealias H = Lienzo.Hex
        XCTAssertGreaterThanOrEqual(cr(H.tinta, H.tarjeta), 4.5, "título de fila")
        XCTAssertGreaterThanOrEqual(cr(H.tintaSecundaria, H.tarjeta), 4.5, "detalle y «web» en tarjeta")
        XCTAssertGreaterThanOrEqual(cr(H.tintaSecundaria, H.fondo), 4.5, "pie de grupo en el lienzo")
        XCTAssertGreaterThanOrEqual(cr(H.tintaSecundaria, H.sutil), 4.5, "opción sin elegir del segmento")
        XCTAssertGreaterThanOrEqual(cr(H.sobreOscuro, H.oscuro), 4.5, "opción elegida en la píldora negra")
        XCTAssertGreaterThanOrEqual(cr(H.rojo, H.tarjeta), 4.5, "eliminar mi cuenta")
        XCTAssertGreaterThanOrEqual(cr(H.sobreNaranja, H.naranja), 4.5, "cifra en el contador de acento")
        // 3.6: lo mismo en el modo oscuro, y los pasteles con su tinta en los dos modos.
        typealias O = Lienzo.HexOscuro
        XCTAssertGreaterThanOrEqual(cr(O.tinta, O.tarjeta), 4.5, "oscuro: título de fila")
        XCTAssertGreaterThanOrEqual(cr(O.tintaSecundaria, O.tarjeta), 4.5, "oscuro: detalle en tarjeta")
        XCTAssertGreaterThanOrEqual(cr(O.tintaSecundaria, O.fondo), 4.5, "oscuro: pie en el lienzo")
        XCTAssertGreaterThanOrEqual(cr(O.tintaSecundaria, O.sutil), 4.5, "oscuro: segmento sin elegir")
        XCTAssertGreaterThanOrEqual(cr(O.sobreOscuro, O.oscuro), 4.5, "oscuro: píldora invertida")
        XCTAssertGreaterThanOrEqual(cr(O.rojo, O.tarjeta), 4.5, "oscuro: eliminar mi cuenta")
        XCTAssertGreaterThanOrEqual(cr(O.sobreNaranja, O.naranja), 4.5, "oscuro: sobre el acento")
        XCTAssertGreaterThanOrEqual(cr(O.naranjaProfundo, O.tarjeta), 4.5, "oscuro: acento como texto")
        for (r, t) in [(H.rellenoEvento, H.tintaEvento), (H.rellenoEstudio, H.tintaEstudio), (H.rellenoCumple, H.tintaCumple),
                       (H.rellenoViaje, H.tintaViaje), (H.rellenoDinero, H.tintaDinero), (H.pildoraActiva, H.tintaPildora),
                       (O.rellenoEvento, O.tintaEvento), (O.rellenoEstudio, O.tintaEstudio), (O.rellenoCumple, O.tintaCumple),
                       (O.rellenoViaje, O.tintaViaje), (O.rellenoDinero, O.tintaDinero), (O.pildoraActiva, O.tintaPildora)] {
            XCTAssertGreaterThanOrEqual(cr(t, r), 4.5, String(format: "pastel %06X", r))
        }
        // 3.8: los pasteles por categoría de evento (CAL_PASTEL del escritorio) con su tinta, en claro y en oscuro.
        for (cat, p) in TonoEventos.pasteles {
            XCTAssertGreaterThanOrEqual(cr(p.tinta, p.relleno), 4.5, cat)
            XCTAssertGreaterThanOrEqual(cr(p.tintaOscura, p.rellenoOscuro), 4.5, cat + " (oscuro)")
        }
    }

    func testTodosLosTemasCumplenContraste() {
        func lum(_ v: UInt32) -> Double {
            let f = { (c: Double) -> Double in c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
            return 0.2126 * f(Double((v >> 16) & 0xFF) / 255) + 0.7152 * f(Double((v >> 8) & 0xFF) / 255) + 0.0722 * f(Double(v & 0xFF) / 255)
        }
        func cr(_ a: UInt32, _ b: UInt32) -> Double { let x = lum(a), y = lum(b); return (max(x, y) + 0.05) / (min(x, y) + 0.05) }
        func mezcla(_ c: UInt32, _ f: UInt32, _ a: Double) -> UInt32 {
            var r: UInt32 = 0
            for s: UInt32 in [16, 8, 0] {
                let x = Double((c >> s) & 0xFF) * a
                let y = Double((f >> s) & 0xFF) * (1 - a)
                r |= UInt32((x + y).rounded()) << s
            }
            return r
        }
        for t in TemaElegido.allCases where t != .sistema {
          for oscuro in t == .bitacora ? [false, true] : [false] {
            let k = TemaTokens.de(t, sistemaOscuro: oscuro)
            XCTAssertGreaterThanOrEqual(cr(k.texto, k.superficie), 4.5, "\(t) texto")
            XCTAssertGreaterThanOrEqual(cr(k.secundario, k.fondo), 4.5, "\(t) secundario")
            XCTAssertGreaterThanOrEqual(cr(k.secundario, k.superficie), 4.5, "\(t) secundario sobre superficie")
            XCTAssertGreaterThanOrEqual(cr(k.sobreAcento, k.acento), 4.5, "\(t) sobre acento")
            XCTAssertGreaterThanOrEqual(cr(mezcla(k.texto, k.fondo, Double(k.aroAlfa ?? (k.oscuro ? 0.42 : 0.36))), k.fondo), 3, "\(t) aro")
            XCTAssertGreaterThanOrEqual(cr(k.superficie, k.fondo), 1.08, "\(t) superficie")
          }
        }
    }
}
