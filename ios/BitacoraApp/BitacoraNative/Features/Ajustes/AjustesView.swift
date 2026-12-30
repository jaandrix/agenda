import SwiftUI

// Ajustes (2.0): parte de Bitácora y no un Form gris. Cabecera de cuenta con la b. (o tu foto) y el correo pequeño,
// apariencia (un solo tema, «bitácora.», y el tamaño de letra) y los grupos de la PWA (js/ajustes.js, AJUSTES_GRUPOS): apartados, avisos, conexiones, cuenta, datos y ayuda. Lo que vive
// en la fila de `bitacora` se escribe por operaciones; lo del servidor, con las mismas RPC y funciones que la web.
struct AjustesView: View {
    @Environment(AppCoordinator.self) private var c
    @State private var lectura = OperacionesAjustes.Lectura()
    @State private var foto: UIImage?
    @State private var avisosIphone = AvisosLocales.activos
    @State private var confirmarSalida = false
    @State private var confirmarOtros = false
    @State private var cerrandoOtros = false
    @State private var exportado: URL?
    @State private var exportando = false
    @AppStorage(Apariencia.clave) private var aparienciaGuardada = Apariencia.sistema.rawValue
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                Text("ajustes.").font(Letra.titulo).foregroundStyle(Lienzo.tinta).kerning(-0.4)
                    .accessibilityAddTraits(.isHeader)
                CabeceraPerfil(nombre: lectura.nombre, correo: c.sesion?.email ?? "", foto: foto, resumen: nil)
                    .padding(.top, Medida.s)
                    .entradaEscalonada(0)
                apariencia.entradaEscalonada(1)
                GrupoMenu(titulo: "apartados.") {
                    VStack(alignment: .leading, spacing: Medida.xs) {
                        Text("eres.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        OpcionesAjuste(opciones: [("estudiante", "estudiante."), ("trabajador", "trabajo."), ("ambos", "las dos.")],
                                 elegida: lectura.perfil) { p in ponerPerfil(p) }
                    }
                    .padding(Medida.rellenoTarjeta)
                    SeparadorMenu()
                    NavigationLink { AjustesApartadosView().huecoDeBarra() } label: {
                        FilaAjuste(icono: "apartados", titulo: "apartados opcionales.", detalle: "qué sale en el menú.")
                    }.buttonStyle(EstiloFila())
                }
                .entradaEscalonada(2)
                GrupoMenu(titulo: "avisos.") {
                    NavigationLink { AjustesAvisosView().huecoDeBarra() } label: {
                        FilaAjuste(icono: "avisos", titulo: "avisos automáticos.", detalle: detalleAvisos)
                    }.buttonStyle(EstiloFila())
                    SeparadorMenu()
                    FilaInterruptor(icono: "eventos", titulo: "avisos de eventos en este iphone.", detalle: "una hora antes de cada evento con hora.",
                                    activo: Binding(get: { avisosIphone }, set: { v in cambiarAvisosIphone(v) }))
                }
                .entradaEscalonada(3)
                GrupoMenu(titulo: "seguridad.") {
                    FilaInterruptor(icono: "candado", titulo: "pedir \(Biometria.nombre) al abrir.", detalle: "solo en este iphone; tu cuenta sigue con su contraseña.",
                                    activo: Binding(get: { c.bloqueoActivo }, set: { v in Task { await c.activarBloqueo(v) } }),
                                    deshabilitado: !Biometria.disponible)
                }
                .entradaEscalonada(4)
                conexiones.entradaEscalonada(5)
                cuenta.entradaEscalonada(6)
                datos.entradaEscalonada(7)
                avanzado.entradaEscalonada(8)
                ayuda.entradaEscalonada(9)
            }
            .padding(.horizontal, Medida.margen)
            .padding(.bottom, Medida.entreSecciones)
        }
        .scrollIndicators(.hidden)
        .fondoLienzo()
        // El título va en la cabecera grande; la barra solo lo lleva para el botón de volver de las páginas.
        .navigationTitle("ajustes")
        .toolbar { ToolbarItem(placement: .principal) { EmptyView() } }
        .tareaVisible(id: c.revision) { await cargarDocumento() }
        .task { await cargarRemoto() }
        .confirmationDialog("¿cerrar sesión?", isPresented: $confirmarSalida, titleVisibility: .visible) {
            Button("cerrar sesión.", role: .destructive) { Task { await c.pedirSalida() } }
            Button("cancelar.", role: .cancel) {}
        } message: {
            Text("se borra la copia de tus datos de este iphone. en la nube no cambia nada.")
        }
        .confirmationDialog("¿cerrar sesión en los demás dispositivos?", isPresented: $confirmarOtros, titleVisibility: .visible) {
            Button("cerrar en los demás.", role: .destructive) { Task { await cerrarOtrasSesiones() } }
            Button("cancelar.", role: .cancel) {}
        } message: {
            Text("tendrás que volver a entrar en los otros móviles, tablets y navegadores. este iphone sigue con la sesión abierta.")
        }
        .hoja(item: Binding(get: { exportado.map(ArchivoExportado.init) }, set: { if $0 == nil { ArchivosTemporales.borrar(exportado) }; exportado = $0?.url })) { a in
            HojaCompartir(elementos: [a.url]).presentationDetents([.medium, .large])
        }
    }

    // MARK: grupos

    // Un solo tema por ahora: el coordinador fuerza «bitácora.» (TemaElegido.unico), así que aquí solo se informa.
    // «restablecer apariencia.» vuelve a la letra normal.
    private var apariencia: some View {
        GrupoMenu(titulo: "apariencia.") {
            VStack(alignment: .leading, spacing: Medida.s) {
                HStack(spacing: Medida.s) {
                    IconoFila(id: "tema")
                    VStack(alignment: .leading, spacing: 2) {
                        Text("tema.").font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                        Text("grafito, blanco y un azul suave. claro, oscuro o como el iphone.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                    }
                }
                SelectorAparienciaVisual(elegida: Apariencia(rawValue: aparienciaGuardada) ?? .sistema) {
                    aparienciaGuardada = $0.rawValue
                }
            }
            .padding(Medida.rellenoTarjeta)
            SeparadorMenu()
            IconoAppSelector()
            SeparadorMenu()
            VStack(alignment: .leading, spacing: Medida.s) {
                HStack(spacing: Medida.s) {
                    IconoFila(id: "letra")
                    VStack(alignment: .leading, spacing: 2) {
                        Text("tamaño de letra.").font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                        Text("se suma al tamaño de ios (dynamic type).").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                    }
                }
                OpcionesAjuste(opciones: EscalaLetra.allCases.map { ($0, $0.nombre) }, elegida: c.letra) { c.ponerLetra($0) }
            }
            .padding(Medida.rellenoTarjeta)
            if c.letra != .normal {
                SeparadorMenu()
                Button {
                    Haptica.ligera()
                    c.ponerLetra(.normal)
                } label: {
                    FilaAjuste(icono: "letra", titulo: "restablecer apariencia.", detalle: "vuelve a la letra normal.") { EmptyView() }
                }
                .buttonStyle(EstiloFila())
                .transition(.opacity)
            }
        }
        .animation(Muelle.o(Muelle.suave, reducido: sinMovimiento), value: c.letra)
    }

    private var conexiones: some View {
        GrupoMenu(titulo: "conexiones.") {
            NavigationLink { AjustesConectorView().huecoDeBarra() } label: {
                FilaAjuste(icono: "conexiones", titulo: "claude y chatgpt.", detalle: "tu bitácora en tu ia.")
            }.buttonStyle(EstiloFila())
            SeparadorMenu()
            NavigationLink { AjustesAtajoView(tipo: .siri, token: lectura.siriToken).huecoDeBarra() } label: {
                FilaAjuste(icono: "voz", titulo: "siri.", detalle: lectura.siriToken == nil ? "apunta sin abrir la app." : "conectado.")
            }.buttonStyle(EstiloFila())
            SeparadorMenu()
            NavigationLink { AjustesAtajoView(tipo: .correo, token: lectura.correoToken).huecoDeBarra() } label: {
                FilaAjuste(icono: "correo", titulo: "tu correo.", detalle: lectura.correoToken == nil ? "reenvía reservas y pedidos." : "dirección creada.")
            }.buttonStyle(EstiloFila())
            SeparadorMenu()
            NavigationLink { AjustesCalendarioView(version: lectura.feedVersion).huecoDeBarra() } label: {
                FilaAjuste(icono: "calendario", titulo: "calendario en otras apps.", detalle: "google, iphone u outlook (.ics).")
            }.buttonStyle(EstiloFila())
            SeparadorMenu()
            CorreoSemanalFila()
        }
    }

    private var cuenta: some View {
        GrupoMenu(titulo: "cuenta.") {
            // 3.7 (lanzamiento en el App Store, regla 3.1.1): la app no enseña planes, precios ni enlaces para pagar.
            NavigationLink { AjustesInvitarView().huecoDeBarra() } label: {
                FilaAjuste(icono: "invitar", titulo: "invitar a un amigo.", detalle: "tu código y tu enlace.")
            }.buttonStyle(EstiloFila())
            SeparadorMenu()
            Button { confirmarSalida = true } label: {
                FilaAjuste(icono: "salir", titulo: "cerrar sesión.", detalle: c.sesion?.email) { EmptyView() }
            }.buttonStyle(EstiloFila())
            SeparadorMenu()
            Button { confirmarOtros = true } label: {
                FilaAjuste(icono: "salir", titulo: "cerrar sesión en los demás dispositivos.", detalle: "este iphone sigue dentro.") {
                    if cerrandoOtros { ProgressView().tint(Lienzo.tintaSecundaria) }
                }
            }.buttonStyle(EstiloFila()).disabled(cerrandoOtros)
            SeparadorMenu()
            NavigationLink { AjustesEliminarView(exportar: exportar).huecoDeBarra() } label: {
                FilaAjuste(icono: "borrar", titulo: "eliminar mi cuenta.", peligro: true)
            }.buttonStyle(EstiloFila())
        }
    }

    private var datos: some View {
        GrupoMenu(titulo: "datos.") {
            Button { exportar() } label: {
                FilaAjuste(icono: "datos", titulo: "descargar mis datos.", detalle: "una copia completa en json; la web la importa.") {
                    if exportando { ProgressView().tint(Lienzo.tintaSecundaria) }
                }
            }.buttonStyle(EstiloFila()).disabled(exportando)
            SeparadorMenu()
            NavigationLink(value: "estado") {
                FilaAjuste(icono: "estado", titulo: "estado de la sincronización.", detalle: c.pendientes > 0 ? "\(c.pendientes) cambios por subir." : "todo subido.")
            }.buttonStyle(EstiloFila())
        }
    }

    private var avanzado: some View {
        GrupoMenu(titulo: "avanzado.") {
            NavigationLink { MedidasView().huecoDeBarra() } label: {
                FilaAjuste(icono: "estado", titulo: "medidas.", detalle: "lo que tarda la app en este iphone, para copiarlo.")
            }.buttonStyle(EstiloFila())
        }
    }

    private var ayuda: some View {
        VStack(alignment: .leading, spacing: 0) {
            GrupoMenu(titulo: "ayuda.") {
                // 0.23 (auditoría): eran dos filas que abrían lo mismo; la web aún no tiene un enlace a cada guía.
                Button { c.web = URL(string: "https://appbitacora.es/app/#settings")! } label: {
                    FilaAjuste(icono: "ayuda", titulo: "guías.", detalle: "la de bitácora y la de tu ia, en ajustes de la web.", web: true)
                }.buttonStyle(EstiloFila())
                SeparadorMenu()
                Button { c.web = Config.portadaURL } label: {
                    FilaAjuste(icono: "web", titulo: "novedades y la web.", detalle: "lo nuevo está en la portada, «actualizaciones.».", web: true)
                }.buttonStyle(EstiloFila())
                SeparadorMenu()
                Button { c.web = URL(string: "https://appbitacora.es/legal.html#fuentes")! } label: {
                    FilaAjuste(icono: "datos", titulo: "de dónde salen los datos.", detalle: "el tiempo, los mapas, los precios y las portadas.", web: true)
                }.buttonStyle(EstiloFila())
            }
            PieGrupo(texto: "versión \(Config.version), contrato de datos v\(ContratoDatos.version). la guía y la guía para tu ia están en ajustes de la web.")
        }
    }

    // MARK: lógica

    private var detalleAvisos: String {
        let n = OperacionesAjustes.avisos.count
        let on = n - OperacionesAjustes.avisos.filter { lectura.avisosApagados.contains($0.tipo) }.count
        return on == n ? "todos los tipos encendidos." : "\(on) de \(n) tipos encendidos."
    }

    private func cerrarOtrasSesiones() async {
        cerrandoOtros = true
        defer { cerrandoOtros = false }
        do {
            try await c.entorno.auth.cerrarOtrasSesiones()
            Haptica.ligera()
            c.avisar("listo: los demás dispositivos tendrán que volver a entrar.")
        } catch ErrorRed.sinConexion {
            c.avisar("sin conexión. inténtalo cuando tengas red.", error: true)
        } catch let e as ErrorAuth {
            c.avisar(e.mensaje, error: true)
        } catch {
            c.avisar("no se pudo cerrar la sesión en los demás. inténtalo otra vez.", error: true)
        }
    }

    private func cargarDocumento() async {
        guard let doc = await c.documentoVisible() else { return }
        guard let nuevo = await ultimaGana({ OperacionesAjustes.leer(doc) }) else { return }
        lectura = nuevo
    }

    private func cargarRemoto() async {
        guard let uid = c.sesion?.userId else { return }
        let perfil = c.entorno.servicios.perfil
        if let d = perfil.guardada(uid) { foto = UIImage(data: d) }
        if let d = await perfil.foto(uid) { foto = UIImage(data: d) }
    }

    private func ponerPerfil(_ p: String) {
        let antes = lectura.perfil
        lectura.perfil = p
        Task {
            if !(await c.ponerAjuste("perfil", [.ponerPerfil(perfil: p)])) { lectura.perfil = antes }
        }
    }

    private func cambiarAvisosIphone(_ v: Bool) {
        Task {
            avisosIphone = await AvisosLocales.activar(v)
            if avisosIphone { c.reconciliarAvisos() }
        }
    }

    private func exportar() {
        guard !exportando else { return }
        exportando = true
        Task {
            defer { exportando = false }
            guard let doc = await c.documentoVisible() else { c.avisar("aún no hay datos en este iphone."); return }
            let ahora = Date()
            let url = await Task.detached(priority: .userInitiated) { () -> URL? in
                let f = DateFormatter()
                f.locale = Locale(identifier: "en_US_POSIX")
                f.dateFormat = "yyyy-MM-dd"
                let datos = doc.aplicandoParche(["exportedAt": .string(ISO8601DateFormatter().string(from: ahora))]).serializado()
                return try? ArchivosTemporales.escribir(datos, como: "bitacora_\(f.string(from: ahora)).json")
            }.value
            if let url { exportado = url } else { c.avisar("no se pudo preparar la copia.", error: true) }
        }
    }
}

struct ArchivoExportado: Identifiable {
    let url: URL
    var id: String { url.path }
}

// Cabecera de cuenta: la b. de la marca (o tu foto de `perfiles_fotos`, en blanco y negro como la web), el nombre, el
// correo pequeño y, si lo hay, el resumen de la suscripción en un chip.
struct CabeceraPerfil: View {
    let nombre: String
    let correo: String
    let foto: UIImage?
    let resumen: String?

    private var lado: CGFloat { Medida.iconoGrande + Medida.xs }

    var body: some View {
        HStack(spacing: Medida.s) {
            Group {
                if let foto {
                    Image(uiImage: foto).resizable().scaledToFill().enGrises()
                        .frame(width: lado, height: lado)
                        .clipShape(RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
                } else {
                    LogoB(tamano: lado)
                }
            }
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(nombre.isEmpty ? "tú." : nombre.lowercased() + ".")
                    .font(Letra.tituloTarjeta).foregroundStyle(Lienzo.tinta).lineLimit(1)
                Text(correo).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(1).truncationMode(.middle)
                if let resumen {
                    Chip(texto: resumen, tono: .naranja).padding(.top, Medida.xxs)
                }
            }
            Spacer(minLength: 0)
        }
        .tarjeta()
        .accessibilityElement(children: .combine)
    }
}

/// Selector visual de apariencia (como el iPhone, claro, oscuro) usando los colores reales de `Lienzo.Hex` y `Lienzo.HexOscuro`.
private struct SelectorAparienciaVisual: View {
    let elegida: Apariencia
    let alElegir: (Apariencia) -> Void

    var body: some View {
        HStack(spacing: Medida.s) {
            ForEach(Apariencia.allCases) { opcion in
                let activa = opcion == elegida
                Button {
                    Haptica.suave()
                    alElegir(opcion)
                } label: {
                    VStack(spacing: Medida.xxs) {
                        miniatura(opcion)
                            .frame(maxWidth: .infinity)
                            .frame(height: 76)
                            .clipShape(RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
                            .overlay {
                                RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous)
                                    .strokeBorder(activa ? Lienzo.naranja : Lienzo.filo, lineWidth: activa ? 2 : 1)
                            }
                        Text(opcion.nombre)
                            .font(activa ? Letra.pieFuerte : Letra.pie)
                            .foregroundStyle(activa ? Lienzo.tinta : Lienzo.tintaSecundaria)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(activa ? .isSelected : [])
            }
        }
    }

    @ViewBuilder
    private func miniatura(_ opcion: Apariencia) -> some View {
        switch opcion {
        case .claro:
            cuaderno(oscuro: false)
        case .oscuro:
            cuaderno(oscuro: true)
        case .sistema:
            ZStack {
                cuaderno(oscuro: false)
                cuaderno(oscuro: true)
                    .clipShape(TrianguloDiagonalApariencia())
            }
        }
    }

    private func cuaderno(oscuro: Bool) -> some View {
        let fondo = oscuro
            ? Color(claro: Lienzo.HexOscuro.fondo, oscuro: Lienzo.HexOscuro.fondo)
            : Color(claro: Lienzo.Hex.fondo, oscuro: Lienzo.Hex.fondo)
        let tarjeta = oscuro
            ? Color(claro: Lienzo.HexOscuro.tarjeta, oscuro: Lienzo.HexOscuro.tarjeta)
            : Color(claro: Lienzo.Hex.tarjeta, oscuro: Lienzo.Hex.tarjeta)
        let tinta = oscuro
            ? Color(claro: Lienzo.HexOscuro.tinta, oscuro: Lienzo.HexOscuro.tinta)
            : Color(claro: Lienzo.Hex.tinta, oscuro: Lienzo.Hex.tinta)
        let acento = oscuro
            ? Color(claro: Lienzo.HexOscuro.naranja, oscuro: Lienzo.HexOscuro.naranja)
            : Color(claro: Lienzo.Hex.naranja, oscuro: Lienzo.Hex.naranja)

        return ZStack {
            fondo
            VStack(alignment: .leading, spacing: 5) {
                RoundedRectangle(cornerRadius: 2, style: .continuous)
                    .fill(acento)
                    .frame(width: 7, height: 7)
                RoundedRectangle(cornerRadius: 2, style: .continuous)
                    .fill(tinta.opacity(0.8))
                    .frame(height: 4)
                    .frame(maxWidth: .infinity)
                    .padding(.trailing, 10)
                RoundedRectangle(cornerRadius: 2, style: .continuous)
                    .fill(tinta.opacity(0.32))
                    .frame(height: 4)
                    .frame(maxWidth: .infinity)
                    .padding(.trailing, 24)
            }
            .padding(8)
            .background(tarjeta, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            .padding(8)
        }
        .accessibilityHidden(true)
    }
}

private struct TrianguloDiagonalApariencia: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.maxX, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}
