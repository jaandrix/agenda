import SwiftUI
import UIKit

@main
struct BitacoraNativeApp: App {
    @UIApplicationDelegateAdaptor(DelegadoApp.self) private var delegado
    @State private var coordinador = AppCoordinator(entorno: DemoPortada.activa ? DemoPortada.entorno() : .real())
    @Environment(\.scenePhase) private var fase
    @AppStorage(Apariencia.clave) private var apariencia = Apariencia.sistema.rawValue

    // Los títulos de navegación y las pestañas los dibuja UIKit, que no ve el `.font` de SwiftUI: sin esto salían
    // con la letra del sistema aunque Poppins estuviera cargada.
    init() {
        Medidas.abrirApp()
        ClavesAjustes.pasarAGuiones()
        UserDefaults.standard.removeObject(forKey: "bitacora.glass")
        func poppins(_ nombre: String, _ tamano: CGFloat, _ estilo: UIFont.TextStyle) -> UIFont {
            UIFontMetrics(forTextStyle: estilo).scaledFont(for: UIFont(name: nombre, size: tamano) ?? .systemFont(ofSize: tamano))
        }
        // Colores del tema resueltos al pintar (0.22): la barra con fondo era el material translúcido del sistema
        // (desenfoque y gris iOS en todos los temas); ahora es opaca, del fondo del tema, con un filete del tema.
        func delTema(_ f: @escaping (TemaTokens) -> UIColor) -> UIColor {
            UIColor { t in f(TemaTokens.de(TemaActivo.elegido, sistemaOscuro: t.userInterfaceStyle == .dark)) }
        }
        let tinta = delTema { UIColor(rgb: $0.texto) }
        let barra = UINavigationBarAppearance()
        barra.configureWithTransparentBackground()
        barra.largeTitleTextAttributes = [.font: poppins("Poppins-Bold", 26, .largeTitle), .foregroundColor: delTema { UIColor(rgb: $0.titulo ?? $0.texto) }]
        barra.titleTextAttributes = [.font: poppins("Poppins-SemiBold", 15, .headline), .foregroundColor: tinta]
        let conFondo = UINavigationBarAppearance()
        conFondo.configureWithOpaqueBackground()
        conFondo.backgroundColor = delTema { UIColor(rgb: $0.fondo) }
        // 3.8.4: sin filete bajo la barra (separaba el botón de volver del título).
        conFondo.shadowColor = .clear
        conFondo.largeTitleTextAttributes = barra.largeTitleTextAttributes
        conFondo.titleTextAttributes = barra.titleTextAttributes
        let boton = UIBarButtonItemAppearance()
        boton.normal.titleTextAttributes = [.font: poppins("Poppins-Medium", 15, .body)]
        conFondo.buttonAppearance = boton
        barra.buttonAppearance = boton
        UINavigationBar.appearance().scrollEdgeAppearance = barra
        UINavigationBar.appearance().standardAppearance = conFondo
        UINavigationBar.appearance().compactAppearance = conFondo
        let pestanas = UITabBarAppearance()
        pestanas.configureWithOpaqueBackground()
        pestanas.backgroundColor = delTema { UIColor(rgb: $0.barra ?? $0.superficie) }
        let pie = [NSAttributedString.Key.font: poppins("Poppins-Medium", 10, .caption2)]
        for estilo in [pestanas.stackedLayoutAppearance, pestanas.inlineLayoutAppearance, pestanas.compactInlineLayoutAppearance] {
            estilo.normal.titleTextAttributes = pie
            estilo.selected.titleTextAttributes = pie
        }
        UITabBar.appearance().standardAppearance = pestanas
        UITabBar.appearance().scrollEdgeAppearance = pestanas
        // Los segmentos (tipo de movimiento, de categoría...) eran grises de iOS: superficie elegida y tinta del tema.
        let segmento = UISegmentedControl.appearance()
        segmento.selectedSegmentTintColor = delTema { UIColor(rgb: $0.superficie) }
        segmento.backgroundColor = delTema { UIColor(rgb: $0.texto, alfa: $0.oscuro ? 0.1 : 0.07) }
        segmento.setTitleTextAttributes([.font: poppins("Poppins-Medium", 13, .footnote), .foregroundColor: delTema { UIColor(rgb: $0.secundario) }], for: .normal)
        segmento.setTitleTextAttributes([.font: poppins("Poppins-SemiBold", 13, .footnote), .foregroundColor: tinta], for: .selected)
        TecladoGlobal.instalar()
    }

