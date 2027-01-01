import Foundation
import QuartzCore

// Lo que se nota al tocar (3.14): cuánto tarda en salir el primer fotograma después del toque y si alguno se atasca en los
// 0,8 s siguientes (la pantalla nueva montándose). Un reloj de fotogramas que solo vive ese rato. Va a «medidas.» como lo
// demás, con el peor fotograma: por debajo de unos 34 ms no se ve ningún tirón.
@MainActor
final class Fluidez: NSObject {
    private static var actual: Fluidez?
    private static let ventana: Double = 0.8

    static func vigilar(_ nombre: String) {
        VigiaFrenazos.compartido.estoyEn(nombre)
        actual?.parar(anotando: false)
        actual = Fluidez(nombre)
    }

    private let nombre: String
    private let inicio = CACurrentMediaTime()
    private var ultimo: Double?
    private var primero: Double?
    private var peor: Double = 0
    private var enlace: CADisplayLink?

    private init(_ nombre: String) {
        self.nombre = nombre
        super.init()
        let e = CADisplayLink(target: self, selector: #selector(tic))
        e.add(to: .main, forMode: .common)
        enlace = e
    }

    @objc private func tic() {
        let t = CACurrentMediaTime()
        if let u = ultimo { peor = max(peor, t - u) } else { primero = t - inicio }
        ultimo = t
        if t - inicio > Self.ventana { parar(anotando: true) }
    }

    private func parar(anotando: Bool) {
        enlace?.invalidate()
        enlace = nil
        if Self.actual === self { Self.actual = nil }
        guard anotando, let primero else { return }
        Medidas.anotar(nombre + ": responde", ms: primero * 1000)
        Medidas.anotar(nombre + ": peor fotograma", ms: peor * 1000)
    }
}
