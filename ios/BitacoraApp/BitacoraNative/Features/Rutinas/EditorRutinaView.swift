import SwiftUI

// 3.5: crear o cambiar una rutina desde el iPhone (openRutina en js/planificador.js): qué, cuándo más o menos y cómo se
// marca (hecha o no, o con un número al día y su unidad). La frecuencia y los pasos se siguen cambiando en la web; aquí se
// conservan tal cual (RutinasRecurrentesOp.guardarRutina solo toca lo del formulario).
struct EditorRutina: Identifiable, Equatable {
    let id: String
    let nueva: Bool
    var texto = ""
    var momento: MomentoRutina = .cuandoSea
    var objetivo = 0
    var unidad = ""

    static func crear() -> EditorRutina {
        let ms = Int64(Date().timeIntervalSince1970 * 1000)
        return EditorRutina(id: "habit_\(ms)_\(UUID().uuidString.prefix(5).lowercased())", nueva: true)
    }

    init(id: String, nueva: Bool) {
        self.id = id
        self.nueva = nueva
    }

    init(_ r: RutinaHoy) {
        id = r.id
        nueva = false
        texto = r.texto
        momento = r.momento
        objetivo = r.objetivo
        unidad = r.unidad
    }
}

struct EditorRutinaView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    let inicial: EditorRutina

    @State private var texto: String
    @State private var momento: MomentoRutina
    @State private var conNumero: Bool
    @State private var objetivo: String
    @State private var unidad: String
    @State private var guardando = false
    @State private var descartar = false
    @State private var error: String?
    @FocusState private var enfocado: Bool

    init(inicial: EditorRutina) {
        self.inicial = inicial
        _texto = State(initialValue: inicial.texto)
        _momento = State(initialValue: inicial.momento)
        _conNumero = State(initialValue: inicial.objetivo > 0)
        _objetivo = State(initialValue: inicial.objetivo > 0 ? String(inicial.objetivo) : "8")
        _unidad = State(initialValue: inicial.unidad)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                    TextField("", text: $texto, prompt: Text("beber agua, leer, estirar...").foregroundColor(Lienzo.tintaTerciaria), axis: .vertical)
                        .font(Letra.tituloTarjeta).foregroundStyle(Lienzo.tinta)
                        .focused($enfocado)
                        .padding(.vertical, Medida.xs)
                        .accessibilityLabel("qué rutina")
                        .tarjeta(relleno: Medida.s)
                    VStack(alignment: .leading, spacing: Medida.xxs) {
                        EtiquetaSeccion(texto: "cuándo, más o menos")
                        ChipsEleccion(opciones: MomentoRutina.allCases.map { (valor: $0, titulo: $0.titulo.replacingOccurrences(of: "por la ", with: "")) },
                                      elegido: $momento)
                    }
                    .tarjeta(relleno: Medida.s)
                    contador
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
                    .disabled(guardando || limpio.isEmpty || (conNumero && numero < 2))
                    .padding(.horizontal, Medida.margen)
                    .padding(.vertical, Medida.xs)
                    .background { Lienzo.fondo.ignoresSafeArea() }
            }
            .navigationTitle(inicial.nueva ? "nueva rutina." : "rutina.")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { if cambiado { descartar = true } else { cerrar() } } }
            }
            .onAppear { if inicial.nueva { enfocado = true } }
            .preguntarAlDescartar(cambiado, preguntar: $descartar) { cerrar() }
        }
        .presentationDetents([.medium, .large])
    }

    private var contador: some View {
        VStack(alignment: .leading, spacing: Medida.xxs) {
            EtiquetaSeccion(texto: "cómo se marca")
            ChipsEleccion(opciones: [(valor: false, titulo: "hecha o no."), (valor: true, titulo: "con un número.")],
                          elegido: $conNumero.animation(Muelle.o(Muelle.expandir, reducido: sinMovimiento)))
            if conNumero {
                SeparadorFila(sangria: 0)
                HStack(spacing: Medida.s) {
                    TextField("", text: $objetivo, prompt: Text("8").foregroundColor(Lienzo.tintaTerciaria))
                        .keyboardType(.numberPad)
                        .font(Letra.numero).foregroundStyle(Lienzo.tinta)
                        .frame(width: 64)
                        .accessibilityLabel("objetivo de cada día")
                    TextField("", text: $unidad, prompt: Text("vasos, minutos, páginas...").foregroundColor(Lienzo.tintaTerciaria))
                        .font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
                        .accessibilityLabel("unidad")
                }
                .frame(minHeight: Medida.toque)
                Text("cada toque suma uno; mantén pulsado para corregir o poner el valor. cuenta como hecha al llegar.")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                    .transition(.opacity)
            }
        }
        .tarjeta(relleno: Medida.s)
    }

    private var limpio: String { texto.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var numero: Int { Int(objetivo.trimmingCharacters(in: .whitespaces)) ?? 0 }

    private var cambiado: Bool {
        limpio != inicial.texto || momento != inicial.momento || (conNumero ? numero : 0) != inicial.objetivo
            || (conNumero && unidad.trimmingCharacters(in: .whitespacesAndNewlines) != inicial.unidad)
    }

    private func guardar() async {
        guard !guardando, !limpio.isEmpty else { return }
        guardando = true
        defer { guardando = false }
        do {
            try await c.encolar(RutinasRecurrentesOp.opGuardarRutina(id: inicial.id, texto: limpio, momento: momento.rawValue,
                                                                   objetivo: conNumero ? numero : 0, unidad: conNumero ? unidad : ""))
            Haptica.exito()
            cerrar()
        } catch {
            self.error = "no se pudo guardar en este iPhone."
        }
    }
}

// Poner el valor de hoy de una rutina con contador (openRutinaCuenta en js/planificador.js).
struct CuentaRutinaHoja: View {
    @Environment(\.dismiss) private var cerrar
    let rutina: RutinaHoy
    let poner: (Int) -> Void
    @State private var valor: Int

    init(rutina: RutinaHoy, poner: @escaping (Int) -> Void) {
        self.rutina = rutina
        self.poner = poner
        _valor = State(initialValue: rutina.cuenta)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: Medida.l) {
                Text("hoy, de \(rutina.objetivo)\(rutina.unidad.isEmpty ? "" : " " + rutina.unidad).")
                    .font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                HStack(spacing: Medida.l) {
                    BotonRedondo(sistema: "minus", tono: .blanco, tamano: Medida.toque + 8, etiqueta: "uno menos") { valor = max(0, valor - 1) }
                    Text("\(valor)").font(Letra.numeroGrande).foregroundStyle(Lienzo.tinta)
                        .contentTransition(.numericText())
                        .frame(minWidth: 80)
                        .accessibilityLabel("\(valor)")
                    BotonRedondo(sistema: "plus", tono: .oscuro, tamano: Medida.toque + 8, etiqueta: "uno más") { valor += 1 }
                }
                Button("guardar.") { poner(valor); cerrar() }
                    .buttonStyle(.capsula(.oscuro, ancho: true))
            }
            .padding(.horizontal, Medida.margen)
            .padding(.top, Medida.m)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .fondoLienzo()
            .navigationTitle(rutina.texto.lowercased() + ".")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { cerrar() } } }
        }
        .presentationDetents([.height(300)])
    }
}