    var body: some Scene {
        WindowGroup {
            if PruebaCarruselView.activa {
                PruebaCarruselView()
            } else {
                RaizView()
                    .id("\(coordinador.tema.rawValue)-\(coordinador.letra.rawValue)-\(apariencia)")
                    .environment(coordinador)
                    .preferredColorScheme(coordinador.tema.esquema)
                    .tint(Paleta.acento)
                    .onOpenURL { coordinador.recibirURL($0) }
                    .task {
                        VigiaFrenazos.compartido.empezar(laboratorio: ProcessInfo.processInfo.environment["BITACORA_SALIDA"] != nil)
                        MedidorDesplazar.compartido.empezar()
                        await coordinador.arrancar()
                        if DemoPortada.activa, let p = DemoPortada.pestana { coordinador.pestana = p }
                        if DemoPortada.activa { await DemoPortada.atenderOrdenes(coordinador) }
                    }
            }
        }
        .onChange(of: fase) { _, nueva in coordinador.cambioDeFase(nueva) }
    }
}

struct RaizView: View {
    @Environment(AppCoordinator.self) private var c

    var body: some View {
        // Fuera del ZStack: se puede cerrar sesión desde Ajustes y desde el bloqueo, y la pregunta es la misma.
        contenido.alert("¿salir sin subir tus cambios?", isPresented: Binding(get: { c.cambiosAlSalir != nil }, set: { if !$0 { c.cambiosAlSalir = nil } }),
                        presenting: c.cambiosAlSalir) { _ in
            Button("seguir con la sesión.", role: .cancel) {}
            Button("salir y perderlos.", role: .destructive) { Task { await c.salir() } }
        } message: { n in
            Text(n == 1 ? "hay 1 cambio que no ha llegado a la nube. si sales ahora, se pierde."
                 : "hay \(n) cambios que no han llegado a la nube. si sales ahora, se pierden.")
        }
    }

    private var contenido: some View {
        ZStack {
            Paleta.fondo.ignoresSafeArea()
            switch c.fase {
            case .arrancando:
                Marca()
            case .sinSesion(let aviso):
                LoginView(aviso: aviso)
            case .lista:
                PrincipalView()
            }
            if c.fase == .lista && c.bloqueada {
                BloqueoView().transition(.opacity)
            } else if c.velo {
                Marca().frame(maxWidth: .infinity, maxHeight: .infinity).background(Paleta.fondo).ignoresSafeArea()
            }
        }
    }
}

struct Marca: View {
    var body: some View {
        (Text("bitácora").foregroundColor(Paleta.texto) + Text(".").foregroundColor(Paleta.marca))
            .font(Tipo.titulo)
            .accessibilityLabel("bitácora")
            .accessibilityAddTraits(.isHeader)
    }
}

