import XCTest

// Toda la app con un documento grande inventado (pruebas/ios_demo_grande.py): abre cada apartado desde el menú y desde
// otra pestaña («más usados.», un aviso, un acceso), mira que haya cómo volver y que al volver se llegue, hace una captura
// y mide lo que tarda en responder cada toque. Solo con RECORRIDO=<documento> (workflow ios-capturas.yml, «recorrido»).
final class RecorridoUITests: XCTestCase {
    private static let carpeta = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("capturas-portada")
    private let vistas = ["listas", "habits", "notes", "studies", "projects", "settings", "events", "transporte", "home", "compra", "culture", "travels",
                          "work", "goals", "links", "actualizaciones", "documents", "bandeja", "friends", "collectibles", "tags", "graph", "profesorado",
                          "suggestions", "avisos", "estado", "buscar"]
    private var app: XCUIApplication!
    private var ordenes: URL!
    private var salida: URL!
    private var lineas: [String] = []
    private var mandadas = ""

    private func mandar(_ o: String, espera: Double = 1.1) throws {
        mandadas += o + "\n"
        try mandadas.write(to: ordenes, atomically: true, encoding: .utf8)
        Thread.sleep(forTimeInterval: espera)
    }

    private func mandarDeCero() throws {
        mandadas = ""
        try mandadas.write(to: ordenes, atomically: true, encoding: .utf8)
    }

