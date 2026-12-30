import AVFoundation
import PDFKit
import SwiftUI
import Vision
import VisionKit
import WebKit

struct PantallaEsperando: Identifiable, Equatable {
    let codigo: String
    var id: String { codigo }
}

// La cámara del iPhone ha leído el código de la pantalla y la web ha abierto la app: solo falta elegir qué se presenta.
struct ElegirPresentacionView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let codigo: String
    @State private var lista: [Presentacion]?
    @State private var fallo = false
    @State private var elegida: Presentacion?

    var body: some View {
        if let elegida { PresentarView(presentacion: elegida, codigo: codigo) } else { eleccion }
    }

    private var eleccion: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("¿qué presentas?").font(Letra.titulo).kerning(-0.4).foregroundStyle(Lienzo.tinta).accessibilityAddTraits(.isHeader)
                        Text("la pantalla está esperando.").font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                    }
                    Spacer(minLength: Medida.s)
                    BotonRedondo(sistema: "xmark", etiqueta: "cerrar") { cerrar() }
                }
                if fallo {
                    Text("no se han podido leer tus archivos.").font(Letra.cuerpo).foregroundStyle(Lienzo.tintaSecundaria)
                    Button("otra vez.") { Task { await cargar() } }.buttonStyle(.capsula(.oscuro))
                } else if let lista, lista.isEmpty {
                    Text("aún no tienes ninguna. sube un PDF en documentos o pídesela a Claude.")
                        .font(Letra.cuerpo).foregroundStyle(Lienzo.tintaSecundaria).fixedSize(horizontal: false, vertical: true)
                } else if let lista {
                    VStack(spacing: 0) {
                        ForEach(Array(lista.enumerated()), id: \.element.id) { i, p in
                            if i > 0 { SeparadorFila() }
                            Button { Haptica.ligera(); elegida = p } label: {
                                FilaTarjeta(icono: "documentos", titulo: p.titulo, detalle: p.esPDF ? "PDF." : "presentación.") { FlechaFila() }
                            }
                            .buttonStyle(.pulsable(0.98))
                        }
                    }
                    .tarjeta(relleno: Medida.s)
                } else {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, Medida.xl)
                }
            }
            .padding(.horizontal, Medida.margen)
            .padding(.vertical, Medida.m)
        }
        .background(Lienzo.fondo.ignoresSafeArea())
        .task { await cargar() }
    }

    // presElegir: lo de la carpeta del visor y los PDF, lo más nuevo primero.
    private func cargar() async {
        fallo = false
        do {
            let s = try await c.entorno.auth.sesionValida()
            let cliente = c.entorno.cliente
            var todos: [(String, Presentacion)] = []
            for carpeta in [s.userId + "/viewer", s.userId] {
                let cuerpo = try JSONSerialization.data(withJSONObject: ["prefix": carpeta, "limit": 200, "offset": 0,
                                                                          "sortBy": ["column": "created_at", "order": "desc"]])
                let (d, estado) = try await cliente.enviar(cliente.peticion("storage/v1/object/list/documents", metodo: "POST", token: s.accessToken, cuerpo: cuerpo, tiempo: 15))
                guard estado == 200, let l = try JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { throw ErrorRed.respuestaInvalida }
                todos += l.compactMap { o in
                    guard let n = o["name"] as? String, o["id"] is String, Presentacion.vale(n) else { return nil }
                    return (o["created_at"] as? String ?? "", Presentacion(nombre: n))
                }
            }
            lista = todos.sorted { $0.0 > $1.0 }.map { $0.1 }
        } catch { fallo = lista == nil }
    }
}

// «presentar.» en el iPhone: leer el código de la pantalla (o escribirlo) y, conectado, el mando con las notas.
struct PresentarView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    let presentacion: Presentacion
    var codigo: String?
    @State private var mando: Mando?

    var body: some View {
        ZStack {
            Lienzo.fondo.ignoresSafeArea()
            if let mando { MandoView(mando: mando) { cerrar() }.transition(.opacity) }
            else { ConectarPantalla(presentacion: presentacion, elegido: conectar) { cerrar() }.transition(.opacity) }
        }
        .animation(Muelle.o(Muelle.suave, reducido: sinMovimiento), value: mando == nil)
        .onAppear { if let codigo { conectar(codigo) } }
        .onDisappear { mando?.soltar() }
    }

    private func conectar(_ codigo: String) {
        guard mando == nil else { return }
        let m = Mando(presentacion, cliente: c.entorno.cliente, auth: c.entorno.auth)
        mando = m
        m.conectar(codigo)
    }
}