// Armazón: las pantallas siguen vivas en PantallasPestanas (conservan su estado y su scroll) y la barra del sistema se cambia
// por la de la PWA. Cambiar de pestaña es inmediato, sin desplazamiento lateral. Ajustes vive en «más.».
struct PrincipalView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @State private var masUsados: [Apartado]?
    // 3.8: la primera vez que se nota que «menú.» se usa a toques (tres), un aviso explica la pulsación larga. Sale una
    // sola vez: al cerrarlo, o en cuanto se mantiene pulsado «menú.», queda visto para siempre.
    @AppStorage("bitacora-pistaMasUsadosVista") private var pistaVista = false
    @AppStorage("bitacora-toquesMenu") private var toquesMenu = 0
    @State private var verPista = false
    @Environment(\.scenePhase) private var fase
    @State private var teclado = false
    // 3.8.3 (vídeo de Alejandro, parpadeos de «apuntar.»): lo de detrás no sigue al teclado mientras el modal está abierto
    // ni mientras su teclado baja al cerrarlo (antes la pantalla subía y bajaba detrás del modal): `c.fondoQuieto`.
    // 3.1: el borde de abajo sin teclado. Con el teclado fuera, el GeometryReader lo cuenta como zona segura y la barra
    // daba un salto al cerrarse «apuntar.».
    @State private var abajoReposo: CGFloat = 0

    // 3.3 (petición de Alejandro): la barra es fija, inicio, plan y calendario, y el menú con el resto. Antes el tercer
    // hueco cambiaba entre calendario y finanzas según el último abierto.
    static func pestanas() -> [BarraBitacora.Pestana] {
        [.init(id: "inicio", titulo: "inicio", icono: "inicio"),
         .init(id: "plan", titulo: "plan", icono: "plan"),
         .init(id: "calendario", titulo: "calendario", icono: "calendario"),
         .init(id: "mas", titulo: "menú", icono: "menu")]
    }
    private static let porId: [String: Pestana] = ["inicio": .inicio, "plan": .plan, "calendario": .calendario, "finanzas": .finanzas, "mas": .mas]

    var body: some View {
        let _ = Repintes.nota("PrincipalView")
        @Bindable var c = c
        // 2.0: la barra flota encima del contenido (no lo empuja) y se separa del borde de abajo. Cada pantalla reserva
        // abajo lo que ocupa (safeAreaInset en cada NavigationStack), así su último elemento sube por encima de ella.
        GeometryReader { g in
            let abajo = g.safeAreaInsets.bottom < 120 ? g.safeAreaInsets.bottom : abajoReposo
            let margen = max(Medida.separacionInferior, abajo - 16)
            let reserva = teclado ? 0 : max(0, margen + Medida.alturaBarra + 12 - abajo)
            ZStack(alignment: .bottom) {
                // 3.1 (vídeo de Alejandro, «no nace bien»): con «apuntar.» abierto, lo de detrás no reacciona al teclado.
                // Antes, al salir el teclado, todas las pestañas se recolocaban a mitad de la animación del modal.
                pantallas(reserva: reserva, ancho: g.size.width)
                if !teclado {
                    // El marco flexible es lo que llega al borde de abajo: una vista de alto fijo se quedaba en la zona segura.
                    MarDeInicio(ancho: g.size.width)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                        .ignoresSafeArea(.all, edges: .bottom)
                    barra
                        // Se funde al tocar el +: si no, se veía a través del modal mientras nacía.
                        .opacity(apuntarActual != nil ? 0 : 1)
                        .animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento), value: apuntarActual != nil)
                        .padding(.bottom, margen)
                        .background { FondoBarra() }
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                        .ignoresSafeArea(.all, edges: .bottom)
                        .transition(.offset(y: 120).combined(with: .opacity))
                }
            }
            .animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento), value: teclado)
            .onAppear { if g.safeAreaInsets.bottom < 120 { abajoReposo = g.safeAreaInsets.bottom } }
            .onChange(of: g.safeAreaInsets.bottom) { _, nuevo in if nuevo < 120 { abajoReposo = nuevo } }
        }
        // «apuntar.» ya no es una hoja: es el modal flotante oscuro, que sube con el teclado.
        .capaFlotante(presentado: apuntarActual != nil, cerrar: { c.modal = nil }) {
            if let a = apuntarActual { ApuntarView(inicial: a).id(a.id) }
        }
        // Con el teclado abierto la barra se va (en todas las pantallas): si no, quedaba encima del teclado y tapaba el campo.
        // Con «apuntar.» abierto la barra ya está fundida y el teclado es del modal: no se toca nada más.
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            masUsados = nil
            if apuntarActual == nil { teclado = true } else { c.fondoFijo = true }
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in teclado = false }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardDidHideNotification)) { _ in
            if apuntarActual == nil { c.fondoFijo = false }
        }
        .onChange(of: apuntarActual != nil) { _, abierto in
            if abierto { c.fondoFijo = true }
            else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { if apuntarActual == nil { c.fondoFijo = false } } }
        }
        .overlayPreferenceValue(AnclaMenuKey.self) { ancla in
            GeometryReader { g in
                if verPista && masUsados == nil {
                    let rect = ancla.map { g[$0] }
                    ZStack(alignment: .bottom) {
                        Lienzo.velo.ignoresSafeArea().onTapGesture { cerrarPista() }
                            .accessibilityHidden(true)
                            .transition(.opacity)
                        let ancho: CGFloat = min(264, g.size.width - 32)
                        let centroX = rect?.midX ?? (g.size.width - 46)
                        let x = min(max(16 + ancho / 2, centroX), g.size.width - 16 - ancho / 2)
                        let abajo = g.size.height - (rect?.minY ?? (g.size.height - BarraBitacora.altoHuecoLateral)) + 12
                        PistaMasUsados(picoCentroX: centroX - (x - ancho / 2), entendido: cerrarPista)
                            .frame(width: ancho)
                            .offset(x: x - g.size.width / 2)
                            .padding(.bottom, abajo)
                            .transition(sinMovimiento ? .opacity : .opacity.combined(with: .scale(scale: 0.92, anchor: .bottom)))
                    }
                }
                if let lista = masUsados {
                    let rect = ancla.map { g[$0] }
                    ZStack(alignment: .bottom) {
                        Color.black.opacity(0.001).ignoresSafeArea().onTapGesture { masUsados = nil }
                            .accessibilityHidden(true)
                        let ancho: CGFloat = min(236, g.size.width - 20)  // 3.7: lista vertical, columna estrecha
                        let centroX = rect?.midX ?? (g.size.width - 46)
                        let x = min(max(10 + ancho / 2, centroX), g.size.width - 10 - ancho / 2)
                        let abajo = g.size.height - (rect?.minY ?? (g.size.height - BarraBitacora.altoHuecoLateral)) + 8
                        let pico = centroX - (x - ancho / 2)
                        SelectorMasUsados(apartados: lista, picoCentroX: pico) { v in
                            masUsados = nil
                            c.abrirApartado(v)
                        } cerrar: { masUsados = nil }
                        .frame(width: ancho)
                        .offset(x: x - g.size.width / 2)
                        .padding(.bottom, abajo)
                        // Nace del botón: escala 0,78 → 1 anclada al pico que apunta a «menú.».
                        .transition(sinMovimiento ? .opacity : .opacity.combined(with: .scale(scale: 0.78, anchor: UnitPoint(x: min(max(pico / ancho, 0), 1), y: 1))))
                    }
                }
            }
        }
        .animation(sinMovimiento ? .easeOut(duration: 0.16) : .spring(response: 0.27, dampingFraction: 0.8), value: masUsados?.map(\.vista).joined())
        .sensoryFeedback(.success, trigger: masUsados != nil) { _, abierto in abierto }
        .onChange(of: c.modal) { _, m in if m != nil { masUsados = nil; if verPista { cerrarPista() } } else { c.hojaCerrada() } }
        .onChange(of: fase) { _, f in if f != .active { masUsados = nil } }
        .onChange(of: c.pestana) { masUsados = nil }
        .onChange(of: c.rutaMas) { masUsados = nil }
        .background(Paleta.fondo.ignoresSafeArea())
        .onChange(of: c.pestana) { _, p in
            Medidas.cambioDePestana(p)
        }
        .fullScreenCover(item: Binding(get: { c.web.map(PaginaWeb.init) }, set: { c.web = $0?.url })) { NavegadorWeb(url: $0.url).ignoresSafeArea() }
        .fullScreenCover(item: $c.pantalla) { ElegirPresentacionView(codigo: $0.codigo).environment(c) }
        .hoja(item: hojaModal) { m in
            // Las hojas son las del sistema (detents, arrastrar para cerrar) con el fondo, la tinta y la letra de Bitácora.
            Group {
                switch m {
                case .apuntar: EmptyView()   // va en la capa flotante
                case .tarea(let t): EditorTareaView(inicial: t)
                case .evento(let e): EditorEventoView(inicial: e)
                case .movimiento(let id, let tipo, let cuenta): EditorMovimientoView(id: id, tipoInicial: tipo, cuentaInicial: cuenta)
                case .editarMovimiento(let m): EditorMovimientoView(id: m.id, tipoInicial: m.tipo, existente: m)
                case .ficha(let e, let d): FichaEventoView(evento: e, dia: d)
                case .tiempo: TiempoView()
                }
            }
        }
    }

    private func pantallas(reserva: CGFloat, ancho: CGFloat) -> some View {
        PantallasPestanas(reserva: reserva, ancho: ancho)
    }

    private var barra: some View {
        // Finanzas ya no tiene hueco propio: se abre desde el menú, así que es «menú» lo que se ve encendido.
        BarraFlotante(pestanas: Self.pestanas().map { .init(id: $0.id, titulo: $0.titulo, icono: $0.icono) },
                      activa: c.pestana == .finanzas ? "mas" : (Self.porId.first(where: { $0.value == c.pestana })?.key ?? "inicio"),
                      elegir: { id in
                          masUsados = nil
                          if let p = Self.porId[id] { c.tocarPestana(p) }
                          if id == "mas" { contarToqueMenu() }
                      },
                      apuntar: {
                          masUsados = nil
                          c.abrirApuntar()
                      },
                      mantener: { id in
                          if id == "mas" { cerrarPista(); Task { await abrirMasUsados() } }
                      })
    }

    private func contarToqueMenu() {
        guard !pistaVista, !verPista else { return }
        toquesMenu += 1
        guard toquesMenu >= 3 else { return }
        // Tras el cambio de pestaña, para que el aviso no nazca a la vez que la pantalla del menú.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            guard !pistaVista, c.modal == nil, !teclado else { return }
            withAnimation(Muelle.o(.easeOut(duration: 0.22), reducido: sinMovimiento)) { verPista = true }
        }
    }

    private func cerrarPista() {
        pistaVista = true
        guard verPista else { return }
        withAnimation(Muelle.o(.easeOut(duration: 0.16), reducido: sinMovimiento)) { verPista = false }
    }

    private var apuntarActual: ApuntarInicial? {
        if case .apuntar(let a) = c.modal { return a }
        return nil
    }

    // Las hojas del sistema para todo menos «apuntar.», que va en la capa flotante.
    private var hojaModal: Binding<Modal?> {
        Binding(get: {
            if case .apuntar = c.modal { return nil }
            return c.modal
        }, set: { nuevo in
            if nuevo == nil, case .apuntar = c.modal { return }
            c.modal = nuevo
        })
    }

}

