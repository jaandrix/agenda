import SwiftUI

// «cerrar con llave.» (openCartaLlave en js/bajo-demanda/carta.js): hasta un día o hasta que pase algo.
struct HojaCerrarCarta: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let id: String
    @State private var motivos: [CartaOp.Motivo] = []
    @State private var motivo = ""          // vacío: un día concreto
    @State private var dia = Self.manana
    @State private var guardando = false

    private static var manana: Date { Date().addingTimeInterval(86_400) }

    var body: some View {
        NavigationStack {
            FormCasa {
                Section {
                    Picker("se abre.", selection: $motivo) {
                        Text("un día concreto.").tag("")
                        ForEach(motivos) { Text($0.frase + ".").tag($0.id) }
                    }
                    .pickerStyle(.menu)
                    if motivo.isEmpty {
                        DatePicker("el día.", selection: $dia, in: Self.manana..., displayedComponents: .date)
                            .environment(\.locale, Locale(identifier: "es_ES"))
                    }
                } footer: {
                    Text("no podrás leerla ni cambiarla hasta entonces, salvo que decidas abrirla antes. no es un cifrado ni lleva contraseña: el texto sigue en tus datos y sale en tu copia de seguridad.")
                }
            }
            .font(Letra.cuerpo)
            .scrollContentBackground(.hidden)
            .background(Lienzo.fondo)
            .navigationTitle("cerrar con llave.")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { cerrar() } }
                ToolbarItem(placement: .confirmationAction) { Button("cerrarla.") { enviar() }.disabled(guardando) }
            }
            .task { if let doc = await c.documentoVisible() { motivos = CartaOp.motivos(doc) } }
        }
        .presentationDetents([.medium, .large])
    }

    private func enviar() {
        guard !guardando else { return }
        guardando = true
        let elegido = motivos.first { $0.id == motivo }
        let hasta = elegido == nil ? CalendarioBitacora.madrid.dia(de: dia).iso : nil
        Task {
            let ok = await c.guardar(CartaOp.opCerrar(id: id, hasta: hasta, motivo: elegido))
            guardando = false
            if ok { Haptica.exito(); c.avisar("carta cerrada."); cerrar() }
        }
    }
}
