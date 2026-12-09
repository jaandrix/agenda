import Foundation

// 3.6, calendario «diario plegable.» (elegido por Alejandro el 09-12-2026): además de lo que ya pinta el calendario
// (eventos, cumpleaños, viajes, estudios, trabajo, pagos y tareas), cada día enseña lo que pasó en él: lo gastado e
// ingresado (financePro.transactions), las rutinas hechas (habits[].completadas) y las notas escritas ese día.
struct ExtrasDia: Sendable, Equatable {
    var gastado: Decimal = 0
    var ingresado: Decimal = 0
    var movimientos = 0
    var rutinas: [String] = []
    var notas: [Nota] = []

    struct Nota: Sendable, Equatable, Identifiable {
        let id: String
        let titulo: String
        let hora: String?
    }

    /// Cuántas filas añade al día: una de dinero (si hubo movimientos), una de rutinas y una por nota.
    var filas: Int { (movimientos > 0 ? 1 : 0) + (rutinas.isEmpty ? 0 : 1) + notas.count }
}

enum LecturaDiario {
    static func mes(_ doc: DocumentoBitacora, _ mes: YearMonth) -> [LocalDay: ExtrasDia] {
        var r: [LocalDay: ExtrasDia] = [:]
        let prefijo = mes.iso + "-"

        let pro = ((try? doc.valor(de: "financePro")) ?? nil)?.objeto ?? [:]
        for t in pro["transactions"]?.lista ?? [] {
            guard let o = t.objeto, let fecha = o["date"]?.texto, fecha.hasPrefix(prefijo),
                  let dia = LocalDay(iso: String(fecha.prefix(10))), let imp = Dinero.decimal(o["amount"]) else { continue }
            switch o["type"]?.texto {
            case "expense": r[dia, default: .init()].gastado += imp
            case "income": r[dia, default: .init()].ingresado += imp
            default: continue   // los traspasos no son gasto ni ingreso
            }
            r[dia, default: .init()].movimientos += 1
        }

        for x in ((try? doc.valor(de: "habits")) ?? nil)?.lista ?? [] {
            guard let o = x.objeto else { continue }
            let texto = (o["texto"]?.texto ?? o["name"]?.texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !texto.isEmpty else { continue }
            for (iso, v) in o["completadas"]?.objeto ?? [:] where iso.hasPrefix(prefijo) && v.booleano != false {
                guard let dia = LocalDay(iso: iso) else { continue }
                r[dia, default: .init()].rutinas.append(texto)
            }
        }

        for n in LecturaNotas.fichas(doc) where n.dia.hasPrefix(prefijo) {
            guard let dia = LocalDay(iso: n.dia) else { continue }
            let titulo = n.titulo.isEmpty ? n.extracto : n.titulo
            r[dia, default: .init()].notas.append(.init(id: n.id, titulo: titulo, hora: n.hora))
        }
        for k in r.keys {
            r[k]?.rutinas.sort()
            r[k]?.notas.sort { ($0.hora ?? "") < ($1.hora ?? "") }
        }
        return r
    }
}