// 3.17: la barra va de lado a lado. En Inicio no tiene fondo (es el mar); en lo demás, el de las tarjetas con su filete.
private struct FondoBarra: View {
    @Environment(AppCoordinator.self) private var c
    var body: some View {
        if c.pestana != .inicio {
            Lienzo.tarjeta.overlay(alignment: .top) { Rectangle().fill(Lienzo.filo).frame(height: 1) }
        }
    }
}

// 3.8.2 (rendimiento al cambiar de pestaña): las pantallas en su propia vista. Dentro de PrincipalView se volvían a
// evaluar con cualquier cambio del armazón (modal, aviso, teclado), y el muelle sobre `pestana` animaba el entorno de
// las cinco pilas a la vez. Cambiar de pestaña es inmediato, como en la barra del sistema.
// 3.14 (barra lenta): sin TabView, que construía cada pantalla la primera vez que se tocaba (la rueda, los datos y las
// tarjetas, todo después del toque). Las pilas viven una encima de otra, se montan solas y con sus datos poco después de
// arrancar, de una en una y nunca mientras se desplaza algo, y cambiar de pestaña es enseñar la que ya está hecha.
private struct PantallasPestanas: View {
    @Environment(AppCoordinator.self) private var c
    let reserva: CGFloat
    let ancho: CGFloat
    @State private var montadas: Set<Pestana> = []

