import Foundation
import UserNotifications

// La única limpieza al quedarse sin sesión: al salir, al eliminar la cuenta y cuando la sesión deja de valer. Quita lo
// que esa cuenta dejó en el iPhone fuera de su carpeta del almacén, para que no asome con otra ni sin ninguna.
enum LimpiezaLocal {
    // Todos los avisos de la app son de la cuenta (evento, recordatorio, valorar, propuestas): se quitan sin mirar cuáles.
    struct Avisos: Sendable {
        var quitarTodos: @Sendable () -> Void
        var ponerInsignia: @Sendable (Int) async -> Void

        static let sistema = Avisos(
            quitarTodos: {
                let centro = UNUserNotificationCenter.current()
                centro.removeAllPendingNotificationRequests()
                centro.removeAllDeliveredNotifications()
            },
            ponerInsignia: { n in try? await UNUserNotificationCenter.current().setBadgeCount(n) })
    }

    // `conservarBorrador`: lo que se estaba escribiendo en apuntar no se pierde si la sesión caduca sola (va por cuenta).
    @MainActor
    static func alSalir(_ uid: String?, conservarBorrador: Bool = false, avisos: Avisos = .sistema, caches: URL? = CopiaFinanzas.caches) async {
        avisos.quitarTodos()
        await avisos.ponerInsignia(0)
        EstadoBandeja.shared.vaciar()
        CopiaFinanzas.extrasCuentas = [:]
        if let caches { CopiaFinanzas.borrarTodo(en: caches) }
        if let uid {
            if !conservarBorrador { BorradorApuntar.quitar(uid) }
            FotosImportacion.borrar(uid)
            VigenciaFinanzas.olvidar(uid)
        }
        ArchivosTemporales.limpiarTodo()
    }
}
