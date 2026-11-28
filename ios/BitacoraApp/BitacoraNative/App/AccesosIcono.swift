import UIKit

// 3.5: los accesos al mantener pulsado el icono (UIApplicationShortcutItems estáticos del Info.plist).
enum AccesoIcono: String {
    case apuntar = "bitacora.acceso.apuntar"
    case hoy = "bitacora.acceso.hoy"
    case plan = "bitacora.acceso.plan"
    case buscar = "bitacora.acceso.buscar"
}

// En frío el acceso llega antes de que exista el coordinador (está en un @State de la App): se guarda aquí y el
// coordinador lo recoge al arrancar. Con la app abierta se le entrega en el momento y él lo encola si no está lista.
@MainActor
enum BuzonAccesos {
    static var pendiente: AccesoIcono?
    static var entregar: (@MainActor (AccesoIcono) -> Void)?

    @discardableResult
    static func recibir(_ item: UIApplicationShortcutItem) -> Bool {
        guard let a = AccesoIcono(rawValue: item.type) else { return false }
        if let entregar { entregar(a) } else { pendiente = a }
        return true
    }
}

@MainActor
final class DelegadoApp: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        config.delegateClass = DelegadoEscena.self
        return config
    }
}

// Sin scene(_:openURLContexts:): si se implementa, SwiftUI deja de llamar a onOpenURL.
@MainActor
final class DelegadoEscena: NSObject, UIWindowSceneDelegate {
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let item = connectionOptions.shortcutItem else { return }
        BuzonAccesos.recibir(item)
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        completionHandler(BuzonAccesos.recibir(shortcutItem))
    }
}
