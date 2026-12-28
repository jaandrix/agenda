import UIKit

// Unos segundos más de vida si la app pasa a segundo plano a mitad de una subida: sin pedirlos, iOS la congela y el
// cambio no llega a la nube hasta la próxima vez que se abre. Hay que llamar siempre a `terminar`.
@MainActor
final class TiempoExtra {
    private var id = UIBackgroundTaskIdentifier.invalid

    init(_ nombre: String) {
        id = UIApplication.shared.beginBackgroundTask(withName: nombre) { self.terminar() }
    }

    func terminar() {
        guard id != .invalid else { return }
        let esta = id
        id = .invalid
        UIApplication.shared.endBackgroundTask(esta)
    }
}
