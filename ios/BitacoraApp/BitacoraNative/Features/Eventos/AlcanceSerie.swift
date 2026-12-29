import SwiftUI

// openSerieElegir (js/entradas.js): un evento que se repite pregunta antes si es solo ese día o toda la serie. «Solo ese
// día» lo saca de la serie y lo guarda como un evento suelto.
struct EleccionSerie: Equatable {
    let evento: EventoDia
    let dia: LocalDay
    let borrar: Bool
}

extension View {
    func elegirSerie(_ eleccion: Binding<EleccionSerie?>, alBorrar: @escaping () -> Void = {}) -> some View {
        modifier(ElegirSerie(eleccion: eleccion, alBorrar: alBorrar))
    }
}

private struct ElegirSerie: ViewModifier {
    @Environment(AppCoordinator.self) private var c
    @Binding var eleccion: EleccionSerie?
    let alBorrar: () -> Void

    func body(content: Content) -> some View {
        content.confirmationDialog(titulo, isPresented: Binding(get: { eleccion != nil }, set: { if !$0 { eleccion = nil } }),
                                   titleVisibility: .visible, presenting: eleccion) { e in
            Button("solo el \(FichaEventoView.fecha(e.dia)).", role: e.borrar ? .destructive : nil) { hacer(e, soloDia: true) }
            Button(e.borrar ? "toda la serie, también lo pasado." : "toda la serie.", role: e.borrar ? .destructive : nil) { hacer(e, soloDia: false) }
            Button("cancelar.", role: .cancel) {}
        }
    }

    private var titulo: String {
        guard let e = eleccion else { return "" }
        return "«\(e.evento.titulo)» se repite \(e.evento.repeticion). ¿qué quieres \(e.borrar ? "borrar" : "cambiar")?"
    }

    private func hacer(_ e: EleccionSerie, soloDia: Bool) {
        guard let serie = e.evento.serie else { return }
        Task { @MainActor in
            if e.borrar {
                let op = soloDia ? SeriesOp.opSoltar(serie: serie, dia: e.dia) : SeriesOp.opBorrar(serie: serie)
                if await c.guardar(op, fallo: "no se pudo borrar en este iPhone.") { Haptica.exito(); alBorrar() }
            } else {
                // El editor sustituye a la ficha: si se pide mientras el diálogo se está yendo, iOS no lo presenta.
                try? await Task.sleep(for: .milliseconds(350))
                c.modal = .evento(EditorEvento(id: soloDia ? OperacionBitacora.nuevoIdEntrada() : serie, nuevo: false,
                                               fecha: soloDia ? e.dia : e.evento.primero ?? e.dia, hora: e.evento.hora, titulo: e.evento.titulo,
                                               lugar: e.evento.lugar, notas: e.evento.notas, sueltoDe: soloDia ? serie : nil))
            }
        }
    }
}
