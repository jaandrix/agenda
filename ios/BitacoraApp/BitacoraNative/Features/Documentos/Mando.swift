import Foundation
import Observation
import PDFKit
import UIKit
import WebKit

// Presentar en otro ordenador con el iPhone de mando (js/bajo-demanda/presentar.js). La pantalla es appbitacora.es/p, sin
// cuenta: enseña un código y por un canal cifrado de los dos aparatos solo van las órdenes. La presentación llega a la
// pantalla con un enlace firmado de diez minutos y sin las notas, que no salen del iPhone. El cifrado y la vista previa son
// los de la web, en una página interna (mando.js) a la que no se le da la sesión; el almacén lo lleva la app.
enum CodigoPantalla {
    private static let letras = Set("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")

    // presLimpiarCodigo: vale el código escrito, con espacios o guiones, y el enlace del QR.
    static func limpiar(_ t: String) -> String? {
        var s = t.uppercased()
        if let r = s.range(of: "PRESENTAR=", options: .backwards) { s = String(s[r.upperBound...]) }
        s = s.filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        return s.count == 12 && s.allSatisfy(letras.contains) ? s : nil
    }

    // De la cámara solo vale el QR de la pantalla, no cualquier texto de doce letras.
    static func delQR(_ t: String) -> String? {
        guard t.range(of: #"#presentar=[A-Z0-9]{12}$"#, options: .regularExpression) != nil else { return nil }
        return limpiar(t)
    }
}

struct Paso: Equatable, Sendable {
    var n = 0, paso = 0

