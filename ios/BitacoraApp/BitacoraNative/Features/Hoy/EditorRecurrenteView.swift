import SwiftUI

// 3.5: crear o cambiar una tarea recurrente desde el iPhone (openManageRecurringTasks / editarRecurrente en
// js/planificador.js), con las dos opciones nuevas: «repetir desde que la completo» (solo cada N días) y «no amontonar
// las atrasadas». Escribe con RutinasRecurrentesOp.guardarRecurrente, que conserva lo demás de la tarea.
struct EditorRecurrente: Identifiable, Equatable {
    let id: String
    let nueva: Bool
    var texto = ""
    var ajustes = AjustesRecurrente()

    static func crear() -> EditorRecurrente {
        let ms = Int64(Date().timeIntervalSince1970 * 1000)
        return EditorRecurrente(id: "rt_\(ms)_\(UUID().uuidString.prefix(5).lowercased())", nueva: true)
    }

    init(id: String, nueva: Bool) {
        self.id = id
        self.nueva = nueva
    }

    init(_ r: RecurrenteHoy) {
        id = r.id
        nueva = false
        texto = r.texto
        ajustes = r.ajustes
    }

    // «pendiente desde el lun 24.» (la nota de la fila en el plan de la web).
    static func textoAtrasada(_ iso: String) -> String {
        guard let d = LocalDay(iso: iso) else { return "" }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "UTC")!
        guard let fecha = cal.date(from: DateComponents(year: d.year, month: d.month, day: d.day, hour: 12)) else { return "" }
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_ES")
        f.timeZone = cal.timeZone
        f.dateFormat = "EEE d"
        return "pendiente desde el \(f.string(from: fecha).replacingOccurrences(of: ".", with: ""))."
    }
}