    var body: some View {
        let _ = Repintes.nota("PantallasPestanas")
        @Bindable var c = c
        ZStack {
            pila(.inicio) { NavigationStack { InicioView().huecoDeBarra() } }
            pila(.plan) { NavigationStack { PlanView().huecoDeBarra() } }
            pila(.calendario) { NavigationStack { CalendarioView().huecoDeBarra() } }
            pila(.finanzas) { NavigationStack { FinanzasView().huecoDeBarra().environment(\.paginaDelMenu, true) } }
            pila(.mas) { NavigationStack(path: $c.rutaMas) { MasView().huecoDeBarra() } }
        }
        .onChange(of: c.pestana, initial: true) { _, p in montadas.insert(p) }
        .task { await montarLasDemas() }
    }

    @ViewBuilder private func pila<V: View>(_ t: Pestana, @ViewBuilder _ contenido: () -> V) -> some View {
        let on = c.pestana == t
        if on || montadas.contains(t) {
            contenido()
                .reservaBarra(reserva)
                .environment(\.pestanaDeLaPila, t)
                .modifier(CapaPantalla(pestana: t, ancho: ancho))
                .transition(.identity)
        }
    }

    private func montarLasDemas() async {
        await Reposo.esperar(1.6)
        for p in [Pestana.mas, .plan, .calendario] where !montadas.contains(p) {
            guard !Task.isCancelled else { return }
            montadas.insert(p)
            await Reposo.esperar(0.5)
        }
        guard !montadas.contains(.finanzas), let doc = await c.documentoVisible() else { return }
        let hay = await Task.detached(priority: .utility) { Apartados.visible("finances", doc) }.value
        guard hay, !Task.isCancelled else { EnsayoApuntar.hacer(); return }
        await Reposo.esperar(0.6)
        montadas.insert(.finanzas)
        await Reposo.esperar(0.6)
        EnsayoApuntar.hacer()
    }
}

