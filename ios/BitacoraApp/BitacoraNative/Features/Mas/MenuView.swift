import SwiftUI

// renderMobileMenu: los apartados en cuatro grupos (general, desarrollo, otros, sistema) con la visibilidad de
// `apartadosConfig`. Lo nativo se abre aquí; lo demás, en su página de la web, marcado con «web».
struct MenuMas: Sendable, Equatable {
    var grupos: [Grupo] = []
    var cuentas: [String: Int] = [:]
    var estudios = "studies"
    struct Grupo: Sendable, Equatable { let nombre: String; let apartados: [Apartado] }

    static func desde(_ doc: DocumentoBitacora, ahora: Date = Date()) -> MenuMas {
        var m = MenuMas(grupos: Apartados.visibles(doc).map { Grupo(nombre: $0.0, apartados: $0.1) })
        m.estudios = Apartados.destinoEstudios(doc)
        // mobileCuentaMenu: lo que queda por hacer hoy en plan y rutinas y los envíos en camino.
        let plan = LecturaPlanificador.vista(doc, ahora: ahora)
        m.cuentas["planner"] = plan.tareas.filter { !$0.hecha }.count + plan.recurrentes.filter { !$0.hecha }.count
        let hoy = CalendarioBitacora.madrid.diaRutinas(ahora).iso
        m.cuentas["habits"] = (((try? doc.valor(de: "habits")) ?? nil)?.lista ?? []).filter {
            $0["activo"]?.booleano != false && !Pausas.enPausa($0.objeto ?? [:], hoy) && $0["completadas"]?[hoy]?.booleano != true }.count
        m.cuentas["listas"] = VistaListas.desde(doc).pendientes
        m.cuentas["actualizaciones"] = (((try? doc.valor(de: "pedidos")) ?? nil)?.lista ?? []).filter { $0["estado"]?.texto != "entregado" }.count
        return m
    }

    // Todos los apartados visibles en el orden del menú, con «estudios» ya apuntando a su primera pestaña encendida.
    var todos: [Apartado] {
        grupos.flatMap(\.apartados).map { $0.vista == "studies" ? Apartado(vista: estudios, nombre: $0.nombre) : $0 }
    }

    // Filtro del buscador del menú: por nombre, sin tildes ni mayúsculas.
    func filtrados(_ texto: String) -> [Apartado] {
        let q = LecturaBusqueda.plegar(texto.trimmingCharacters(in: .whitespacesAndNewlines))
        guard !q.isEmpty else { return [] }
        return todos.filter { LecturaBusqueda.plegar($0.nombre).contains(q) }
    }
}

