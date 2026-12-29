import SwiftUI

// Acceso 2.0 (24-11): la b. grande sobre el degradado de portada, campos en cápsulas blancas y «entrar.» en cápsula negra.
// La lógica de entrar (AppCoordinator.entrar y sus errores) no cambia.
struct LoginView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    let aviso: String?

    @State private var email = ""
    @State private var contrasena = ""
    @State private var codigo = ""
    @State private var pideCodigo = false
    @State private var enviando = false
    @State private var error: String?
    @State private var aparecido = false
    @State private var confirmarBorrado = false
    @FocusState private var campo: Campo?

    private enum Campo { case email, contrasena, codigo }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.entreSecciones) {
                portada
                    .padding(.top, Medida.xxl * 2)

                if let aviso {
                    lineaAviso(aviso).entradaEscalonada(1)
                }
                if c.cambiosConservados > 0 {
                    conservados.entradaEscalonada(1)
                }

                if pideCodigo {
                    campoCodigo
                } else {
                VStack(spacing: Medida.xs) {
                    TextField("", text: $email, prompt: Text("correo.").foregroundColor(Lienzo.tintaTerciaria))
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($campo, equals: .email)
                        .submitLabel(.next)
                        .onSubmit { campo = .contrasena }
                        .modifier(CampoCapsulaLogin(enfocado: campo == .email))
                    SecureField("", text: $contrasena, prompt: Text("contraseña.").foregroundColor(Lienzo.tintaTerciaria))
                        .textContentType(.password)
                        .focused($campo, equals: .contrasena)
                        .submitLabel(.go)
                        .onSubmit { Task { await entrar() } }
                        .modifier(CampoCapsulaLogin(enfocado: campo == .contrasena))
                }
                .entradaEscalonada(2)
                }

                VStack(alignment: .leading, spacing: Medida.s) {
                    if let error {
                        lineaAviso(error)
                            .accessibilityAddTraits(.updatesFrequently)
                            .transition(.opacity.combined(with: .offset(y: -4)))
                    }

                    Button {
                        Task { if pideCodigo { await verificar() } else { await entrar() } }
                    } label: {
                        ZStack {
                            Text("entrar.").opacity(enviando ? 0 : 1)
                            if enviando {
                                ProgressView().tint(Lienzo.sobreOscuro).transition(.opacity)
                            }
                        }
                    }
                    .buttonStyle(.capsula(.oscuro, ancho: true))
                    .disabled(enviando || (pideCodigo ? codigo.count != 6 : email.isEmpty || contrasena.isEmpty))
                    .accessibilityLabel(enviando ? "entrando" : "entrar")

                    if pideCodigo {
                        Button("volver.") { Task { await volver() } }
                            .font(Letra.pie)
                            .foregroundStyle(Lienzo.tintaSecundaria)
                            .frame(maxWidth: .infinity, minHeight: Medida.toque)
                            .buttonStyle(.pulsable(0.96))
                            .disabled(enviando)
                    } else {
                        Link("crear una cuenta en appbitacora.es.", destination: Config.altaURL)
                            .font(Letra.pie)
                            .foregroundStyle(Lienzo.tintaSecundaria)
                            .frame(maxWidth: .infinity, minHeight: Medida.toque)
                            .buttonStyle(.pulsable(0.96))
                    }
                }
                .entradaEscalonada(3)
            }
            .padding(.horizontal, Medida.xl)
            .padding(.bottom, Medida.xl)
            .animation(Muelle.o(Muelle.suave, reducido: sinMovimiento), value: error)
            .animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento), value: enviando)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .fondoLienzo()
        .sensoryFeedback(.error, trigger: error) { _, nuevo in nuevo != nil }
        .onAppear {
            withAnimation(Muelle.o(Muelle.entrada, reducido: sinMovimiento)) { aparecido = true }
        }
    }

    // De una cuenta cuya sesión caducó. Se dice cuántos son, nunca qué son: puede estar mirando otra persona.
    private var conservados: some View {
        let n = c.cambiosConservados
        return VStack(alignment: .leading, spacing: 0) {
            lineaAviso((n == 1 ? "este iphone guarda 1 cambio sin subir. se subirá" : "este iphone guarda \(n) cambios sin subir. se subirán")
                       + " al volver a entrar con la misma cuenta. si no, se borra a los \(AlmacenLocal.diasConservada) días.")
            Button("borrar lo que no ha subido.") { confirmarBorrado = true }
                .font(Letra.pie).foregroundStyle(Lienzo.tinta)
                .frame(minHeight: Medida.toque)
                .buttonStyle(.pulsable(0.96))
                .padding(.horizontal, Medida.xxs)
        }
        .confirmationDialog("¿borrar lo que no ha subido?", isPresented: $confirmarBorrado, titleVisibility: .visible) {
            Button("borrar.", role: .destructive) { Task { await c.borrarCambiosConservados() } }
            Button("cancelar.", role: .cancel) {}
        } message: {
            Text("no se puede recuperar.")
        }
    }

    // La b. entra con un muelle (escala y fundido); el nombre y la frase la siguen.
    private var portada: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            LogoB(tamano: 76)
                .sombra(.oscura)
                .scaleEffect(aparecido || sinMovimiento ? 1 : 0.78, anchor: .bottomLeading)
                .opacity(aparecido ? 1 : 0)
            VStack(alignment: .leading, spacing: Medida.xs) {
                (Text("bitácora").foregroundColor(Lienzo.tinta) + Text(".").foregroundColor(Lienzo.naranjaProfundo))
                    .font(Letra.portada)
                    .kerning(-0.4)
                    .accessibilityLabel("bitácora")
                    .accessibilityAddTraits(.isHeader)
                Text("tu día, calendario y finanzas esenciales, también sin conexión. algunos apartados avanzados siguen en la web.")
                    .font(Letra.detalle)
                    .foregroundStyle(Lienzo.tintaSecundaria)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .entradaEscalonada(1)
        }
    }

    // Errores y avisos amables: un puntito y una línea pequeña, sin rojo a toda la frase.
    private func lineaAviso(_ texto: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
            Puntito(color: Lienzo.negativo, tamano: 6).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
            Text(texto).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, Medida.xxs)
    }

    private var campoCodigo: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            Text("escribe el código de 6 cifras que da tu app de códigos.")
                .font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                .fixedSize(horizontal: false, vertical: true)
            TextField("", text: $codigo, prompt: Text("código.").foregroundColor(Lienzo.tintaTerciaria))
                .textContentType(.oneTimeCode)
                .keyboardType(.numberPad)
                .monospacedDigit()
                .focused($campo, equals: .codigo)
                .modifier(CampoCapsulaLogin(enfocado: campo == .codigo))
                .accessibilityLabel("código de 6 cifras")
                .onChange(of: codigo) { _, nuevo in
                    let limpio = String(nuevo.filter { $0.isASCII && $0.isNumber }.prefix(6))
                    if limpio != nuevo { codigo = limpio }
                }
        }
        .onAppear { campo = .codigo }
    }

    private func volver() async {
        await c.olvidarCodigo()
        pideCodigo = false
        codigo = ""
        contrasena = ""
        error = nil
    }

    private func verificar() async {
        guard !enviando, codigo.count == 6 else { return }
        enviando = true
        error = nil
        defer { enviando = false }
        do {
            try await c.verificar(codigo: codigo)
        } catch ErrorAuth.sesionRevocada {
            await volver()
            error = "ha pasado demasiado tiempo. vuelve a poner la contraseña."
        } catch let e as ErrorAuth {
            codigo = ""
            error = e.mensaje
        } catch ErrorRed.sinConexion {
            error = "sin conexión no se puede comprobar el código."
        } catch {
            self.error = "no se pudo comprobar el código. inténtalo otra vez."
        }
    }

    private func entrar() async {
        guard !enviando, !email.isEmpty, !contrasena.isEmpty else { return }
        enviando = true
        error = nil
        defer { enviando = false }
        do {
            try await c.entrar(email: email.trimmingCharacters(in: .whitespaces), contrasena: contrasena)
            contrasena = ""
        } catch ErrorAuth.faltaCodigo {
            contrasena = ""
            codigo = ""
            pideCodigo = true
        } catch let e as ErrorAuth {
            error = e.mensaje
        } catch ErrorRed.sinConexion {
            error = "sin conexión. para entrar la primera vez hace falta red."
        } catch {
            self.error = "no se pudo entrar. inténtalo otra vez."
        }
    }
}

// Campo de acceso en cápsula blanca; con el foco, el filete se marca un poco más.
private struct CampoCapsulaLogin: ViewModifier {
    let enfocado: Bool

    func body(content: Content) -> some View {
        content
            .font(Letra.cuerpo)
            .foregroundStyle(Lienzo.tinta)
            .tint(Lienzo.naranjaProfundo)
            .padding(.horizontal, Medida.l)
            .frame(minHeight: Medida.alturaControl + Medida.xs)
            .background(Lienzo.tarjeta, in: Capsule())
            .overlay(Capsule().strokeBorder(enfocado ? Lienzo.filoFuerte : Lienzo.filo, lineWidth: enfocado ? 1.5 : 1))
            .sombra(.suave)
            .animation(Muelle.rapido, value: enfocado)
    }
}
