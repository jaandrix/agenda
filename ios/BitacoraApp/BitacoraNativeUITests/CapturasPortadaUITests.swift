import XCTest

// Capturas para la portada (appbitacora.es): la app de verdad en el simulador con el documento inventado de
// demo-portada.json (DemoPortada en la app), sin sesión ni nube. Solo con CAPTURAS_PORTADA=1 (workflow ios-capturas.yml,
// TEST_RUNNER_CAPTURAS_PORTADA); en el CI de siempre se salta. Deja los PNG en ios/BitacoraApp/capturas-portada.
final class CapturasPortadaUITests: XCTestCase {
    private static let carpeta = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("capturas-portada")

    // El documento está escrito para el 17-12-2026: se corren todas sus fechas para que ese día sea hoy.
    private static func alDiaDeHoy(_ texto: String) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        let cal = f.calendar!
        guard let origen = f.date(from: "2026-12-17"), let regex = try? NSRegularExpression(pattern: "20\\d\\d-\\d\\d-\\d\\d"),
              let dias = cal.dateComponents([.day], from: origen, to: cal.startOfDay(for: Date())).day, dias != 0 else { return texto }
        let salida = NSMutableString(string: texto)
        for m in regex.matches(in: texto, range: NSRange(location: 0, length: salida.length)).reversed() {
            guard let d = f.date(from: salida.substring(with: m.range)), let nueva = cal.date(byAdding: .day, value: dias, to: d) else { continue }
            salida.replaceCharacters(in: m.range, with: f.string(from: nueva))
        }
        return salida as String
    }

    func testCapturasDeLaPortada() throws {
        guard ProcessInfo.processInfo.environment["CAPTURAS_PORTADA"] == "1" else { throw XCTSkip("solo para las capturas de la portada") }
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "demo-portada", withExtension: "json"), "falta demo-portada.json")
        let documento = Self.alDiaDeHoy(try String(contentsOf: url, encoding: .utf8))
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