    private func captura(_ nombre: String) throws {
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: Self.carpeta.appendingPathComponent(nombre + ".png"))
    }

    private func apuntar(_ s: String) { lineas.append(s); print("RECORRIDO|" + s) }

    private func botonVolver() -> XCUIElement? {
        let propio = app.buttons["volver"].firstMatch
        if propio.exists, propio.isHittable { return propio }
        let sistema = app.navigationBars.buttons.element(boundBy: 0)
        if sistema.exists, sistema.isHittable, sistema.frame.minX < 60 { return sistema }
        return nil
    }

    private var enMenu: Bool { app.textFields["buscar en todo."].exists && app.textFields["buscar en todo."].isHittable }

    private func arrancar(_ ruta: String) throws {
        let tmp = FileManager.default.temporaryDirectory
        let documento = tmp.appendingPathComponent("recorrido-\(UUID().uuidString).json")
        try CapturasPortadaUITests.alDiaDeHoy(try String(contentsOfFile: ruta, encoding: .utf8)).write(to: documento, atomically: true, encoding: .utf8)
        ordenes = tmp.appendingPathComponent("ordenes-\(UUID().uuidString).txt")
        salida = tmp.appendingPathComponent("medidas-\(UUID().uuidString).txt")
        try FileManager.default.createDirectory(at: Self.carpeta, withIntermediateDirectories: true)
        app = XCUIApplication()
        app.launchArguments = ["-bitacora-pistaMasUsadosVista", "YES", "-bitacora-apariencia", "claro"]
        app.launchEnvironment = ["BITACORA_DEMO_ARCHIVO": documento.path, "BITACORA_ORDENES": ordenes.path, "BITACORA_SALIDA": salida.path]
        app.launch()
        sleep(8)
    }

    // El estudio (3.16): lo de cada día, despacio y de verdad (dedos, no órdenes), con el vigía apuntando qué función ocupa el
    // hilo principal, los tirones al desplazar y cuántas veces se repinta cada pantalla. ESTUDIO=<documento>.
    func testEstudio() throws {
        guard let ruta = ProcessInfo.processInfo.environment["ESTUDIO"] else { throw XCTSkip("solo para el estudio") }
        try arrancar(ruta)
        func repintes(_ s: String) throws { try mandar("repintes " + s, espera: 0.3) }
        func bajar(_ sitio: String) throws {
            try mandar("sitio desplazar " + sitio, espera: 0.2)
            for _ in 0..<3 { app.swipeUp(velocity: .fast); Thread.sleep(forTimeInterval: 0.5) }
            for _ in 0..<2 { app.swipeDown(velocity: .fast); Thread.sleep(forTimeInterval: 0.5) }
        }
        // Se guarda también por el camino: si algo falla al final, lo medido no se pierde.
        func guardar() throws {
            try mandar("medidas", espera: 0.6)
            try mandar("estudio", espera: 1)
            for (de, a) in [(salida.path, "medidas-estudio.txt"), (salida.path + ".estudio", "estudio.txt")] {
                let destino = Self.carpeta.appendingPathComponent(a)
                try? FileManager.default.removeItem(at: destino)
                try? FileManager.default.copyItem(at: URL(fileURLWithPath: de), to: destino)
            }
        }
        try repintes("arranque")
        for p in ["inicio", "plan", "calendario", "menú", "inicio", "plan", "calendario", "menú", "inicio"] {
            app.buttons[p].firstMatch.tap()
            Thread.sleep(forTimeInterval: 1)
            try repintes("tocar " + p)
        }
        for (orden, sitio) in [("pestana inicio", "inicio"), ("pestana plan", "plan"), ("pestana calendario", "calendario")] {
            try mandar(orden, espera: 1)
            try bajar(sitio)
        }
        try mandar("apartado finances", espera: 1.4)
        for s in ["movimientos.", "plan.", "resumen.", "cuentas."] {
            app.buttons[s].firstMatch.tap()
            Thread.sleep(forTimeInterval: 1)
            try repintes("finanzas " + s)
            try bajar("finanzas " + s)
            Thread.sleep(forTimeInterval: 0.4)
            // La píldora vive arriba: hay que volver a ella para la siguiente.
            app.swipeDown(velocity: .fast); app.swipeDown(velocity: .fast)
            Thread.sleep(forTimeInterval: 0.6)
        }
        for v in ["culture", "notes", "events", "travels", "compra", "graph", "links", "habits", "home", "studies"] {
            try mandar("pestana inicio", espera: 0.4)
            try mandar("apartado " + v, espera: 1.6)
            try repintes("abrir " + v)
            try bajar(v)
        }
        try guardar()
        // Escribir algo: qué se vuelve a calcular con un solo cambio.
        try mandar("pestana plan", espera: 1.2)
        try repintes("antes de apuntar")
        try mandar("sitio apuntar", espera: 0.2)
        app.buttons["apuntar"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 1.6)
        try repintes("abrir apuntar")
        try captura("estudio-abrir-apuntar")
        // En el simulador el campo no coge el teclado solo; en el iPhone, sí.
        app.descendants(matching: .any).matching(NSPredicate(format: "label == 'qué quieres apuntar' OR placeholderValue == '¿qué quieres apuntar?'")).firstMatch.tap()
        Thread.sleep(forTimeInterval: 0.6)
        app.typeText("comprar pan")
        Thread.sleep(forTimeInterval: 1.2)
        try repintes("escribir")
        try captura("estudio-apuntar")
        let boton = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'apuntar'")).allElementsBoundByIndex.last { $0.isHittable }
        boton?.tap()
        Thread.sleep(forTimeInterval: 2.5)
        try repintes("guardar un apunte")
        try guardar()
        XCTAssertTrue(FileManager.default.fileExists(atPath: Self.carpeta.appendingPathComponent("estudio.txt").path))
    }

    func testRecorrido() throws {
        guard let ruta = ProcessInfo.processInfo.environment["RECORRIDO"] else { throw XCTSkip("solo para el recorrido") }
        try arrancar(ruta)
        var fallos: [String] = []

        // La primera vez que se abre cada pestaña es la que más se nota; luego, varias vueltas.
        for vuelta in 0..<5 {
            for p in ["plan", "calendario", "mas", "finanzas", "inicio"] {
                try mandar("pestana " + p)
                if vuelta == 0 { try captura("pestana-" + p) }
                if p == "finanzas", vuelta == 0 { apuntar("volver|finanzas|\(botonVolver() != nil ? "si" : "NO")") }
            }
            if vuelta == 0 { try mandar("medidas", espera: 0.4); try? FileManager.default.copyItem(at: salida, to: Self.carpeta.appendingPathComponent("medidas-primera.txt")) }
        }

        // Desde otra pestaña: de Inicio directamente al apartado.
        // «estado» y «buscar» solo se abren desde el menú: pedidas así abren la web y tapan todo lo que viene después.
        for v in vistas where v != "estado" && v != "buscar" {
            try mandar("pestana inicio", espera: 0.5)
            try mandar("apartado " + v, espera: 1.4)
            let b = botonVolver()
            try captura("directo-" + v)
            if b == nil { fallos.append("directo " + v) }
            b?.tap()
            Thread.sleep(forTimeInterval: 0.8)
            apuntar("directo|\(v)|\(b == nil ? "NO" : "si")|\(enMenu ? "llega al menú" : "NO llega")")
        }
        // Desde el menú.
        for v in vistas {
            try mandar("pestana mas", espera: 0.5)
            if !enMenu { try mandar("pestana inicio", espera: 0.4); try mandar("pestana mas", espera: 0.3); try mandar("pestana mas", espera: 0.2); try mandar("pestana mas", espera: 0.8) }
            try mandar("menu " + v, espera: 1.4)
            let b = botonVolver()
            if b == nil { fallos.append("menú " + v); try captura("menu-" + v) }
            b?.tap()
            Thread.sleep(forTimeInterval: 0.8)
            apuntar("menú|\(v)|\(b == nil ? "NO" : "si")|\(enMenu ? "llega al menú" : "NO llega")")
        }
        // El gesto de volver desde el borde.
        try mandar("menu habits", espera: 1.2)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)))
        Thread.sleep(forTimeInterval: 0.9)
        apuntar("gesto|\(enMenu ? "si" : "NO")")

        // La barra tocada de verdad, subir tocando la hora y «apuntar.» encima de una pantalla con scroll.
        for (nombre, titulo) in [("plan", "plan."), ("calendario", "calendario."), ("menú", "menú."), ("inicio", "")] {
            app.buttons[nombre].firstMatch.tap()
            Thread.sleep(forTimeInterval: 0.6)
            apuntar("barra|\(nombre)|\(titulo.isEmpty || app.staticTexts[titulo].firstMatch.exists ? "si" : "NO")")
        }
        // Pasar de pestaña con el dedo por la página, de ida y de vuelta, empezando encima de una fila.
        func pasar(_ de: CGFloat, _ a: CGFloat) {
            app.coordinate(withNormalizedOffset: CGVector(dx: de, dy: 0.62)).press(forDuration: 0.03, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: a, dy: 0.62)))
            Thread.sleep(forTimeInterval: 0.9)
        }
        for t in ["plan.", "calendario.", "menú."] { pasar(0.85, 0.15); apuntar("deslizar|\(t)|\(app.staticTexts[t].firstMatch.exists && app.staticTexts[t].firstMatch.isHittable ? "si" : "NO")") }
        for t in ["calendario.", "plan."] { pasar(0.15, 0.85); apuntar("deslizar|vuelta \(t)|\(app.staticTexts[t].firstMatch.exists && app.staticTexts[t].firstMatch.isHittable ? "si" : "NO")") }
        pasar(0.6, 0.5)
        apuntar("deslizar|corto se queda|\(app.staticTexts["plan."].firstMatch.isHittable ? "si" : "NO")")
        pasar(0.15, 0.85)
        try captura("deslizar-inicio")
        app.buttons["calendario"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 0.8)
        let evento = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Título 0'")).firstMatch
        if evento.exists, evento.isHittable {
            evento.tap()
            Thread.sleep(forTimeInterval: 1.4)
            try captura("ficha-evento")
            app.swipeDown(velocity: .fast); Thread.sleep(forTimeInterval: 0.8)
        } else { apuntar("ficha-evento|NO") }
        app.swipeUp(); app.swipeUp()
        try captura("calendario-abajo")
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.02)).tap()
        Thread.sleep(forTimeInterval: 1.2)
        try captura("calendario-hora")
        let mas = app.buttons["apuntar"].firstMatch
        if mas.exists { mas.tap(); Thread.sleep(forTimeInterval: 1.6); try captura("apuntar") }

        // Finanzas: sus cuatro pestañas tocadas de verdad y entrar y salir, con vídeo (lo graba el workflow entre marcas).
        try mandar("medidas", espera: 0.6)
        try? FileManager.default.removeItem(at: Self.carpeta.appendingPathComponent("medidas-recorrido.txt"))
        try? FileManager.default.copyItem(at: salida, to: Self.carpeta.appendingPathComponent("medidas-recorrido.txt"))
        app.terminate(); try mandarDeCero()
        app.launch(); sleep(9)
        try mandar("pestana mas", espera: 1)
        try "".write(to: Self.carpeta.appendingPathComponent("grabar"), atomically: true, encoding: .utf8)
        Thread.sleep(forTimeInterval: 4)
        for _ in 0..<3 {
            try mandar("apartado finances", espera: 1.2)
            for (s, prueba) in [("plan.", "repartir el mes."), ("movimientos.", "+ movimiento."), ("resumen.", "Este mes."), ("cuentas.", "gasto.")] {
                app.buttons[s].firstMatch.tap()
                Thread.sleep(forTimeInterval: 0.9)
                let hay = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", prueba)).firstMatch
                apuntar("finanzas|\(s)|\(hay.exists && hay.isHittable ? "si" : "NO")")
            }
            let b = botonVolver()
            if b == nil { fallos.append("finanzas") }
            b?.tap()
            Thread.sleep(forTimeInterval: 0.9)
            apuntar("finanzas|volver|\(enMenu ? "si" : "NO")")
        }
        try mandar("apartado finances", espera: 1.2)
        // El mosaico de cuentas y la hoja de una.
        app.swipeUp()
        Thread.sleep(forTimeInterval: 0.6)
        try captura("finanzas-mosaico")
        let cuenta = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'bancos'")).firstMatch
        if cuenta.exists, cuenta.isHittable {
            cuenta.tap()
            Thread.sleep(forTimeInterval: 1.2)
            try captura("finanzas-cuenta")
            app.swipeDown(velocity: .fast)
            Thread.sleep(forTimeInterval: 0.8)
        }
        app.swipeDown(); app.swipeDown()
        Thread.sleep(forTimeInterval: 0.6)
        app.buttons["movimientos."].firstMatch.tap()
        Thread.sleep(forTimeInterval: 0.8)
        try captura("finanzas-movimientos")
        app.swipeUp()
        try captura("finanzas-movimientos-abajo")
        // Soltar a medio camino se queda; pasar del tercio, sale.
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.15, dy: 0.5)), withVelocity: .slow, thenHoldForDuration: 0.3)
        Thread.sleep(forTimeInterval: 0.8)
        apuntar("finanzas|gesto corto se queda|\(enMenu ? "NO" : "si")")
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5)))
        Thread.sleep(forTimeInterval: 0.9)
        apuntar("finanzas|gesto largo sale|\(enMenu ? "si" : "NO")")
        try captura("finanzas-tras-gesto")
        // Tocar días en Plan: el contenido sale con la placa.
        try mandar("pestana plan", espera: 1.2)
        let dias = app.buttons.matching(NSPredicate(format: "label MATCHES %@", "(lunes|martes|miércoles|jueves|viernes|sábado|domingo) \\d+ de .*"))
        // El carrusel tiene también las semanas de los lados: solo los días que se ven.
        let aLaVista = dias.allElementsBoundByIndex.filter(\.isHittable)
        XCTAssertGreaterThanOrEqual(aLaVista.count, 7)
        for i in [0, 6, 3, 1] where aLaVista.count > i {
            aLaVista[i].tap()
            Thread.sleep(forTimeInterval: 0.9)
        }
        try captura("plan-otro-dia")
        try "".write(to: Self.carpeta.appendingPathComponent("parar"), atomically: true, encoding: .utf8)

        try mandar("medidas", espera: 0.6)
        try? FileManager.default.removeItem(at: Self.carpeta.appendingPathComponent("medidas.txt"))
        try? FileManager.default.copyItem(at: salida, to: Self.carpeta.appendingPathComponent("medidas.txt"))
        // Lo mismo en oscuro, con lo medido ya guardado.
        app.terminate(); try mandarDeCero()
        app.launchArguments = ["-bitacora-pistaMasUsadosVista", "YES", "-bitacora-apariencia", "oscuro"]
        app.launch(); sleep(9)
        for p in ["inicio", "mas", "finanzas"] { try mandar("pestana " + p, espera: 1); try captura("oscuro-" + p) }
        app.swipeUp()
        Thread.sleep(forTimeInterval: 0.6)
        try captura("oscuro-mosaico")
        try lineas.joined(separator: "\n").write(to: Self.carpeta.appendingPathComponent("recorrido.txt"), atomically: true, encoding: .utf8)
        XCTAssertEqual(fallos, [], "apartados sin forma de volver")
    }
}