private struct ConectarPantalla: View {
    let presentacion: Presentacion
    let elegido: (String) -> Void
    let cerrar: () -> Void
    @State private var codigo = ""
    @State private var leyendo = false
    @State private var aviso: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("presentar.").font(Letra.titulo).kerning(-0.4).foregroundStyle(Lienzo.tinta).accessibilityAddTraits(.isHeader)
                        Text(presentacion.titulo).font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(2)
                    }
                    Spacer(minLength: Medida.s)
                    BotonRedondo(sistema: "xmark", etiqueta: "cerrar", accion: cerrar)
                }
                (Text("en el ordenador donde vas a presentar, abre ") + Text("appbitacora.es/p").fontWeight(.semibold)
                    + Text(" y apunta aquí a su código. no hace falta entrar en tu cuenta."))
                    .font(Letra.cuerpo).foregroundStyle(Lienzo.tinta).fixedSize(horizontal: false, vertical: true)
                camara
                VStack(alignment: .leading, spacing: Medida.s) {
                    Text("o escribe el código.").font(Letra.pieFuerte).foregroundStyle(Lienzo.tintaSecundaria)
                    HStack(spacing: Medida.xs) {
                        TextField("ABCD EFGH JKLM", text: $codigo)
                            .font(Letra.mono).textInputAutocapitalization(.characters).autocorrectionDisabled()
                            .submitLabel(.go).onSubmit(escrito)
                            .padding(.horizontal, Medida.s).frame(height: Medida.alturaControl)
                            .background(Lienzo.sutil, in: RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
                            .accessibilityLabel("código de la pantalla")
                        Button("conectar.", action: escrito).buttonStyle(.capsula)
                            .disabled(codigo.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    if let aviso { Text(aviso).font(Letra.pie).foregroundStyle(Lienzo.negativo) }
                }
                .tarjeta()
            }
            .padding(.horizontal, Medida.margen)
            .padding(.vertical, Medida.m)
        }
        .scrollDismissesKeyboard(.interactively)
    }

    @ViewBuilder private var camara: some View {
        ZStack {
            RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).fill(Lienzo.sutil)
            if leyendo && CamaraISBNOcio.disponible {
                CamaraISBNOcio(activo: true, simbolos: [.qr]) { t in
                    guard leyendo, let c = CodigoPantalla.delQR(t) else { return }
                    leyendo = false
                    Haptica.exito()
                    elegido(c)
                }
                .accessibilityLabel("cámara. apunta al código de la pantalla.")
            } else if CamaraISBNOcio.compatible {
                Button("leer con la cámara.") { Haptica.ligera(); pedirCamara() }.buttonStyle(.capsula(.oscuro))
            } else {
                Text("este iPhone no puede leer códigos desde la app.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
            }
        }
        .frame(height: 260)
        .clipShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
    }

    // La primera vez, `disponible` es false hasta que se da permiso: se pide y se vuelve a mirar.
    private func pedirCamara() {
        AVCaptureDevice.requestAccess(for: .video) { ok in
            Task { @MainActor in
                if ok { leyendo = true } else { aviso = "sin permiso para la cámara. escribe el código." }
            }
        }
    }

    private func escrito() {
        guard let c = CodigoPantalla.limpiar(codigo) else {
            aviso = "el código son 12 letras y números. míralo en la pantalla."
            Haptica.error()
            return
        }
        elegido(c)
    }
}

