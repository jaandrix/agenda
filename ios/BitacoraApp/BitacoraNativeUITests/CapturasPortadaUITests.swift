import XCTest

// Capturas para la portada (appbitacora.es): la app de verdad en el simulador con el documento inventado de
// demo-portada.json (DemoPortada en la app), sin sesión ni nube. Solo con CAPTURAS_PORTADA=1 (workflow ios-capturas.yml,
// TEST_RUNNER_CAPTURAS_PORTADA); en el CI de siempre se salta. Deja los PNG en ios/BitacoraApp/capturas-portada.
final class CapturasPortadaUITests: XCTestCase {
    private static let carpeta = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("capturas-portada")

    func testCapturasDeLaPortada() throws {
        guard ProcessInfo.processInfo.environment["CAPTURAS_PORTADA"] == "1" else { throw XCTSkip("solo para las capturas de la portada") }
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "demo-portada", withExtension: "json"), "falta demo-portada.json")
        let documento = try String(contentsOf: url, encoding: .utf8)
        try FileManager.default.createDirectory(at: Self.carpeta, withIntermediateDirectories: true)
        for apariencia in ["claro", "oscuro"] {
            for pestana in ["inicio", "plan", "calendario", "finanzas"] {
                let app = XCUIApplication()
                app.launchArguments = ["-bitacora.apariencia", apariencia]
                app.launchEnvironment = ["BITACORA_DEMO": documento, "BITACORA_PESTANA": pestana]
                app.launch()
                // Que llegue el documento, se pinte y acaben las entradas.
                sleep(5)
                let captura = XCUIScreen.main.screenshot()
                try captura.pngRepresentation.write(to: Self.carpeta.appendingPathComponent("\(pestana)-\(apariencia).png"))
                let adjunto = XCTAttachment(screenshot: captura)
                adjunto.name = "\(pestana)-\(apariencia)"
                adjunto.lifetime = .keepAlways
                add(adjunto)
                app.terminate()
            }
        }
    }
}