// Menú 2.0: la marca arriba, el buscador en cápsula (filtra apartados al escribir; con «buscar en todo.» lleva a la
// búsqueda global), «más usados.» en una rejilla de squircles grandes y los grupos en tarjetas blancas.
struct MasView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @State private var menu: MenuMas?
    @State private var filtro = ""
    @FocusState private var focoFiltro: Bool

    // Lo que ya es nativo: o una pestaña de la barra, o una página dentro de «más.».
    static let pestanas: [String: Pestana] = ["calendar": .calendario, "planner": .plan, "finances": .finanzas]
    static let paginas: Set<String> = ["listas", "habits", "notes", "studies", "projects", "settings", "events", "transporte", "home", "compra", "culture", "travels", "work", "goals", "links", "actualizaciones", "documents", "bandeja",
                                          // 3.1: ya nativos (antes abrían la web).
                                          "friends", "collectibles", "tags", "graph", "profesorado", "suggestions", "avisos"]

    var body: some View {
        let _ = Repintes.nota("MasView")
        ScrollViewReader { lector in
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                HStack(spacing: Medida.s) {
                    Text("menú.").font(Letra.saludo).foregroundStyle(Lienzo.tinta).kerning(-1.2).fixedSize()
                        .accessibilityAddTraits(.isHeader)
                    BuscadorCapsula(texto: $filtro, placeholder: "buscar en todo.", enfocar: $focoFiltro)
                }
                .padding(.top, Medida.s)
                .id("arriba")
                if let menu {
                    if filtro.trimmingCharacters(in: .whitespaces).isEmpty {
                        contenido(menu)
                            .transition(.opacity)
                    } else {
                        filtrado(menu)
                            .transition(.opacity)
                    }
                } else {
                    ProgressView().tint(Lienzo.tintaSecundaria).frame(maxWidth: .infinity).padding(.top, Medida.xl)
                }
            }
            .animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento), value: filtro.isEmpty)
            .padding(.horizontal, Medida.margen)
            .padding(.bottom, Medida.entreSecciones)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .onChange(of: c.subir[.mas]) { lector.scrollTo("arriba", anchor: .top) }
        }
        .fondoLienzo()
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await c.sincronizar() }
        // Toda pantalla que se abre desde el menú lleva la barra del sistema (transparente): su botón de volver, con
        // «menú» de título, y el gesto de volver desde el borde. Ocultarla quitaba las dos cosas (Documentos, 0.17).
        .navigationTitle("menú")
        .navigationDestination(for: String.self) { destino($0).huecoDeBarra().toolbar(.visible, for: .navigationBar).navigationBarTitleDisplayMode(.inline).environment(\.paginaDelMenu, true) }
        .onChange(of: c.rutaMas) { if !c.rutaMas.isEmpty { focoFiltro = false } }
        .tareaDeDatos() {
            let t0 = Medidas.ahora
            let doc = await c.documentoVisible()
            guard let nuevo = await ultimaGana({ doc.map { MenuMas.desde($0) } }) else { return }
            menu = nuevo
            await Medidas.anotar("pestaña menú (cargar)", desde: t0)
        }
    }

    // MARK: contenido

    // 3.17: cada apartado, su botón, agrupados por ámbito y con el icono de su color (mobileMenuGrupos en la web).
    @ViewBuilder private func contenido(_ menu: MenuMas) -> some View {
        ForEach(Ambito.repartir(menu.todos), id: \.ambito) { g in
            VStack(alignment: .leading, spacing: Medida.xs) {
                TituloSuave(texto: g.ambito.nombre)
                LazyVGrid(columns: Self.columnas, spacing: Medida.xs) {
                    ForEach(g.apartados) { a in
                        Button { abrir(a.vista) } label: {
                            CajaMenu(nombre: a.vista == "planner" ? "plan" : a.nombre, icono: a.vista, ambito: g.ambito, cuenta: menu.cuentas[a.vista == menu.estudios ? "studies" : a.vista] ?? 0)
                        }
                        .buttonStyle(.pulsable(0.94))
                        .accessibilityHint(esWeb(a.vista) ? "se abre en la web" : "")
                    }
                    if g.ambito == .app {
                        Button { c.rutaMas.append("estado") } label: { CajaMenu(nombre: "sincronizar", icono: "estado", ambito: .app, cuenta: 0) }.buttonStyle(.pulsable(0.94))
                        Button { c.web = Config.webURL } label: { CajaMenu(nombre: "la web", icono: "web", ambito: .app, cuenta: 0) }.buttonStyle(.pulsable(0.94))
                    }
                }
            }
            .padding(.top, Medida.l)
        }
    }
    private static let columnas = Array(repeating: GridItem(.flexible(), spacing: Medida.xs), count: 4)

    @ViewBuilder private func filtrado(_ menu: MenuMas) -> some View {
        let lista = menu.filtrados(filtro)
        TarjetaFilas {
            if lista.isEmpty {
                EstadoVacio(texto: "ningún apartado con «\(filtro)».", icono: "buscar")
            } else {
                ForEach(Array(lista.enumerated()), id: \.element.id) { n, a in
                    if n > 0 { SeparadorMenu() }
                    fila(a, cuenta: menu.cuentas[a.vista == menu.estudios ? "studies" : a.vista] ?? 0)
                }
            }
        }
        .padding(.top, Medida.m)
        NavigationLink(value: "buscar") {
            Text("buscar «\(filtro)» en todo.")
        }
        .buttonStyle(.capsula(.oscuro, ancho: true))
        .padding(.top, Medida.s)
        .accessibilityHint("busca también en eventos, tareas, notas, asignaturas y ocio")
    }

    // MARK: navegación (la de siempre: pestaña, página nativa o web)

    private func esWeb(_ vista: String) -> Bool { Self.pestanas[vista] == nil && !Self.paginas.contains(vista) }

    private func abrir(_ vista: String) {
        if let p = Self.pestanas[vista] { c.anotarUso(vista); c.pestana = p }
        else if Self.paginas.contains(vista) { c.anotarUso(vista); c.rutaMas.append(vista) }
        else { c.anotarUso(vista); c.web = Apartados.webURL(vista) }
    }

    @ViewBuilder private func fila(_ a: Apartado, cuenta: Int) -> some View {
        let inicial = a.vista
        if let p = Self.pestanas[a.vista] {
            Button { c.anotarUso(a.vista); c.pestana = p } label: { FilaMenu(nombre: a.nombre, inicial: inicial, cuenta: cuenta) }.buttonStyle(EstiloFila())
        } else if Self.paginas.contains(a.vista) {
            NavigationLink(value: a.vista) { FilaMenu(nombre: a.nombre, inicial: inicial, cuenta: cuenta) }.buttonStyle(EstiloFila())
                .simultaneousGesture(TapGesture().onEnded { c.anotarUso(a.vista) })
        } else {
            Button { c.anotarUso(a.vista); c.web = Apartados.webURL(a.vista) } label: { FilaMenu(nombre: a.nombre, inicial: inicial, cuenta: cuenta, web: true) }.buttonStyle(EstiloFila())
        }
    }

    @ViewBuilder private func destino(_ vista: String) -> some View {
        switch vista {
        case "habits": RutinasView()
        case "notes": NotasView()
        case "studies": EstudiosView()
        case "projects": ProyectosView()
        case "settings": AjustesView()
        case "events": EventosView()
        case "transporte": TransporteView()
        case "compra": DespensaView()
        case "culture": OcioView()
        case "travels": ViajesView()
        case "work": EmpleoView()
        case "goals": ObjetivosView()
        case "links": EnlacesView()
        case "actualizaciones": EnviosView()
        case "documents": DocumentosView()
        case "bandeja": BandejaView()
        case "estado": EstadoView()
        case "buscar": BuscarView(inicial: filtro)
        case "home": PanoramaView()
        case "listas": ListasView()
        case "friends": SocialView()
        case "collectibles": ColeccionablesView()
        case "tags": EtiquetasView()
        case "graph": ConexionesView()
        case "profesorado": ProfesoradoView()
        case "suggestions": SugerenciasView()
        case "avisos": AvisosView()
        default: Color.clear.onAppear { c.rutaMas = []; c.web = Apartados.webURL(vista) }
        }
    }
}