private struct MandoView: View {
    let mando: Mando
    let cerrar: () -> Void
    @Environment(\.scenePhase) private var fase
    @State private var preguntar = false

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.m) {
            HStack {
                Button("terminar.") { if mando.lista { preguntar = true } else { cerrar() } }.buttonStyle(.capsula(.claro))
                Spacer()
                TimelineView(.periodic(from: .now, by: 1)) { t in
                    Text(Self.tiempo(mando.inicio.map { t.date.timeIntervalSince($0) } ?? 0))
                        .font(Letra.tituloTarjeta).monospacedDigit().foregroundStyle(Lienzo.tinta)
                }
                .accessibilityLabel("tiempo")
            }
            if let aviso = mando.aviso {
                Text(aviso).font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria).fixedSize(horizontal: false, vertical: true)
            }
            HStack(alignment: .firstTextBaseline) {
                Text(mando.presentacion.titulo).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta).lineLimit(1)
                Spacer(minLength: Medida.s)
                Text(cuenta).font(Letra.pie).monospacedDigit().foregroundStyle(Lienzo.tintaSecundaria)
            }
            ScrollView {
                Text(nota ?? "sin notas en esta diapositiva.")
                    .font(nota == nil ? Letra.cuerpo : Tipo.poppins(20, .regular, estilo: .title3))
                    .foregroundStyle(nota == nil ? Lienzo.tintaTerciaria : Lienzo.tinta)
                    .lineSpacing(5)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .id(mando.donde.n)
            siguiente
            botones
        }
        .padding(.horizontal, Medida.margen)
        .padding(.vertical, Medida.s)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .onChange(of: fase) { _, f in if f == .active { mando.volver() } }
        .onChange(of: mando.terminada) { _, t in if t { cerrar() } }
        .alert("¿terminar la presentación?", isPresented: $preguntar) {
            Button("seguir.", role: .cancel) {}
            Button("terminar.", role: .destructive) { mando.terminar() }
        } message: { Text("la pantalla se queda vacía.") }
    }

    private var nota: String? {
        guard mando.notas.indices.contains(mando.donde.n), !mando.notas[mando.donde.n].isEmpty else { return nil }
        return mando.notas[mando.donde.n]
    }
    private var cuenta: String {
        guard mando.total > 0, mando.preparada else { return "" }
        let p = mando.pasos.indices.contains(mando.donde.n) ? mando.pasos[mando.donde.n] : 0
        return "\(mando.donde.n + 1) de \(mando.total)" + (p > 0 ? ", paso \(mando.donde.paso) de \(p)" : "")
    }

    private var siguiente: some View {
        HStack(spacing: Medida.s) {
            Text(mando.esUltima ? "es la última." : "siguiente.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
            Spacer(minLength: 0)
            ZStack {
                PaginaInterna(web: mando.web)
                if let pdf = mando.pdf, let p = pdf.page(at: mando.siguiente.n) {
                    Image(uiImage: p.thumbnail(of: CGSize(width: 480, height: 270), for: .cropBox)).resizable().scaledToFit()
                }
            }
            .frame(width: 176, height: 99)
            .background(Lienzo.sutil)
            .clipShape(RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
            .opacity(mando.preparada ? 1 : 0.4)
        }
        // En una página cualquiera no hay «siguiente» que enseñar, pero la página interna lleva el canal: no se quita.
        .opacity(mando.diapositivas ? 1 : 0.02)
        .accessibilityHidden(!mando.diapositivas)
    }

    private var botones: some View {
        HStack(spacing: Medida.xs) {
            BotonRedondo(sistema: "chevron.left", tono: .sutil, tamano: 64, etiqueta: "diapositiva anterior") { mando.pulsar(-1) }
            Button("negro.") { mando.alternarNegro() }
                .buttonStyle(.capsula(mando.negro ? .oscuro : .claro))
                .accessibilityValue(mando.negro ? "pantalla en negro" : "")
            Button { mando.pulsar(1) } label: {
                Text("siguiente.").font(Letra.tituloTarjeta).foregroundStyle(Lienzo.sobreOscuro)
                    .frame(maxWidth: .infinity, minHeight: 64)
                    .background(Lienzo.oscuro, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.pulsable(0.97))
        }
        .disabled(!mando.lista)
        .opacity(mando.lista ? 1 : 0.4)
    }

    static func tiempo(_ s: TimeInterval) -> String {
        let t = max(0, Int(s))
        return "\(t / 60):" + String(format: "%02d", t % 60)
    }
}

private struct PaginaInterna: UIViewRepresentable {
    let web: WKWebView
    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ v: WKWebView, context: Context) {}
}
