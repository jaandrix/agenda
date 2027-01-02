import XCTest

// El carrusel de semanas de Inicio en el simulador (0.23): deslizar a la izquierda pasa a la semana siguiente y a la
// derecha vuelve, también con la recarga de Inicio que llega tarde y la sincronización de fondo (PruebaCarruselView).
final class CarruselUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-pruebaCarrusel"]
        app.launch()
    }

    private func semana() -> String { app.staticTexts["semana-cargada"].label }

    private func esperar(_ semana: String, _ archivo: StaticString = #filePath, _ linea: UInt = #line) {
        let el = app.staticTexts["semana-cargada"]
        let ok = NSPredicate(format: "label == %@", semana)
        let e = expectation(for: ok, evaluatedWith: el)
        if XCTWaiter.wait(for: [e], timeout: 45) != .completed {
            XCTFail("se esperaba la semana \(semana) y se ve \(el.label)", file: archivo, line: linea)
        }
    }

    func testDeslizarPasaDeSemanaYVuelve() {
        let carrusel = app.descendants(matching: .any)["carrusel-semanas"].firstMatch
        XCTAssertTrue(carrusel.waitForExistence(timeout: 10))
        esperar("2026-11-09")
        XCTAssertTrue(carrusel.label.contains("12"), carrusel.label)

        // En una máquina de CI cargada (123 s frente a 27), el primer gesto se pierde: es de calentamiento y puede repetirse.
        // Los demás se exigen a la primera.
        var intentos = 0
        repeat {
            intentos += 1
            carrusel.swipeLeft()
            let limite = Date().addingTimeInterval(20)
            while semana() == "2026-11-09", Date() < limite { usleep(300_000) }
        } while semana() == "2026-11-09" && intentos < 3
        print("carrusel: primer gesto en \(intentos) intento(s)")
        esperar("2026-11-16")
        carrusel.swipeLeft()
        esperar("2026-11-23")
        carrusel.swipeRight()
        esperar("2026-11-16")
        carrusel.swipeRight()
        carrusel.swipeRight()
        esperar("2026-11-02")
        // La sincronización de fondo no devuelve el carrusel a la semana de antes.
        sleep(2)
        XCTAssertEqual(semana(), "2026-11-02")
        // El día de la semana se conserva (jueves).
        XCTAssertTrue(carrusel.label.contains("5"), carrusel.label)
    }
}

