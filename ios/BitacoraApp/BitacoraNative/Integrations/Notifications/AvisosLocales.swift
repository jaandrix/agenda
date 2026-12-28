import Foundation
import UserNotifications

// Los avisos de cada evento con hora (`avisos`; sin él, una hora antes) que tocan en los próximos 30 días, con id fijo
// `evento-<id>-<fecha>` y, si no es el de una hora, sus minutos. Lo que se repite avisa en cada uno de sus días. Al
// reconciliar se quitan los que sobran y se reponen los demás (mismo id = se sustituye, nunca se duplica). Respeta
// `sinAviso` y `preferenciasAvisos.eventos === false`, como avisos-diarios en el servidor. Desactivado por defecto:
// quien ya recibe los push de la web los tendría dos veces.
enum AvisosLocales {
    static let prefijo = "evento-"
    static let clave = "bitacora.avisosEventos"

    static var activos: Bool { UserDefaults.standard.bool(forKey: clave) }

    static func activar(_ si: Bool) async -> Bool {
        if !si {
            UserDefaults.standard.set(false, forKey: clave)
            await quitarTodos()
            try? await UNUserNotificationCenter.current().setBadgeCount(0)
            return false
        }
        let ok = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        UserDefaults.standard.set(ok, forKey: clave)
        return ok
    }

    static func quitarTodos() async {
        let centro = UNUserNotificationCenter.current()
        let ids = await centro.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(prefijo) }
        centro.removePendingNotificationRequests(withIdentifiers: ids)
    }

    struct Aviso: Equatable {
        let id: String
        let titulo: String
        let cuerpo: String
        let cuando: Date
    }

    static func deseados(_ doc: DocumentoBitacora, ahora: Date = Date(), calendario: CalendarioBitacora = .madrid) -> [Aviso] {
        if ((try? doc.valor(de: "preferenciasAvisos")) ?? nil)?["eventos"]?.booleano == false { return [] }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = calendario.zona
        let hoy = calendario.dia(de: ahora)
        var r: [Aviso] = []
        var mes = hoy.yearMonth
        let limite = ahora.addingTimeInterval(30 * 86400)
        // Hasta una semana más: el aviso de un evento puede ir siete días por delante.
        let ultimo = hoy.sumando(dias: 38)
        while mes <= ultimo.yearMonth {
            for (dia, eventos) in LecturaCalendario.mes(doc, mes).porDia where dia >= hoy && dia <= ultimo {
                for e in eventos where !e.sinAviso && e.tipo != "birthday" {
                    let p = (e.hora ?? "").split(separator: ":").compactMap { Int($0) }
                    guard p.count >= 2 else { continue }
                    for antes in e.avisos {
                        // Los días se restan en el calendario: «un día antes» es a la misma hora aunque esa noche cambie.
                        let d = dia.sumando(dias: -(antes / 1440))
                        guard let base = cal.date(from: DateComponents(year: d.year, month: d.month, day: d.day, hour: p[0], minute: p[1])) else { continue }
                        let cuando = base.addingTimeInterval(TimeInterval(-(antes % 1440) * 60))
                        guard cuando > ahora, cuando <= limite else { continue }
                        r.append(Aviso(id: "\(prefijo)\(e.id)-\(dia.iso)" + (antes == 60 ? "" : "-\(antes)"), titulo: e.titulo,
                                       cuerpo: cuerpo(e, antes), cuando: cuando))
                    }
                }
            }
            mes = mes.month == 12 ? YearMonth(year: mes.year + 1, month: 1)! : YearMonth(year: mes.year, month: mes.month + 1)!
        }
        // iOS guarda como mucho 64 avisos pendientes por app (recordatorios 14 y «valorar» 6).
        return Array(r.sorted { $0.cuando < $1.cuando }.prefix(44))
    }

    static func cuerpo(_ e: EventoDia, _ antes: Int) -> String {
        let dias = antes / 1440
        let previo = antes == 0 ? "empieza ahora, " : dias == 1 ? "mañana, " : dias == 7 ? "en una semana, " : dias > 1 ? "en \(dias) días, " : ""
        return previo + "a las \(e.hora ?? "")" + (e.lugar.isEmpty ? "." : ", \(e.lugar).")
    }

    static func reconciliar(_ doc: DocumentoBitacora) async {
        guard activos else { return }
        let centro = UNUserNotificationCenter.current()
        guard await centro.notificationSettings().authorizationStatus == .authorized else { return }
        // Insignia: tareas de hoy sin hacer, como la de la envoltura web.
        let pendientes = LecturaPlanificador.vista(doc).tareas.filter { !$0.hecha }.count
        try? await centro.setBadgeCount(pendientes)
        let quiero = deseados(doc)
        let ids = Set(quiero.map(\.id))
        let sobran = await centro.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(prefijo) && !ids.contains($0) }
        centro.removePendingNotificationRequests(withIdentifiers: sobran)
        for a in quiero {
            let contenido = UNMutableNotificationContent()
            contenido.title = a.titulo
            contenido.body = a.cuerpo
            contenido.sound = .default
            let disparo = UNTimeIntervalNotificationTrigger(timeInterval: max(1, a.cuando.timeIntervalSinceNow), repeats: false)
            try? await centro.add(UNNotificationRequest(identifier: a.id, content: contenido, trigger: disparo))
        }
    }
}
