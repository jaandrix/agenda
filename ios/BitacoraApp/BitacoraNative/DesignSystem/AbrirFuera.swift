import SwiftUI
import UIKit

// 3.16 (estudio de rendimiento): leer `openURL` o `scenePhase` del entorno en una pantalla entera hacía que se volviera a
// calcular con cualquier movimiento de la app, también oculta: Calendario y Finanzas, hasta 51 veces mientras se desplazaba
// otra. En las pantallas se usa esto; en hojas pequeñas da igual.
@MainActor
enum AbrirFuera {
    static func abrir(_ url: URL) { UIApplication.shared.open(url) }
}

extension View {
    func alVolverALaApp(_ hacer: @escaping () -> Void) -> some View {
        onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in hacer() }
    }
}