    // presMover: primero los pasos de la diapositiva y luego la de al lado.
    func mover(_ avanza: Int, total: Int, pasos: [Int], diapositivas: Bool) -> Paso {
        guard diapositivas else { return Paso() }
        let suyos = { (i: Int) -> Int in pasos.indices.contains(i) ? pasos[i] : 0 }
        if avanza > 0 { return paso < suyos(n) ? Paso(n: n, paso: paso + 1) : n < total - 1 ? Paso(n: n + 1, paso: 0) : self }
        return paso > 0 ? Paso(n: n, paso: paso - 1) : n > 0 ? Paso(n: n - 1, paso: suyos(n - 1)) : self
    }
}

struct Presentacion: Identifiable, Hashable, Sendable {
    let nombre: String
    var id: String { nombre }
    var esPDF: Bool { nombre.lowercased().hasSuffix(".pdf") }
    // presTitulo
    var titulo: String {
        nombre.replacingOccurrences(of: #"^\d{10,}_"#, with: "", options: .regularExpression)
            .replacingOccurrences(of: #"\.(pdf|html?)$"#, with: "", options: [.regularExpression, .caseInsensitive])
            .replacingOccurrences(of: "_", with: " ")
    }
    static func vale(_ nombre: String) -> Bool { nombre.range(of: #"\.(pdf|html?)$"#, options: [.regularExpression, .caseInsensitive]) != nil }
}

@MainActor
@Observable
final class Mando: NSObject {
    private(set) var donde = Paso()
    private(set) var total = 0
    private(set) var notas: [String] = []
    private(set) var pasos: [Int] = []
    private(set) var diapositivas = true
    private(set) var aviso: String? = "conectando con la pantalla."
    private(set) var lista = false
    private(set) var negro = false
    private(set) var inicio: Date?
    private(set) var terminada = false
    private(set) var pdf: PDFDocument?
    private(set) var preparada = false

    let presentacion: Presentacion
    @ObservationIgnored let web: WKWebView
    @ObservationIgnored private let cliente: ClienteSupabase
    @ObservationIgnored private let auth: AuthRepository
    @ObservationIgnored private var unido = false
    @ObservationIgnored private var html: String?
    @ObservationIgnored private var copia: String?
    @ObservationIgnored private var mandada = false
    @ObservationIgnored private var tareas: [Task<Void, Never>] = []
    @ObservationIgnored private var alCargar: CheckedContinuation<Void, Never>?

    init(_ p: Presentacion, cliente: ClienteSupabase, auth: AuthRepository) {
        presentacion = p
        self.cliente = cliente
        self.auth = auth
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .nonPersistent()
        conf.allowsInlineMediaPlayback = true
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 320, height: 180), configuration: conf)
        super.init()
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false
        web.isUserInteractionEnabled = false
        web.isAccessibilityElement = false
        web.accessibilityElementsHidden = true
        web.navigationDelegate = self
        conf.userContentController.add(Buzon(self), name: "mando")
    }

    // MARK: - Conectar

    func conectar(_ codigo: String) {
        tareas.append(Task { await arrancar(codigo) })
        tareas.append(Task { [weak self] in
            try? await Task.sleep(for: .seconds(12))
            guard !Task.isCancelled, let self, !self.unido, !self.terminada else { return }
            self.aviso = "la pantalla no contesta. mira que el código siga ahí y que haya internet."
        })
    }

    private func arrancar(_ codigo: String) async {
        do {
            guard let pagina = Self.pagina() else { throw ErrorRed.respuestaInvalida }
            await withCheckedContinuation { k in
                alCargar = k
                web.loadHTMLString(pagina, baseURL: URL(string: "https://appbitacora.es/p/"))
            }
            guard !terminada else { return }
            // Emparejar y traer la presentación, a la vez.
            var c = URLComponents(url: Config.supabaseURL, resolvingAgainstBaseURL: false)!
            c.scheme = "wss"
            c.path = "/realtime/v1/websocket"
            c.queryItems = [URLQueryItem(name: "apikey", value: Config.supabaseAnonKey), URLQueryItem(name: "vsn", value: "1.0.0")]
            _ = try await web.callAsyncJavaScript("await window.mando.conectar(codigo, url); return true;",
                                                  arguments: ["codigo": codigo, "url": c.url!.absoluteString], contentWorld: .page)
            try await traer()
            mandar()
        } catch {
            if !terminada { aviso = "no se pudo preparar la presentación. termina y vuelve a conectar." }
        }
    }

    private func ruta(_ uid: String) -> String { presentacion.esPDF ? "\(uid)/\(presentacion.nombre)" : "\(uid)/viewer/\(presentacion.nombre)" }

    private func traer() async throws {
        let s = try await auth.sesionValida()
        let (d, codigo) = try await cliente.enviar(cliente.peticion("storage/v1/object/authenticated/documents/\(ruta(s.userId))", token: s.accessToken, tiempo: 60))
        guard codigo == 200, d.count <= DocumentosView.maxBytes else { throw ErrorRed.servidor(codigo) }
        if presentacion.esPDF {
            guard let doc = PDFDocument(data: d), doc.pageCount > 0 else { throw ErrorRed.respuestaInvalida }
            pdf = doc
            total = doc.pageCount
        } else {
            struct Preparada: Decodable { let html: String; let notas: [String]; let total: Int; let pasos: [Int]; let diapositivas: Bool }
            let r = try await web.callAsyncJavaScript("return await window.mando.preparar(html);", arguments: ["html": String(decoding: d, as: UTF8.self)], contentWorld: .page)
            guard let t = r as? String else { throw ErrorRed.respuestaInvalida }
            let p = try JSONDecoder().decode(Preparada.self, from: Data(t.utf8))
            html = p.html
            notas = p.notas
            pasos = p.pasos
            total = p.total
            diapositivas = p.diapositivas
        }
        preparada = true
        previa()
    }

    // Hace falta las dos cosas: la pantalla emparejada y la presentación aquí.
    private func mandar() {
        guard unido, preparada, !mandada, !terminada else { return }
        mandada = true
        aviso = "conectado. mandando la presentación."
        tareas.append(Task {
            do {
                let s = try await auth.sesionValida()
                var camino = ruta(s.userId)
                if let html {
                    // A la pantalla va una copia sin las notas; se borra en cuanto ha llegado.
                    camino = "\(s.userId)/presentando/\(UUID().uuidString.lowercased()).html"
                    copia = camino
                    var r = cliente.peticion("storage/v1/object/documents/\(camino)", metodo: "POST", token: s.accessToken, cuerpo: Data(html.utf8), tiempo: 60)
                    r.setValue("text/html", forHTTPHeaderField: "Content-Type")
                    let (_, codigo) = try await cliente.enviar(r)
                    guard codigo == 200 else { throw ErrorRed.servidor(codigo) }
                }
                let cuerpo = try JSONSerialization.data(withJSONObject: ["expiresIn": 600])
                let (d, codigo) = try await cliente.enviar(cliente.peticion("storage/v1/object/sign/documents/\(camino)", metodo: "POST", token: s.accessToken, cuerpo: cuerpo, tiempo: 20))
                guard codigo == 200, let firmado = (try JSONSerialization.jsonObject(with: d) as? [String: Any])?["signedURL"] as? String else { throw ErrorRed.servidor(codigo) }
                guard !terminada else { return borrarCopia() }
                enviar(["t": "cargar", "url": Config.supabaseURL.absoluteString + "/storage/v1" + firmado, "clase": presentacion.esPDF ? "pdf" : "html",
                        "doc": presentacion.nombre, "n": donde.n, "paso": donde.paso])
            } catch {
                borrarCopia()
                if !terminada { aviso = "no se ha podido mandar. termina y vuelve a conectar." }
            }
        })
    }

    private func borrarCopia() {
        guard let c = copia else { return }
        copia = nil
        let cliente = cliente, auth = auth
        Task {
            guard let s = try? await auth.sesionValida(), let cuerpo = try? JSONSerialization.data(withJSONObject: ["prefixes": [c]]) else { return }
            _ = try? await cliente.enviar(cliente.peticion("storage/v1/object/documents", metodo: "DELETE", token: s.accessToken, cuerpo: cuerpo, tiempo: 20))
        }
    }

    // MARK: - Lo que llega

    fileprivate func recibir(_ texto: String) {
        guard !terminada, let m = (try? JSONSerialization.jsonObject(with: Data(texto.utf8))) as? [String: Any] else { return }
        if m["t"] as? String == "estado" {
            switch m["v"] as? String {
            case "unido":
                if unido { if lista { aviso = nil }; enviar(["t": "hola"]) } else { unido = true; Haptica.exito(); aviso = "conectado. preparando la presentación."; mandar() }
            case "fuera": aviso = "sin conexión. mientras vuelve, la pantalla sigue con su teclado."
            default: break
            }
            return
        }
        guard let d = m["d"] as? [String: Any] else { return }
        let numero = { (k: String) -> Int in (d[k] as? NSNumber)?.intValue ?? 0 }
        switch d["t"] as? String {
        case "lista":
            lista = true
            total = max(1, numero("total"))
            if inicio == nil { inicio = Date() }
            aviso = nil
            borrarCopia()
        case "estado" where d["doc"] as? String == presentacion.nombre:
            donde = Paso(n: max(0, numero("n")), paso: max(0, numero("paso")))
            negro = d["negro"] as? Bool ?? false
            if numero("total") > 0 { total = numero("total") }
            previa()
        case "fallo": aviso = "la pantalla no la ha podido abrir. termina y vuelve a conectar."
        case "fin": soltar()
        default: break
        }
    }

    // MARK: - Los botones

    var siguiente: Paso { donde.mover(1, total: total, pasos: pasos, diapositivas: diapositivas) }
    var esUltima: Bool { diapositivas && siguiente == donde }

    func pulsar(_ avanza: Int) {
        guard lista else { return }
        donde = donde.mover(avanza, total: total, pasos: pasos, diapositivas: diapositivas)
        if negro { negro = false; enviar(["t": "negro", "v": false]) }
        enviar(["t": "ir", "n": donde.n, "paso": donde.paso, "avanza": avanza])
        Haptica.ligera()
        previa()
    }

    func alternarNegro() {
        guard lista else { return }
        negro.toggle()
        enviar(["t": "negro", "v": negro])
        Haptica.ligera()
    }

    // Al volver a la app: iOS corta el canal en segundo plano. Se retoma y se pregunta por dónde va la pantalla.
    func volver() {
        guard !terminada else { return }
        web.evaluateJavaScript("window.mando && window.mando.revisar()", completionHandler: nil)
        enviar(["t": "hola"])
    }

    func terminar() {
        enviar(["t": "fin"])
        soltar()
    }

    func soltar() {
        guard !terminada else { return }
        terminada = true
        tareas.forEach { $0.cancel() }
        alCargar?.resume(); alCargar = nil
        borrarCopia()
        // El último mensaje sale cifrado un momento después: la página se cierra cuando ha salido.
        let web = web
        Task {
            try? await Task.sleep(for: .milliseconds(700))
            web.evaluateJavaScript("window.mando && window.mando.cerrar()", completionHandler: nil)
            web.configuration.userContentController.removeScriptMessageHandler(forName: "mando")
        }
    }

    private func previa() {
        guard preparada, !presentacion.esPDF else { return }
        let v = siguiente
        web.evaluateJavaScript("window.mando.previa(\(v.n), \(v.paso))", completionHandler: nil)
    }

    // Una llamada detrás de otra, no una tarea por mensaje: el orden en que se pulsa es el orden en que llega.
    private func enviar(_ d: [String: Any]) {
        guard let j = try? JSONSerialization.data(withJSONObject: d), let t = String(data: j, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.mando && void window.mando.enviar(\(t))", completionHandler: nil)
    }

    // La página interna: una política que solo deja hablar con el canal, y los dos archivos dentro.
    static func pagina() -> String? {
        let paquete = Bundle(for: MarcaPaquete.self)
        let leer = { (n: String) -> String? in
            (paquete.url(forResource: n, withExtension: "js") ?? Bundle.main.url(forResource: n, withExtension: "js")).flatMap { try? String(contentsOf: $0, encoding: .utf8) }
        }
        guard let nucleo = leer("presentar-nucleo"), let mando = leer("mando"), let sitio = Config.supabaseURL.host else { return nil }
        let politica = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src data: blob:; connect-src wss://\(sitio)"
        return "<!doctype html><html><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"\(politica)\">"
            + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><style>html,body,#hueco{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}</style></head>"
            + "<body><div id=\"hueco\"></div><script>\(nucleo)</script><script>\(mando)</script></body></html>"
    }
}

extension Mando: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { alCargar?.resume(); alCargar = nil }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { alCargar?.resume(); alCargar = nil }

    // Nada de salir de la página: ni un enlace de la presentación ni un script suyo.
    func webView(_ webView: WKWebView, decidePolicyFor accion: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let u = accion.request.url
        let propia = accion.targetFrame?.isMainFrame == true ? u?.absoluteString == "https://appbitacora.es/p/" : u?.scheme == "about"
        decisionHandler(propia ? .allow : .cancel)
    }
}

// Sin esto, WebKit retiene al mando y no se libera nunca.
private final class Buzon: NSObject, WKScriptMessageHandler {
    private weak var mando: Mando?
    init(_ m: Mando) { mando = m }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, let t = m.body as? String else { return }
        mando?.recibir(t)
    }
}