// La primera vez que se abre «apuntar.» el sistema carga lo que un campo de texto y el modal necesitan, y se notaba (hasta
// 337 ms en el iPhone). Se dibuja una vez fuera de la pantalla, sin foco ni teclado, y se tira.
@MainActor
enum EnsayoApuntar {
    private static var hecho = false

    static func hacer() {
        guard !hecho else { return }
        hecho = true
        let h = UIHostingController(rootView: ModalFlotante(titulo: "apuntar.", cerrar: {}) {
            TextField("", text: .constant("a"), axis: .vertical).lineLimit(1...5).font(Tipo.poppins(15, .regular, estilo: .body))
                .padding(Medida.m)
        })
        h.view.frame = CGRect(x: 0, y: 0, width: 390, height: 260)
        h.view.setNeedsLayout()
        h.view.layoutIfNeeded()
    }
}

// Espera `segundos` y, además, a que no haya ningún dedo desplazando: en ese modo el bucle principal no atiende a los
// temporizadores normales.
enum Reposo {
    @MainActor static func esperar(_ segundos: Double) async {
        await withCheckedContinuation { (k: CheckedContinuation<Void, Never>) in
            RunLoop.main.add(Timer(timeInterval: segundos, repeats: false) { _ in k.resume() }, forMode: .default)
        }
    }
}