struct EditorRecurrenteView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    let inicial: EditorRecurrente

    @State private var texto: String
    @State private var a: AjustesRecurrente
    @State private var inicio: Date
    @State private var guardando = false
    @State private var descartar = false
    @State private var error: String?
    @FocusState private var enfocado: Bool

    private static let letras = [(1, "lun"), (2, "mar"), (3, "mié"), (4, "jue"), (5, "vie"), (6, "sáb"), (0, "dom")]

    init(inicial: EditorRecurrente) {
        self.inicial = inicial
        _texto = State(initialValue: inicial.texto)
        _a = State(initialValue: inicial.ajustes)
        _inicio = State(initialValue: EditorRecurrenteView.fecha(inicial.ajustes.intervaloInicio) ?? Date())
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                    TextField("", text: $texto, prompt: Text("regar las plantas, sacar la basura...").foregroundColor(Lienzo.tintaTerciaria), axis: .vertical)
                        .font(Letra.tituloTarjeta).foregroundStyle(Lienzo.tinta)
                        .focused($enfocado)
                        .padding(.vertical, Medida.xs)
                        .accessibilityLabel("qué tarea")
                        .tarjeta(relleno: Medida.s)
                    frecuencia
                    opciones
                    if let error {
                        Text(error).font(Letra.pie).foregroundStyle(Lienzo.negativo).padding(.horizontal, Medida.xxs)
                    }
                }
                .padding(.horizontal, Medida.margen)
                .padding(.top, Medida.xs)
                .padding(.bottom, Medida.xl)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .fondoLienzo()
            .tint(Lienzo.naranja)
            .safeAreaInset(edge: .bottom) {
                Button { Task { await guardar() } } label: { Text(guardando ? "guardando." : "guardar.") }
                    .buttonStyle(.capsula(.oscuro, ancho: true))
                    .disabled(guardando || limpio.isEmpty)
                    .padding(.horizontal, Medida.margen)
                    .padding(.vertical, Medida.xs)
                    .background { Lienzo.fondo.ignoresSafeArea() }
            }
            .navigationTitle(inicial.nueva ? "nueva recurrente." : "recurrente.")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { if cambiado { descartar = true } else { cerrar() } } }
            }
            .onAppear { if inicial.nueva { enfocado = true } }
            .preguntarAlDescartar(cambiado, preguntar: $descartar) { cerrar() }
        }
        .presentationDetents([.large])
    }

    private var frecuencia: some View {
        VStack(alignment: .leading, spacing: Medida.xxs) {
            EtiquetaSeccion(texto: "cada cuánto")
            ChipsEleccion(opciones: [(valor: "diaria", titulo: "todos los días."), (valor: "semanal", titulo: "algunos días."),
                                     (valor: "mensual", titulo: "cada mes."), (valor: "intervalo", titulo: "cada n días.")],
                          elegido: $a.frecuencia.animation(Muelle.o(Muelle.expandir, reducido: sinMovimiento)))
            switch a.frecuencia {
            case "semanal":
                SeparadorFila(sangria: 0)
                HStack(spacing: 6) {
                    ForEach(Self.letras, id: \.0) { par in
                        let d = par.0
                        let on = a.diasSemana.contains(d)
                        Button {
                            if on { a.diasSemana.removeAll { $0 == d } } else { a.diasSemana.append(d) }
                            Haptica.seleccion()
                        } label: {
                            Chip(texto: par.1, tono: on ? .oscuro : .sutil)
                                .frame(minHeight: Medida.toque)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(Pulsable(escala: 0.92, haptica: false))
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                .padding(.vertical, Medida.xxs)
            case "mensual":
                SeparadorFila(sangria: 0)
                Stepper(value: $a.diaMes, in: 1...31) { rotulo("el día \(a.diaMes).") }
                    .frame(minHeight: Medida.toque)
            case "intervalo":
                SeparadorFila(sangria: 0)
                Stepper(value: $a.intervaloDias, in: 2...365) { rotulo("cada \(a.intervaloDias) días.") }
                    .frame(minHeight: Medida.toque)
                if !a.desdeCompletada {
                    SeparadorFila(sangria: 0)
                    DatePicker(selection: $inicio, displayedComponents: .date) { rotulo("a partir del.") }
                        .environment(\.locale, Locale(identifier: "es_ES"))
                        .frame(minHeight: Medida.toque)
                }
            default:
                EmptyView()
            }
        }
        .tarjeta(relleno: Medida.s)
    }

    private var opciones: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            if a.frecuencia == "intervalo" {
                opcion("repetir desde que la completo.", "la siguiente sale \(a.intervaloDias) días después del día en que la marques, no en fecha fija.",
                       $a.desdeCompletada.animation(Muelle.o(Muelle.expandir, reducido: sinMovimiento)))
                SeparadorFila(sangria: 0)
            }
            opcion("no amontonar las atrasadas.", "si un día no la haces, sigue pendiente, una sola, hasta que la marques.", $a.sinAmontonar)
        }
        .tarjeta(relleno: Medida.s)
    }

    private func opcion(_ titulo: String, _ detalle: String, _ valor: Binding<Bool>) -> some View {
        Toggle(isOn: valor) {
            VStack(alignment: .leading, spacing: 2) {
                Text(titulo).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                Text(detalle).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
            }
        }
        .toggleStyle(InterruptorCasa())
        .frame(minHeight: Medida.toque)
    }

    private func rotulo(_ texto: String) -> some View {
        Text(texto).font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
    }

    private var limpio: String { texto.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var cambiado: Bool { limpio != inicial.texto || a != inicial.ajustes }

    private static func fecha(_ iso: String?) -> Date? {
        guard let iso, let d = LocalDay(iso: iso) else { return nil }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "Europe/Madrid")!
        return cal.date(from: DateComponents(year: d.year, month: d.month, day: d.day, hour: 12))
    }

    private func guardar() async {
        guard !guardando, !limpio.isEmpty else { return }
        guardando = true
        defer { guardando = false }
        var ajustes = a
        if ajustes.frecuencia == "intervalo" && (!ajustes.desdeCompletada || ajustes.intervaloInicio == nil) {
            ajustes.intervaloInicio = CalendarioBitacora.madrid.dia(de: inicio).iso
        }
        do {
            try await c.encolar(RutinasRecurrentesOp.opGuardarRecurrente(id: inicial.id, texto: limpio, ajustes: ajustes,
                                                                       hoy: CalendarioBitacora.madrid.diaLogico(Date()).iso))
            Haptica.exito()
            cerrar()
        } catch {
            self.error = "no se pudo guardar en este iPhone."
        }
    }
}