// Un apartado en la rejilla: su botón blanco con el icono del color del ámbito y el nombre debajo.
struct CajaMenu: View {
    let nombre: String
    let icono: String
    let ambito: Ambito
    let cuenta: Int

    var body: some View {
        VStack(spacing: Medida.xs) {
            Icono(id: Icono.deVista(icono)).scaleEffect(1.25).frame(width: 30, height: 30).foregroundStyle(ambito.tinta)
                .overlay(alignment: .topTrailing) { if cuenta > 0 { ContadorEsquina(cifra: cuenta, fondo: ambito.tinta).offset(x: 14, y: -6) } }
            Text(nombre).font(Letra.mini).foregroundStyle(Lienzo.tinta).lineLimit(1).minimumScaleFactor(0.72)
        }
        .padding(.horizontal, 3)
        .frame(maxWidth: .infinity, minHeight: 86)
        .background(Lienzo.tarjeta, in: RoundedRectangle(cornerRadius: Medida.radioTesela, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Medida.radioTesela, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(nombre + (cuenta > 0 ? ", \(cuenta) pendientes" : ""))
    }
}

// Cifra pequeña en un círculo, para la esquina de un apartado.
struct ContadorEsquina: View {
    let cifra: Int
    let fondo: Color
    var body: some View {
        Text("\(cifra)").font(Letra.etiqueta).monospacedDigit().foregroundStyle(Lienzo.tarjeta)
            .padding(.horizontal, 5)
            .frame(minWidth: 20, minHeight: 20)
            .background(fondo, in: Capsule())
            .accessibilityHidden(true)
    }
}

// Grupo del menú y de Ajustes: etiqueta en mayúsculas pequeñas y una tarjeta blanca con las filas.
struct GrupoMenu<Contenido: View>: View {
    let titulo: String
    @ViewBuilder var contenido: () -> Contenido

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            EtiquetaSeccion(texto: titulo.hasSuffix(".") ? String(titulo.dropLast()) : titulo)
            TarjetaFilas { contenido() }
        }
        .padding(.top, Medida.entreSecciones)
    }
}

// Filete entre filas: empieza después del icono cuadrado, como SeparadorFila, con el relleno lateral de la fila.
struct SeparadorMenu: View {
    var body: some View { SeparadorFila(sangria: Medida.rellenoTarjeta + Medida.icono + Medida.s) }
}

// Fila de apartado: FilaTarjeta con su IconoCuadrado del catálogo, «web» discreto, el recuento en un Chip naranja y la
// flecha.
struct FilaMenu: View {
    let nombre: String
    let inicial: String
    var cuenta = 0
    var web = false

    var body: some View {
        FilaTarjeta(icono: inicial, titulo: nombre + ".") {
            HStack(spacing: Medida.xs) {
                if web { Text("web").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
                if cuenta > 0 { Chip(texto: "\(cuenta)", tono: .naranja).monospacedDigit() }
                FlechaFila()
            }
        }
        .padding(.horizontal, Medida.rellenoTarjeta)
        .accessibilityHint(web ? "se abre en la web" : "")
    }
}