extension PrincipalView {
    // Excluye inicio, plan, menú, el cuarto acceso ya visible y lo oculto; si faltan, el orden del menú.
    func abrirMasUsados() async {
        guard let doc = await c.documentoVisible() else { return }
        let menu = Apartados.visibles(doc).flatMap(\.1).map { $0.vista == "studies" ? Apartado(vista: Apartados.destinoEstudios(doc), nombre: $0.nombre) : $0 }
        let cuarta = "calendar"
        let ids = c.uso.ranking(candidatos: menu.map(\.vista), excluir: ["planner", cuarta])
        masUsados = ids.compactMap { id in menu.first { $0.vista == id } }
    }
}

extension View {
    // 3.0.1: el alto que ocupa la barra flotante viaja por el entorno y cada pantalla de la pila lo reserva con
    // `huecoDeBarra()`. Un safeAreaInset sobre el NavigationStack no llegaba a los scrolls de dentro del TabView (lo
    // último de Ajustes, del menú o del Calendario quedaba bajo la barra), y contentMargins para todo el árbol también
    // metía margen en los scrolls horizontales de alto fijo (la semana, los carruseles).
    func reservaBarra(_ alto: CGFloat) -> some View {
        environment(\.reservaBarra, alto)
    }

    /// Reserva abajo el hueco de la barra flotante. Va en la raíz de cada pestaña y en cada pantalla que se apila.
    func huecoDeBarra() -> some View { modifier(HuecoDeBarra()) }
}

extension View {
    // 3.2 (lag general): las cinco pestañas siguen vivas y cada una recalculaba su modelo con cada cambio de `revision`
    // aunque no se viera. `tareaVisible(id:)` sustituye a `.task(id:)` y en una pestaña oculta deja el trabajo para cuando
    // vuelva a verse (y solo si el id cambió mientras tanto).
    // 3.15: cuál se ve se pregunta al coordinador (`seVe`) y no viaja por el entorno: cambiar el entorno de una pila entera
    // al tocar la barra hacía que todas sus vistas se volvieran a mirar.

    /// Como `.task(id:)`, pero si la pestaña no se ve no trabaja: lo hace al volver, una vez, si `id` cambió.
    func tareaVisible<ID: Equatable>(id: ID, prioridad: TaskPriority = .userInitiated, _ trabajo: @escaping () async -> Void) -> some View {
        modifier(TareaVisible(id: id, prioridad: prioridad, trabajo: trabajo))
    }

    /// Lo de arriba, cada vez que cambian los datos (o `clave`). La pantalla no debe leer `c.revision` por su cuenta.
    func tareaDeDatos(_ clave: String = "", prioridad: TaskPriority = .userInitiated, _ trabajo: @escaping () async -> Void) -> some View {
        modifier(TareaDeDatos(clave: clave, prioridad: prioridad, trabajo: trabajo))
    }
}

private struct PestanaDeLaPilaClave: EnvironmentKey {
    static let defaultValue: Pestana? = nil
}

extension EnvironmentValues {
    /// La pestaña de la barra a la que pertenece esta pantalla (nil en hojas y lo que no cuelga de una).
    var pestanaDeLaPila: Pestana? {
        get { self[PestanaDeLaPilaClave.self] }
        set { self[PestanaDeLaPilaClave.self] = newValue }
    }
}

// 3.16 (estudio de rendimiento): la revisión de los datos se lee aquí y no en la pantalla. Si la lee la pantalla, cualquier
// cambio la vuelve a calcular entera, también oculta; así solo se vuelve a mirar esta tarea.
private struct TareaDeDatos: ViewModifier {
    let clave: String
    let prioridad: TaskPriority
    let trabajo: () async -> Void
    @Environment(AppCoordinator.self) private var c: AppCoordinator?

    func body(content: Content) -> some View {
        content.modifier(TareaVisible(id: "\(c?.revision ?? 0)-\(clave)", prioridad: prioridad, trabajo: trabajo))
    }
}

// Como `onChange(of: c.revision)`, también leída aparte.
struct AlCambiarLosDatos: View {
    let hacer: () -> Void
    @Environment(AppCoordinator.self) private var c: AppCoordinator?

    var body: some View { Color.clear.accessibilityHidden(true).onChange(of: c?.revision) { _, _ in hacer() } }
}

private struct TareaVisible<ID: Equatable>: ViewModifier {
    let id: ID
    let prioridad: TaskPriority
    let trabajo: () async -> Void
    @Environment(AppCoordinator.self) private var c: AppCoordinator?
    @Environment(\.pestanaDeLaPila) private var pestana
    @State private var hecho: ID?

    private var visible: Bool { c?.seVe(pestana) ?? true }

    func body(content: Content) -> some View {
        // Oculta, la clave se queda en lo último hecho: no se relanza nada. Al volver, si `id` cambió, se relanza. La
        // primera carga se hace aunque no se vea: es la que deja la pestaña lista antes de tocarla.
        content.task(id: visible || hecho == nil ? Optional(id) : hecho, priority: prioridad) {
            guard visible || hecho == nil, hecho != id else { return }
            let pedido = id
            await trabajo()
            if !Task.isCancelled { hecho = pedido }
        }
    }
}

private struct ReservaBarraClave: EnvironmentKey {
    static let defaultValue: CGFloat = 0
}

extension EnvironmentValues {
    var reservaBarra: CGFloat {
        get { self[ReservaBarraClave.self] }
        set { self[ReservaBarraClave.self] = newValue }
    }
}

private struct HuecoDeBarra: ViewModifier {
    @Environment(\.reservaBarra) private var alto
    @Environment(AppCoordinator.self) private var c: AppCoordinator?

    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            Color.clear.frame(height: alto).allowsHitTesting(false).accessibilityHidden(true)
        }
        .ignoresSafeArea(.keyboard, edges: c?.fondoQuieto == true ? .bottom : [])
    }
}

struct PaginaWeb: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}

// 3.8: el aviso de una vez que enseña la pulsación larga de «menú.» (aprobado por Alejandro entre cuatro maquetas).
// Tarjeta del tema con un pico hacia «menú.» y el botón negro «entendido.».
struct PistaMasUsados: View {
    let picoCentroX: CGFloat
    let entendido: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Lienzo.sutil).frame(width: 28, height: 28)
                    Circle().fill(Lienzo.tinta).frame(width: 11, height: 11)
                        .background(Circle().fill(Lienzo.naranja.opacity(0.35)).frame(width: 21, height: 21))
                }
                .accessibilityHidden(true)
                Text("mantén pulsado menú.").font(Letra.tituloTarjeta).foregroundStyle(Lienzo.tinta)
            }
            Text("y salen tus apartados más usados, desde cualquier pantalla.")
                .font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                .fixedSize(horizontal: false, vertical: true)
            Button(action: entendido) {
                Text("entendido.").font(Letra.boton).foregroundStyle(.white)
                    .padding(.horizontal, 16).frame(height: 38)
                    .background {
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(LinearGradient(colors: [Lienzo.botonModalArriba, Lienzo.botonModalAbajo], startPoint: .topLeading, endPoint: .bottomTrailing))
                            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
                    }
            }
            .buttonStyle(.pulsable(0.94))
            .padding(.top, 6)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Lienzo.tarjeta)
                .overlay(alignment: .bottomLeading) {
                    RoundedRectangle(cornerRadius: 3, style: .continuous).fill(Lienzo.tarjeta)
                        .frame(width: 16, height: 16).rotationEffect(.degrees(45))
                        .offset(x: picoCentroX - 8, y: 7)
                }
                .shadow(color: .black.opacity(0.22), radius: 22, x: 0, y: 12)
        }
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Lienzo.filo))
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .onAppear { UIAccessibility.post(notification: .announcement, argument: "consejo: mantén pulsado menú y salen tus apartados más usados.") }
    }
}
