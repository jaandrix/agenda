import SwiftUI
import UniformTypeIdentifiers
import CryptoKit

// Finanzas como la PWA del móvil (renderMobileFinances en js/nucleo.js): las mismas cuatro pestañas, en el mismo orden,
// con los mismos bloques y las cifras del mismo código (MotorFinanzas). Solo se calcula la pestaña que se ve; las otras
// se preparan después, en segundo plano, para que cambiar de pestaña no espere.
// Bitácora 2.0 (24-11): el patrimonio en una tarjeta negra, accesos rápidos en iconos cuadrados y los movimientos por
// día en tarjetas blancas. Los datos y las escrituras no cambian.

enum HojaFinanzas: Identifiable {
    case importar, buscar, gestor, editarSuscripcion(String?), permitir, revisar, opcion(OpcionFinanzas), presupuesto, objetivo, inversion(String), salud, nuevaInversion, inversionDesde
    var id: String {
        switch self {
        case .importar: return "importar"
        case .buscar: return "buscar"
        case .gestor: return "gestor"
        case .editarSuscripcion(let id): return "sub:" + (id ?? "nueva")
        case .permitir: return "permitir"
        case .revisar: return "revisar"
        case .presupuesto: return "presupuesto"
        case .objetivo: return "objetivo"
        case .inversion(let id): return "inversion:" + id
        case .opcion(let o): return "opcion:" + o.rawValue
        case .salud: return "salud"
        case .nuevaInversion: return "nuevaInversion"
        case .inversionDesde: return "inversionDesde"
        }
    }
}

struct FinanzasView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.openURL) private var abrirURL
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    private var visible: Bool { c.seVe(.finanzas) }
    // Como financeTab en la web: entrar en Finanzas desde otro apartado abre siempre «cuentas.», no la última pestaña
    // (09-12, a petición de Alejandro). No se guarda en el iPhone; la vista vive en el TabView, así que se vuelve a
    // «cuentas.» cada vez que la pestaña pasa a verse.
    @State private var pestanaGuardada = PestanaFinanzas.cuentas.rawValue
    @AppStorage("bitacora-fin-ver") private var verGrafica = GraficaPatrimonio.verGuardado
    // 3.14.2 (vídeo de Alejandro: la píldora llegaba y el contenido tardaba unos 0,3 s más): las cuatro pestañas se montan
    // en ratos muertos y siguen vivas; cambiar es enseñar la que ya está hecha, en el fotograma del toque.
    @State private var segmento = PestanaFinanzas.cuentas
    @State private var vivas: Set<PestanaFinanzas> = [.cuentas]
    // Con qué datos se calculó cada una por última vez: cambiar de pestaña no repite cuentas ya hechas.
    @State private var alDia: [PestanaFinanzas: String] = [:]
    @GestureState private var enElBorde = false
    @State private var anchoPagina: CGFloat = 390
    @State private var rango = "6m"
    @State private var nMov = 30
    @State private var cuentas: ModeloCuentas?
    @State private var movs: ModeloMovimientos?
    @State private var plan: ModeloPlanificacion?
    @State private var resumen: ModeloResumen?
    @State private var oculto = false
    @State private var ver = false
    // 3.7.2 (Alejandro: «ya no está el ojo que tapa la cifra central y las cuentas»): el ojo está siempre; sin
    // `blurFinances` en la cuenta, tapa las cifras solo en este iPhone.
    @AppStorage("bitacora-fin-tapar") private var tapar = false
    @State private var hoja: HojaFinanzas?
    @State private var aviso: String?
    @State private var logos = LogosFinanzas.compartido
    // Sube con cada tanda de precios (cotizaciones), para volver a pintar lo que va en directo.
    @State private var precios = 0

    private var pestana: PestanaFinanzas { PestanaFinanzas(rawValue: pestanaGuardada) ?? .cuentas }
    private var mesNombre: String {
        let n = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
        return n[Calendar.current.component(.month, from: Date()) - 1]
    }
    private var escondido: Bool { oculto ? !ver : tapar }

    // En el segmento caben cuatro si «planificación.» se queda en «plan.».
    private static let titulosSegmento: [PestanaFinanzas: String] = [.cuentas: "cuentas.", .planificacion: "plan.", .movimientos: "movimientos.", .resumen: "resumen."]

    var body: some View {
        let _ = Repintes.nota("FinanzasView")
        ScrollViewReader { scroll in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    cabecera
                        .id("arriba")
                    SegmentoCapsula(opciones: PestanaFinanzas.allCases.map { SegmentoCapsula<PestanaFinanzas>.Opcion(valor: $0, titulo: Self.titulosSegmento[$0] ?? $0.titulo) },
                                    elegido: Binding(get: { segmento }, set: { p in
                                        guard p != segmento else { return }
                                        Fluidez.vigilar("finanzas " + (Self.titulosSegmento[p] ?? ""))
                                        segmento = p
                                        // El muelle es solo de la píldora: animar también el alto recolocaba la página entera.
                                        var quieto = Transaction()
                                        quieto.disablesAnimations = true
                                        withTransaction(quieto) {
                                            vivas.insert(p)
                                            pestanaGuardada = p.rawValue
                                            scroll.scrollTo("arriba", anchor: .top)
                                        }
                                    }),
                                    sobreBlanco: false)
                        .padding(.top, Medida.m)
                    ZStack(alignment: .top) {
                        ForEach(PestanaFinanzas.allCases.filter { vivas.contains($0) || $0 == pestana }) { t in
                            PestanaViva(clave: clave(t)) { contenido(t) }
                                .equatable()
                                .modifier(PestanaALaVista(si: t == pestana))
                        }
                    }
                }
                .padding(.horizontal, Medida.margen)
                .padding(.bottom, Medida.l)
            }
            .onChange(of: visible) { _, v in if !v { scroll.scrollTo("arriba", anchor: .top) } }
        }
        .scrollIndicators(.hidden)
        .fondoLienzo()
        // 3.14: como cualquier apartado del menú, con su título y su botón de volver arriba.
        .toolbar(.visible, for: .navigationBar)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { c.volverDeFinanzas() } label: { Image(systemName: "chevron.left").fontWeight(.semibold).foregroundStyle(Lienzo.tinta) }
                    .accessibilityLabel("volver")
            }
        }
        .overlay(alignment: .leading) {
            // Volver deslizando desde el borde, como en las demás páginas (esta no está apilada y no lo trae de serie).
            Color.clear.frame(width: 16).contentShape(Rectangle())
                .gesture(DragGesture(minimumDistance: 8, coordinateSpace: .global)
                    .updating($enElBorde) { _, s, _ in s = true }
                    .onChanged { v in if !sinMovimiento { c.arrastrarFinanzas(v.translation.width / max(anchoPagina, 1)) } }
                    .onEnded { v in
                        if max(v.translation.width, v.predictedEndTranslation.width * 0.6) > anchoPagina * 0.33 { c.volverDeFinanzas() } else { c.desliz.quedarse() }
                    })
                // Si el sistema corta el gesto (una llamada, el centro de control), no se queda a medias.
                .onChange(of: enElBorde) { _, si in if !si { c.desliz.quedarse() } }
                .accessibilityHidden(true)
        }
        .background { GeometryReader { g in Color.clear.onAppear { anchoPagina = g.size.width }.onChange(of: g.size.width) { _, w in anchoPagina = w } } }
        .refreshable { await c.sincronizar() }
        // 3.2: `c.revision` se lee en VigiaFinanzas y no aquí: cualquier escritura de otro apartado (o cada sincronización)
        // volvía a evaluar la página entera con todas sus filas, aunque no cambiara ni una cifra.
        // invActualizarPrecios: cada minuto con Finanzas a la vista (y nunca en segundo plano).
        .task(id: visible) {
            guard visible else { return }
            while !Task.isCancelled {
                if await PreciosInversion.actualizar(c) { precios += 1 }
                try? await Task.sleep(nanoseconds: 60_000_000_000)
            }
        }
        .onChange(of: visible) { _, v in
            // Al irse y no al llegar: así, al abrirla otra vez, ya está en «cuentas.» y no se pinta dos veces.
            guard !v else { return }
            segmento = .cuentas
            if pestanaGuardada != PestanaFinanzas.cuentas.rawValue { pestanaGuardada = PestanaFinanzas.cuentas.rawValue; nMov = 30 }
        }
        .task { await restaurarCopia() }
        .background { VigiaFinanzas(clave: "\(pestanaGuardada)|\(rango)|\(verGrafica)|\(nMov)|\(precios)") { await cargar() } }
        .hoja(item: $hoja) { h in hojaVista(h) }
        .alert("finanzas.", isPresented: Binding(get: { aviso != nil }, set: { if !$0 { aviso = nil } })) {
            Button("aceptar.", role: .cancel) { aviso = nil }
        } message: { Text(aviso ?? "") }
    }

    private var cabecera: some View {
        CabeceraPagina(titulo: "finanzas.", subtitulo: mesNombre + ".") {
            HStack(spacing: Medida.xxs) {
                BotonRedondo(sistema: escondido ? "eye" : "eye.slash", tono: .blanco, etiqueta: escondido ? "ver cifras" : "ocultar cifras") {
                    Haptica.ligera()
                    withAnimation(Muelle.o(Muelle.rapido, reducido: sinMovimiento)) { if oculto { ver.toggle() } else { tapar.toggle() } }
                }
                MenuRedondo(etiqueta: "más opciones") {
                    Button("importar extracto.") { hoja = .importar }
                    Button("buscar un movimiento.") { hoja = .buscar }
                    Button("suscripciones.") { hoja = .gestor }
                    Button("¿me lo puedo permitir?") { hoja = .permitir }
                    Divider()
                    ForEach(OpcionFinanzas.allCases) { o in Button(o.titulo) { hoja = .opcion(o) } }
                    if cuentas != nil { Button("inversión desde.") { hoja = .inversionDesde } }
                }
            }
        }
        .padding(.top, Medida.xs)
        // Mantener pulsado el título: lo que tarda el motor (arranque, carga del documento y cada pestaña, en ms).
        .onLongPressGesture {
            Task {
                let m = await MotorFinanzas.compartido.ultimaMedida
                aviso = m.sorted { $0.key < $1.key }.map { "\($0.key): \(Int($0.value.rounded())) ms" }.joined(separator: ", ")
            }
        }
    }

    // Todo lo que pinta cada pestaña. Si no cambia, SwiftUI no la vuelve a evaluar al tocar otra.
    private func clave(_ t: PestanaFinanzas) -> ClavePestana {
        var k = ClavePestana(oculto: escondido, precios: precios)
        switch t {
        case .cuentas: k.cuentas = cuentas; k.vista = rango + "|" + verGrafica
        case .movimientos: k.movs = movs
        case .planificacion: k.plan = plan; k.ritmo = cuentas?.ritmo
        case .resumen: k.resumen = resumen
        }
        return k
    }

    @ViewBuilder private func contenido(_ t: PestanaFinanzas) -> some View {
        switch t {
        case .cuentas:
            if let m = cuentas { PestanaCuentas(m: m, oculto: escondido, rango: $rango, ver: $verGrafica, hoja: $hoja,
                                                 nuevo: nuevoMovimiento,
                                                 detectada: detectada, cobroVisto: { id in suscripcion(id, "visto") }, alta: { id in suscripcion(id, "alta") }) } else { cargando }
        case .movimientos:
            if let m = movs { PestanaMovimientos(m: m, oculto: escondido, hoja: $hoja, abrir: abrirMovimiento, nuevo: nuevoMovimiento,
                                                  mas: { nMov += 30 }, web: { abrirURL(Apartados.webURL("finances")) }) } else { cargando }
        case .planificacion:
            if let m = plan { PestanaPlanificacion(m: m, ritmo: cuentas?.ritmo, oculto: escondido, hoja: $hoja) } else { cargando }
        case .resumen:
            if let m = resumen { PestanaResumen(m: m, oculto: escondido, hoja: $hoja, logos: logos, web: { abrirURL(Apartados.webURL("finances")) }) } else { cargando }
        }
    }

    private var cargando: some View {
        ProgressView().tint(Lienzo.tintaTerciaria).frame(maxWidth: .infinity).padding(.top, Medida.xxl)
    }

    @ViewBuilder private func hojaVista(_ h: HojaFinanzas) -> some View {
        switch h {
        case .importar: ImportarExtractoView { datos in await guardar(datos) }
        case .buscar: BusquedaMovimientosView(oculto: escondido) { f in hoja = nil; abrirTrasCerrar(f) }
        case .gestor: GestorSuscripcionesView(logos: logos, oculto: escondido, editar: { id in hoja = .editarSuscripcion(id) }, accion: { id, a in await suscripcionAsync(id, a) })
        case .editarSuscripcion(let id): EditorSuscripcionView(id: id) { datos in await guardar(datos) }
        case .permitir: PermitirView()
        case .revisar: RevisarMovimientosView(oculto: escondido) { f in hoja = nil; abrirTrasCerrar(f) }
        case .opcion(let o): MasOpcionesView(opcion: o, oculto: escondido)
        case .presupuesto: EditorPresupuestoView()
        case .objetivo: ObjetivoPatrimonioView()
        case .inversion(let id): FichaInversionView(id: id, oculto: escondido)
        case .nuevaInversion: NuevaInversionView { nueva in Task { try? await Task.sleep(nanoseconds: 450_000_000); hoja = .inversion(nueva) } }
        case .salud: SaludFinanzasView(oculto: escondido)
        case .inversionDesde:
            VStack(alignment: .leading, spacing: Medida.s) {
                InversionDesdeView(actual: cuentas?.grafica.inversionDesde ?? "").tarjeta()
                Text("El día que abriste la inversión. Antes no sale en la gráfica, y desde ese día crece poco a poco hasta el primer mes que Bitácora tiene registrado.")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                Spacer(minLength: 0)
            }
            .padding(Medida.margen).padding(.top, Medida.s)
            .fondoLienzo()
            .presentationDetents([.medium])
        }
    }

    private func abrirMovimiento(_ f: FilaMov) { c.modal = .editarMovimiento(f.movimiento) }
    // El editor es una hoja del coordinador: se abre cuando la de Finanzas ya se ha ido.
    private func abrirTrasCerrar(_ f: FilaMov) {
        Task { try? await Task.sleep(nanoseconds: 450_000_000); abrirMovimiento(f) }
    }
    private func nuevoMovimiento(_ tipo: String) { c.modal = .movimiento(OperacionBitacora.nuevoIdMovimiento(), tipo: tipo) }

    private func detectada(_ clave: String, _ accion: String) {
        let id = "sub_\(Int64(Date().timeIntervalSince1970 * 1000))_" + String(UUID().uuidString.prefix(4)).lowercased()
        Task {
            do { await guardar(try await MotorFinanzas.compartido.crudo("detectada", [clave, accion, id])) }
            catch { aviso = "no se pudo guardar en este iPhone." }
        }
    }
    private func suscripcion(_ id: String, _ accion: String) { Task { await suscripcionAsync(id, accion) } }
    private func suscripcionAsync(_ id: String, _ accion: String) async {
        do { await guardar(try await MotorFinanzas.compartido.crudo("suscripcion", [id, accion])) }
        catch { aviso = "no se pudo guardar en este iPhone." }
    }

    // La respuesta del motor ({resultado, cambios}) a la cola: una operación con todo, como commitFinanceChange.
    @discardableResult
    private func guardar(_ datos: Data) async -> Bool {
        do {
            guard let r = try? LectorJSON.valor(datos), let cambios = r["cambios"], cambios != .null else { return true }
            let doc = await c.documentoVisible()
            guard let op = CambioFinanzas.operacion(cambios, sobre: doc) else { return true }
            try await c.encolar(op)
            return true
        } catch {
            aviso = "no se pudo guardar en este iPhone."
            return false
        }
    }

    private func cargar() async {
        let t0 = Medidas.ahora
        guard let doc = await c.documentoVisible() else { return }
        let motor = MotorFinanzas.compartido
        let tab = pestana
        let opciones = Opciones(rango: rango, ver: verGrafica, n: nMov)
        let datosDe = "\(c.revision)|\(rango)|\(verGrafica)|\(nMov)|\(precios)|\(Calendar.current.component(.day, from: Date()))"
        if PestanaFinanzas.allCases.allSatisfy({ alDia[$0] == datosDe && vivas.contains($0) }) { return }
        do {
            let ocultar = ((try? doc.valor(de: "blurFinances")) ?? nil)?.booleano == true
            if oculto != ocultar { oculto = ocultar }
            CopiaFinanzas.guardarOculto(ocultar, uid: c.sesion?.userId)
            // 3.9: una pestaña calculada en Swift se pinta sin esperar a que el motor JS cargue el documento.
            if alDia[tab] != datosDe, !CalculoFinanzas.activa(tab.rawValue) { try await motor.cargar(doc) }
            if alDia[tab] != datosDe {
                try await pintar(tab, motor, opciones)
                if !Task.isCancelled { alDia[tab] = datosDe }
            }
            if !Task.isCancelled { Medidas.anotar("pestaña finanzas (cargar)", desde: t0) }
        } catch {
            aviso = (error as? LocalizedError)?.errorDescription ?? "no se pudo calcular finanzas."
            return
        }
        // 3.9.0: con todo calculado en Swift, el motor JS (sin JIT, uno o dos segundos de procesador en el iPhone) solo
        // arranca si este estado de los datos no se ha preparado ya, en esta sesión o en otra (VigenciaFinanzas), y tras
        // una pausa para no competir con la pantalla recién pintada. Si no, los logos salen de la copia.
        let uid = c.sesion?.userId
        let todoSwift = CalculoFinanzas.todasActivas
        let preparado = todoSwift ? await VigenciaFinanzas.fuera { VigenciaFinanzas.preparado(doc, uid: uid) } : false
        if preparado {
            await logos.desdeCopia(uid: uid)
        } else {
            if todoSwift {
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                guard !Task.isCancelled else { return }
            }
            do { try await motor.cargar(doc) } catch {
                aviso = (error as? LocalizedError)?.errorDescription ?? "no se pudo calcular finanzas."
                return
            }
            // prepararFinanzas, como la web al abrir Finanzas: cargos de suscripciones, programados, historial... Si cambia
            // algo, va a la cola y se vuelve a pintar lo que se ve. Una vez por estado (el motor lo lleva).
            if let d = try? await motor.preparar(), (try? LectorJSON.valor(d))?["cambios"].map({ $0 != .null }) == true {
                await guardar(d)
                try? await pintar(tab, motor, opciones)
                if let nuevo = await c.documentoVisible() { await VigenciaFinanzas.fuera { VigenciaFinanzas.marcarPreparado(nuevo, uid: uid) } }
            } else {
                await VigenciaFinanzas.fuera { VigenciaFinanzas.marcarPreparado(doc, uid: uid) }
            }
            await logos.cargar(motor: motor, coordinador: c, uid: uid)
        }
        // Las otras pestañas, ya calculadas para cuando se toquen. 3.2: tras una pausa. El motor es un actor (una cosa a
        // la vez): tras editar un movimiento, la pestaña que se ve esperaba detrás del cálculo de las otras tres (sin JIT,
        // resumen y salud son lo más caro). Con la pausa, si llega otra escritura se cancela antes de empezar.
        try? await Task.sleep(nanoseconds: 700_000_000)
        for otra in PestanaFinanzas.allCases where otra != tab {
            guard !Task.isCancelled else { return }
            if alDia[otra] != datosDe {
                try? await pintar(otra, motor, opciones)
                guard !Task.isCancelled else { return }
                alDia[otra] = datosDe
            }
            if !vivas.contains(otra) {
                await Reposo.esperar(0.15)
                vivas.insert(otra)
            }
        }
    }

    struct Opciones { let rango, ver: String; let n: Int }

    private func pintar(_ tab: PestanaFinanzas, _ motor: MotorFinanzas, _ o: Opciones) async throws {
        let uid = c.sesion?.userId
        switch tab {
        case .cuentas:
            let op = "{\"rango\":\"\(o.rango)\",\"ver\":\"\(o.ver)\"}"
            let poner = { @MainActor (d: Data) async throws -> Void in
                let m = try await Self.leer(ModeloCuentas.self, d)
                if cuentas != m { cuentas = m; CopiaFinanzas.guardar(d, "cuentas" + op, uid: uid) }
            }
            guard CalculoFinanzas.activa("cuentas"), let doc = await c.documentoVisible() else {
                try await poner(try await motor.pestanaDatos("cuentas", opciones: op))
                return
            }
            // 3.9: las cifras en Swift ya, con la salud y las suscripciones detectadas de la última vez; después esas dos
            // del motor JS (lo único de esta pestaña que no está portado) y se vuelve a pintar si cambian.
            let previo = CopiaFinanzas.extrasCuentas[uid ?? ""] ?? CopiaFinanzas.crudo("cuentasextra", uid: uid)
            if let d = await nativo("cuentas", op, doc, extra: previo, motor) { try await poner(d) }
            if previo != nil, await VigenciaFinanzas.fuera({ VigenciaFinanzas.extrasVigentes(doc, uid: uid) }) { return }
            try await motor.cargar(doc)
            let extra = try await motor.crudo("cuentasExtra")
            guard !Task.isCancelled, extra != previo || cuentas == nil else { return }
            CopiaFinanzas.extrasCuentas[uid ?? ""] = extra
            CopiaFinanzas.guardar(extra, "cuentasextra", uid: uid)
            await VigenciaFinanzas.fuera { VigenciaFinanzas.marcarExtras(doc, uid: uid) }
            if let d = await nativo("cuentas", op, doc, extra: extra, motor) { try await poner(d) }
        case .movimientos:
            let op = "{\"n\":\(o.n)}"
            let d = try await datos("movimientos", op, motor)
            let m = try await Self.leer(ModeloMovimientos.self, d)
            if movs != m { movs = m; CopiaFinanzas.guardar(d, "movimientos" + op, uid: uid) }
        case .planificacion:
            let d = try await datos("planificacion", "{}", motor)
            let m = try await Self.leer(ModeloPlanificacion.self, d)
            if plan != m { plan = m; CopiaFinanzas.guardar(d, "planificacion", uid: uid) }
        case .resumen:
            let d = try await datos("resumen", "{}", motor)
            let m = try await Self.leer(ModeloResumen.self, d)
            if resumen != m { resumen = m; CopiaFinanzas.guardar(d, "resumen", uid: uid) }
        }
    }

    // Leer las cifras (cientos de filas) fuera del hilo que pinta.
    private static func leer<T: Decodable>(_ tipo: T.Type, _ d: Data) async throws -> T {
        try await Task.detached(priority: .userInitiated) { try JSONDecoder().decode(T.self, from: d) }.value
    }

    // 3.9: las pestañas portadas salen de CalculoFinanzas (en Swift, fuera del hilo principal) sobre el documento visible,
    // que ya lleva lo que prepararFinanzas haya puesto en la cola; las demás, del motor JS.
    private func datos(_ tab: String, _ op: String, _ motor: MotorFinanzas) async throws -> Data {
        if CalculoFinanzas.activa(tab), let doc = await c.documentoVisible(), let d = await nativo(tab, op, doc, extra: nil, motor) { return d }
        return try await motor.pestanaDatos(tab, opciones: op)
    }

    private func nativo(_ tab: String, _ op: String, _ doc: DocumentoBitacora, extra: Data?, _ motor: MotorFinanzas) async -> Data? {
        let t0 = Medidas.ahora
        let d = await Task.detached(priority: .userInitiated) { () -> Data? in
            let o = (try? JSONSerialization.jsonObject(with: Data(op.utf8))) as? [String: Any] ?? [:]
            let e = extra.flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] }
            return CalculoFinanzas.pestana(tab, doc: doc, opciones: o, extra: e)
        }.value
        if d != nil { await motor.anotar(tab + " (swift)", ms: Medidas.ms(desde: t0)) }
        return d
    }

    // 3.8.4 (Finanzas tardaba en salir): lo último calculado de cada pestaña se pinta nada más entrar, sin la rueda; el
    // motor recalcula detrás y solo cambia lo que haya cambiado. Solo con las opciones de partida (6 meses, 30 movimientos).
    private func restaurarCopia() async {
        let uid = c.sesion?.userId
        if CopiaFinanzas.leerOculto(uid: uid) == true, !oculto { oculto = true }
        if cuentas == nil, let m = await Self.copia(ModeloCuentas.self, "cuentas{\"rango\":\"\(rango)\",\"ver\":\"\(verGrafica)\"}", uid), cuentas == nil { cuentas = m }
        if movs == nil, let m = await Self.copia(ModeloMovimientos.self, "movimientos{\"n\":\(nMov)}", uid), movs == nil { movs = m }
        if plan == nil, let m = await Self.copia(ModeloPlanificacion.self, "planificacion", uid), plan == nil { plan = m }
        if resumen == nil, let m = await Self.copia(ModeloResumen.self, "resumen", uid), resumen == nil { resumen = m }
    }

    private static func copia<T: Decodable>(_ tipo: T.Type, _ clave: String, _ uid: String?) async -> T? {
        await Task.detached(priority: .userInitiated) { CopiaFinanzas.leer(T.self, clave, uid: uid) }.value
    }
}

private struct ClavePestana: Equatable {
    var oculto: Bool
    var precios: Int
    var vista = ""
    var cuentas: ModeloCuentas?
    var movs: ModeloMovimientos?
    var plan: ModeloPlanificacion?
    var ritmo: ModeloCuentas.Ritmo?
    var resumen: ModeloResumen?
}

private struct PestanaViva<Contenido: View>: View, Equatable {
    let clave: ClavePestana
    @ViewBuilder let contenido: () -> Contenido
    nonisolated static func == (a: Self, b: Self) -> Bool { a.clave == b.clave }
    var body: some View { VStack(alignment: .leading, spacing: 0) { contenido() } }
}

// La que no se ve conserva su tamaño (volver a ella no la recoloca) pero no ocupa sitio en la página.
private struct PestanaALaVista: ViewModifier {
    let si: Bool

    func body(content: Content) -> some View {
        content
            .fixedSize(horizontal: false, vertical: true)
            .frame(height: si ? nil : 0, alignment: .top)
            .opacity(si ? 1 : 0)
            .allowsHitTesting(si)
            .accessibilityHidden(!si)
    }
}

// La copia de lo último que enseñó cada pestaña, por usuario, en Caches (se puede borrar: el motor la rehace).
enum CopiaFinanzas {
    static var caches: URL? { FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first }
    private static let prefijo = "finanzas-"

    static func borrarTodo(en caches: URL) {
        let fm = FileManager.default
        for u in (try? fm.contentsOfDirectory(at: caches, includingPropertiesForKeys: nil)) ?? [] where u.lastPathComponent.hasPrefix(prefijo) {
            try? fm.removeItem(at: u)
        }
    }

    private static func carpeta(_ uid: String) -> URL? {
        guard !uid.isEmpty, let base = caches else { return nil }
        let u = base.appendingPathComponent(prefijo + uid, isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    private static func archivo(_ clave: String, _ uid: String?) -> URL? {
        let limpio = clave.filter { $0.isLetter || $0.isNumber }
        return carpeta(uid ?? "")?.appendingPathComponent(limpio + ".json")
    }

    static func guardar(_ d: Data, _ clave: String, uid: String?) {
        guard let u = archivo(clave, uid) else { return }
        DispatchQueue.global(qos: .utility).async { try? d.write(to: u, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }
    }

    // 3.9: la salud y las suscripciones detectadas (motor JS) que acompañan a la pestaña cuentas calculada en Swift.
    @MainActor static var extrasCuentas: [String: Data] = [:]

    static func crudo(_ clave: String, uid: String?) -> Data? {
        guard let u = archivo(clave, uid) else { return nil }
        return try? Data(contentsOf: u)
    }

    static func leer<T: Decodable>(_ tipo: T.Type, _ clave: String, uid: String?) -> T? {
        guard let u = archivo(clave, uid), let d = try? Data(contentsOf: u) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }

    static func guardarOculto(_ v: Bool, uid: String?) {
        guard let uid, !uid.isEmpty else { return }
        UserDefaults.standard.set(v, forKey: "bitacora-fin-oculto-\(uid)")
    }

    static func leerOculto(uid: String?) -> Bool? {
        guard let uid, !uid.isEmpty else { return nil }
        return UserDefaults.standard.object(forKey: "bitacora-fin-oculto-\(uid)") as? Bool
    }
}

// MARK: - piezas comunes

// Título de sección de las hojas de Finanzas (antes en Poppins 13): ahora la etiqueta pequeña de V2.
struct EtiquetaFin: View {
    let texto: String
    var detalle: String?
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            EtiquetaSeccion(texto: texto)
            if let detalle { Text(detalle).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).monospacedDigit().padding(.trailing, Medida.xxs) }
        }
        .padding(.top, Medida.l).padding(.bottom, Medida.xs)
    }
}

// Botón de acción de Finanzas: cápsula negra (la principal) o gris, a todo el ancho.
struct BotonFin: View {
    let texto: String
    var acento = false
    let accion: () -> Void
    var body: some View {
        Button(texto, action: accion).buttonStyle(.capsula(acento ? .oscuro : .claro, ancho: true))
    }
}

struct EnlaceFin: View {
    let texto: String
    let accion: () -> Void
    var body: some View {
        Button(action: accion) {
            Text(texto).font(Letra.pieFuerte).foregroundStyle(Lienzo.naranjaProfundo).frame(minHeight: Medida.toque).contentShape(Rectangle())
        }
        .buttonStyle(.pulsable(0.94))
    }
}

// .m-fila de un movimiento (mobileFinFilaMov): icono de la categoría, concepto y «categoría, cuenta», y la cifra con su
// signo alineada a la derecha. Sin raya propia: la pone la lista que la contiene (TarjetaLista).
struct FilaMovView: View {
    let f: FilaMov
    let oculto: Bool
    var conDia = true
    let abrir: (FilaMov) -> Void

    private var cifra: String {
        oculto ? "•••" : (f.tipo == "income" ? "+" : f.tipo == "expense" ? "−" : "") + FormatoFin.dinero(f.importe)
    }
    private var tinta: Color {
        if f.futuro { return Lienzo.tintaTerciaria }
        if f.tipo == "income" { return Lienzo.positivo }
        if f.tipo == "transfer" || f.neutro { return Lienzo.tintaSecundaria }
        return Lienzo.tinta
    }

    var body: some View {
        Button { abrir(f) } label: {
            FilaImporte(titulo: f.titulo,
                        detalle: ([conDia ? f.dia : "", f.meta].filter { !$0.isEmpty }.joined(separator: ", ")) + (f.pendiente ? ", pendiente." : ""),
                        cifra: cifra, tono: tinta, apagado: f.futuro, aviso: f.revisar) {
                if f.tipo == "transfer" || f.icono.isEmpty {
                    IconoFinanzas(clave: f.tipo == "transfer" ? "repeat" : "other")
                } else {
                    IconoCategoria(icono: f.icono, color: f.color, tam: Medida.icono)
                }
            }
        }
        .buttonStyle(.pulsable(0.98))
        .accessibilityElement(children: .combine)
        .accessibilityHint("abrir el movimiento.")
    }
}

// Una lista de movimientos en su tarjeta blanca.
struct ListaMovs: View {
    let filas: [FilaMov]
    let oculto: Bool
    var conDia = true
    let abrir: (FilaMov) -> Void

    var body: some View {
        TarjetaMovs(elementos: filas) { f in FilaMovView(f: f, oculto: oculto, conDia: conDia, abrir: abrir) }
    }
}

// 3.2: lee `c.revision` en una vista vacía aparte, así un cambio de revisión solo vuelve a evaluar esto y no FinanzasView.
private struct VigiaFinanzas: View {
    @Environment(AppCoordinator.self) private var c
    let clave: String
    let accion: () async -> Void

    var body: some View {
        Color.clear.tareaVisible(id: "\(c.revision)|\(clave)") { await accion() }
    }
}

// 3.2: con la lista perezosa, las filas que entran al hacer scroll no deben fundirse; solo escalonan las primeras.
private struct EscalonadoInicial: ViewModifier {
    let indice: Int

    func body(content: Content) -> some View {
        if indice < 8 { content.entradaEscalonada(indice) } else { content }
    }
}

// mobileFinPorAjustar: las incidencias (fecha o importe mal) y el aviso de los que esperan categoría.
struct AvisoPorAjustar: View {
    let p: PorAjustar
    let abrir: () -> Void
    @State private var abierto = false

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            if p.n > 0 {
                Button(action: abrir) {
                    HStack(spacing: Medida.s) {
                        IconoFinanzas(clave: "other", tono: .naranja)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(p.n) \(p.n == 1 ? "movimiento" : "movimientos") por ajustar.").font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                            Text("ponles categoría y revisa la cuenta.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        }
                        Spacer(minLength: Medida.xs)
                        FlechaFila()
                    }
                    .tarjeta(relleno: Medida.s)
                    .contentShape(RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
                }
                .buttonStyle(.pulsable(0.97))
            }
            if !p.incidencias.isEmpty {
                SeccionPlegable(titulo: "\(p.incidencias.count) con la fecha o el importe mal.", abierta: $abierto) {
                    VStack(alignment: .leading, spacing: Medida.xxs) {
                        Text("No cuentan en los saldos hasta que se arreglen.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        ForEach(Array(p.incidencias.enumerated()), id: \.offset) { _, i in
                            Text("\(i.nota): \(i.motivo).").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        }
                    }
                    .padding(.bottom, Medida.xs)
                }
                .padding(.horizontal, Medida.xxs)
            }
        }
        .padding(.top, Medida.m)
    }
}

// MARK: - cuentas.

// La entrada a «salud.» (0.25): una línea con lo que espera, o solo el enlace si no hay nada.
private struct AvisoSalud: View {
    let s: ResumenSalud
    let abrir: () -> Void

    private var texto: String {
        let n = s.propuestas + s.porRevisar
        var partes: [String] = []
        if n > 0 { partes.append("\(n) por clasificar") }
        if s.avisos > 0 { partes.append("\(s.avisos) " + (s.avisos == 1 ? "aviso" : "avisos")) }
        if partes.isEmpty { return "todo en orden." }
        return partes.joined(separator: ", ") + "."
    }

    var body: some View {
        let hay = s.propuestas + s.porRevisar + s.avisos > 0
        Button(action: abrir) {
            FilaTarjeta(icono: "objetivos", tonoIcono: hay ? .suave : .claro, titulo: "salud de tus finanzas.", detalle: texto) {
                FlechaFila()
            }
            .padding(.horizontal, Medida.rellenoTarjeta).padding(.vertical, Medida.xxs)
            .tarjeta(relleno: 0)
        }
        .buttonStyle(.pulsable(0.97))
        .padding(.top, Medida.s)
    }
}

// El patrimonio protagonista: la tarjeta negra con la cifra y la gráfica, y debajo los accesos rápidos.
private struct PestanaCuentas: View {
    let m: ModeloCuentas
    let oculto: Bool
    @Binding var rango: String
    @Binding var ver: String
    @Binding var hoja: HojaFinanzas?
    let nuevo: (String) -> Void
    let detectada: (String, String) -> Void
    let cobroVisto: (String) -> Void
    let alta: (String) -> Void

    private func din(_ v: Double) -> String { CifraFin.texto(v, oculto: oculto) }

    var body: some View {
        let _ = Repintes.nota("PestanaCuentas")
        GraficaPatrimonio(g: m.grafica, oculto: oculto, rango: $rango, ver: $ver)
            .padding(.top, Medida.m)
        HStack(spacing: Medida.xs) {
            BotonAcceso(titulo: "gasto.", icono: "bag", destacado: true) { nuevo("expense") }
            BotonAcceso(titulo: "ingreso.", icono: "coin") { nuevo("income") }
            BotonAcceso(titulo: "traspaso.", icono: "repeat") { nuevo("transfer") }
            BotonAcceso(titulo: "importar.", icono: "bank") { hoja = .importar }
        }
        .padding(.top, Medida.m)
        if m.porAjustar.n > 0 || !m.porAjustar.incidencias.isEmpty { AvisoPorAjustar(p: m.porAjustar) { hoja = .revisar } }
        if let s = m.salud { AvisoSalud(s: s) { hoja = .salud } }
        // renderAvisoPresupuestos
        if !m.avisosPresupuesto.isEmpty {
            VStack(alignment: .leading, spacing: Medida.xs) {
                ForEach(Array(m.avisosPresupuesto.enumerated()), id: \.offset) { _, a in
                    HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
                        Puntito(color: a.queda >= 0 ? Lienzo.aviso : Lienzo.negativo, tamano: 6)
                        Group {
                            if a.queda >= 0 {
                                Text("vas al ") + Text("\(a.pct) %").fontWeight(.semibold) + Text(" en \(a.nombre): quedan \(din(a.queda)) para \(a.dias) \(a.dias == 1 ? "día" : "días").")
                            } else {
                                Text("\(a.nombre) se ha pasado ") + Text(din(-a.queda)).fontWeight(.semibold) + Text(" del presupuesto este mes.")
                            }
                        }
                        .font(Letra.detalle).foregroundStyle(Lienzo.tinta)
                    }
                }
            }
            .tarjeta(relleno: Medida.s + 2)
            .padding(.top, Medida.s)
        }
        // renderSuscripcionesDetectadas (con los que siguen cobrando tras la baja)
        ForEach(m.detectadas.siguenCobrando) { s in
            tarjetaSugerencia(titulo: "\(s.titulo) sigue cobrando.",
                              texto: "La diste de baja el \(s.desde) y hay \(s.n == 1 ? "un cargo" : "\(s.n) cargos"): \(din(s.importe)) el \(s.fecha).",
                              botones: [("dar de alta.", { alta(s.id) }), ("ya lo sé.", { cobroVisto(s.id) })])
        }
        ForEach(m.detectadas.propuestas) { s in
            tarjetaSugerencia(titulo: "¿\(s.nombre) es una suscripción?",
                              texto: "unos \(din(s.importe)) cada mes, hacia el día \(s.dia) (\(s.meses) meses seguidos).",
                              botones: [("añadir.", { detectada(s.clave, "anadir") }), ("no es.", { detectada(s.clave, "ignorar") })])
        }
        if !m.cuentas.isEmpty {
            TarjetaSeccion(titulo: "cuentas.", enTarjeta: false) {
                // 3.4 (petición de Alejandro: «es lo que más se mira»): las cuentas como tarjetas de cartera, dos por fila.
                LazyVGrid(columns: [GridItem(.flexible(), spacing: Medida.s), GridItem(.flexible(), spacing: Medida.s)], spacing: Medida.s) {
                    ForEach(Array(m.cuentas.enumerated()), id: \.element.id) { i, cta in TarjetaCuentaFin(cta: cta, oculto: oculto, indice: i) }
                }
            }
        }
        // 3.6: todo tu dinero (renderPatrimonioMovil): lo apartado y cada cuenta de inversión con horizonte, riesgo y en directo.
        if let p = m.patrimonio {
            TodoTuDinero(p: p, oculto: oculto, abrir: { hoja = .inversion($0) }, nueva: { hoja = .nuevaInversion })
        }
    }

    private func tarjetaSugerencia(titulo: String, texto: String, botones: [(String, () -> Void)]) -> some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            Text(titulo).font(Letra.tituloTarjeta).foregroundStyle(Lienzo.tinta)
            Text(texto).font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
            HStack(spacing: Medida.xs) {
                ForEach(Array(botones.enumerated()), id: \.offset) { i, b in
                    Button(b.0, action: b.1).buttonStyle(.capsula(i == 0 ? .oscuro : .claro))
                }
            }
            .padding(.top, Medida.xxs)
        }
        .tarjeta()
        .padding(.top, Medida.s)
    }
}

// 3.4: cada cuenta es una tarjeta de cartera. La primera (la principal) va en carbón, como una tarjeta del banco; las
// demás, en los pastel de la app. Arriba su icono y la tendencia; abajo el nombre, el saldo grande y lo que cambió en 60 días.
private struct TarjetaCuentaFin: View {
    let cta: ModeloCuentas.Cuenta
    let oculto: Bool
    let indice: Int

    private static let tonos: [TipoPunto] = [.dinero, .estudio, .viaje, .cumple, .evento]
    private var oscura: Bool { indice == 0 }
    private var tono: TipoPunto { Self.tonos[max(indice - 1, 0) % Self.tonos.count] }
    private var relleno: Color { oscura ? Lienzo.oscuro : (tono.relleno ?? Lienzo.tarjeta) }
    private var tinta: Color { oscura ? Lienzo.sobreOscuro : Lienzo.tinta }
    private var tintaSuave: Color { oscura ? Lienzo.sobreOscuroSuave : tono.tintaRelleno }

    private var icono: String {
        switch cta.id {
        case "efectivo": return "coin"
        case "online": return "phone"
        default: return "bank"
        }
    }
    private var detalle: String {
        guard let d = cta.cambio60, !oculto else { return "" }
        if abs(d) < 0.005 { return "igual que hace 60 días." }
        return CifraFin.texto(d, oculto: false, signo: true) + " en 60 días."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xxs) {
            HStack {
                IconoFinanzas(clave: icono)
                Spacer(minLength: 0)
                if !oculto { FlechaTendencia(tendencia: cta.tendencia ?? 0) }
            }
            Spacer(minLength: Medida.s)
            Text(cta.nombre.lowercased() + ".").font(Letra.pieFuerte).foregroundStyle(tintaSuave).lineLimit(1)
            Text(CifraFin.texto(cta.saldo, oculto: oculto)).font(Letra.numeroGrande)
                .foregroundStyle(cta.saldo < 0 ? Lienzo.negativo : tinta)
                .lineLimit(1).minimumScaleFactor(0.55)
                .contentTransition(.numericText())
            if !detalle.isEmpty {
                Text(detalle).font(Letra.pie).monospacedDigit().foregroundStyle(tintaSuave).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
        .padding(Medida.rellenoTarjeta)
        .frame(maxWidth: .infinity, minHeight: 140, alignment: .topLeading)
        .background(relleno, in: RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous))
        .overlay {
            if !oscura { RoundedRectangle(cornerRadius: Medida.radioTarjeta, style: .continuous).strokeBorder(Lienzo.filo) }
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - movimientos.

private struct PestanaMovimientos: View {
    let m: ModeloMovimientos
    let oculto: Bool
    @Binding var hoja: HojaFinanzas?
    let abrir: (FilaMov) -> Void
    let nuevo: (String) -> Void
    let mas: () -> Void
    let web: () -> Void

    enum Filtro: Hashable { case todo, gastos, ingresos }
    @State private var filtro = Filtro.todo
    @State private var texto = ""
    // 3.4: filtrar por categoría (id de la categoría; vacío = todas).
    @State private var categoria = ""
    @Environment(AppCoordinator.self) private var c
    private var visible: Bool { c.seVe(.finanzas) }

    private static let meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    private static let iso: DateFormatter = {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; f.timeZone = .current; return f
    }()
    private static let largo: DateFormatter = {
        let f = DateFormatter(); f.locale = Locale(identifier: "es_ES"); f.dateFormat = "EEEE d"; f.timeZone = .current; return f
    }()

    private static func plano(_ s: String) -> String {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es_ES"))
    }

    private var filtradas: [FilaMov] {
        let q = Self.plano(texto.trimmingCharacters(in: .whitespaces))
        return m.filas.filter { f in
            switch filtro {
            case .todo: break
            case .gastos: guard f.tipo == "expense" else { return false }
            case .ingresos: guard f.tipo == "income" else { return false }
            }
            if !categoria.isEmpty, f.categoria != categoria { return false }
            guard !q.isEmpty else { return true }
            return Self.plano([f.titulo, f.meta, f.categoriaNombre, f.nota, f.cifra].joined(separator: " ")).contains(q)
        }
    }

    // Por día, en el orden en que llegan (del motor, de más nuevo a más viejo).
    private func grupos(_ filas: [FilaMov]) -> [(String, [FilaMov])] {
        var r: [(String, [FilaMov])] = []
        for f in filas {
            if r.last?.0 == f.fecha { r[r.count - 1].1.append(f) } else { r.append((f.fecha, [f])) }
        }
        return r
    }

    private func tituloMes(_ mes: String) -> String {
        guard mes.count == 7, let n = Int(mes.suffix(2)), (1...12).contains(n) else { return "sin fecha." }
        let anio = String(mes.prefix(4))
        return Self.meses[n - 1] + (anio != String(m.anioActual) ? " " + anio : "") + "."
    }

    private func tituloDia(_ fecha: String, _ filas: [FilaMov]) -> String {
        guard let d = Self.iso.date(from: fecha) else { return filas.first?.dia ?? "sin fecha." }
        if Calendar.current.isDateInToday(d) { return "Hoy." }
        if Calendar.current.isDateInYesterday(d) { return "Ayer." }
        if Calendar.current.isDateInTomorrow(d) { return "Mañana." }
        let t = Self.largo.string(from: d).lowercased()
        return t.prefix(1).uppercased() + String(t.dropFirst()) + "."
    }

    private func netoDia(_ filas: [FilaMov]) -> String? {
        guard !oculto else { return nil }
        let n = filas.reduce(0.0) { s, f in
            guard !f.neutro else { return s }
            return s + (f.tipo == "income" ? f.importe : f.tipo == "expense" ? -f.importe : 0)
        }
        return abs(n) < 0.005 ? nil : CifraFin.texto(n, oculto: false, signo: true)
    }

    // Las categorías de los movimientos cargados, por nombre.
    struct CategoriaFiltro: Identifiable { let id, nombre: String }
    private var categoriasCargadas: [CategoriaFiltro] {
        var vistas = Set<String>()
        return m.filas.compactMap { f in
            guard !f.categoria.isEmpty, !f.categoriaNombre.isEmpty, vistas.insert(f.categoria).inserted else { return nil }
            return CategoriaFiltro(id: f.categoria, nombre: f.categoriaNombre)
        }
        .sorted { $0.nombre.localizedCaseInsensitiveCompare($1.nombre) == .orderedAscending }
    }

    private var filtroCategoria: some View {
        let nombre = categoriasCargadas.first { $0.id == categoria }?.nombre
        return Menu {
            Button { categoria = "" } label: {
                if categoria.isEmpty { Label("todas las categorías.", systemImage: "checkmark") } else { Text("todas las categorías.") }
            }
            ForEach(categoriasCargadas) { c in
                Button { categoria = c.id } label: {
                    if c.id == categoria { Label(c.nombre, systemImage: "checkmark") } else { Text(c.nombre) }
                }
            }
        } label: {
            HStack(spacing: 5) {
                Image(systemName: "line.3.horizontal.decrease").font(.system(size: 13, weight: .semibold))
                if let nombre { Text(nombre.lowercased()).font(Letra.pieFuerte).lineLimit(1) }
            }
            .foregroundStyle(categoria.isEmpty ? Lienzo.tinta : Lienzo.sobreOscuro)
            .padding(.horizontal, Medida.s)
            .frame(minWidth: Medida.toque, minHeight: Medida.toque)
            .background(categoria.isEmpty ? Lienzo.tarjeta : Lienzo.oscuro, in: Capsule())
        }
        .accessibilityLabel(nombre.map { "filtrando por \($0)" } ?? "filtrar por categoría")
    }

    private var mesActual: String { String(Self.iso.string(from: Date()).prefix(7)) }

    var body: some View {
        let _ = Repintes.nota("PestanaMovimientos")
        let lista = filtradas
        let gs = grupos(lista)
        HStack(spacing: Medida.xs) {
            Button("+ movimiento.") { nuevo("expense") }.buttonStyle(.capsula(.oscuro, ancho: true))
            Button("importar.") { hoja = .importar }.buttonStyle(.capsula(.blanco, ancho: true))
        }
        .padding(.top, Medida.m)
        // Al salir de Finanzas, sin filtros para la próxima vez (la pestaña ya no se desmonta).
        .onChange(of: visible) { _, v in if !v { filtro = .todo; texto = ""; categoria = "" } }
        if m.total > 0 {
            VStack(spacing: Medida.xs) {
                SegmentoCapsula(opciones: [SegmentoCapsula<Filtro>.Opcion(valor: .todo, titulo: "todo."),
                                           SegmentoCapsula<Filtro>.Opcion(valor: .gastos, titulo: "gastos."),
                                           SegmentoCapsula<Filtro>.Opcion(valor: .ingresos, titulo: "ingresos.")],
                                elegido: $filtro, sobreBlanco: false)
                HStack(spacing: Medida.xs) {
                    BuscadorCapsula(texto: $texto, placeholder: "buscar en estos movimientos")
                    filtroCategoria
                }
            }
            .padding(.top, Medida.m)
        }
        if m.porAjustar.n > 0 || !m.porAjustar.incidencias.isEmpty { AvisoPorAjustar(p: m.porAjustar) { hoja = .revisar } }
        if m.filas.isEmpty {
            TarjetaInvitacion(frase: "todavía no hay movimientos.", destacado: "añade uno o importa un extracto.", boton: "importar extracto.") { hoja = .importar }
                .padding(.top, Medida.m)
        } else if lista.isEmpty {
            EstadoVacio(texto: "nada coincide con lo que buscas entre los últimos \(m.filas.count).", icono: "buscar")
                .padding(.top, Medida.s)
        } else {
            // 3.2: perezosa (antes se creaban todas las tarjetas al entrar) y el escalonado solo en las primeras: con la
            // lista perezosa, el resto aparecía fundiéndose al hacer scroll.
            LazyVStack(alignment: .leading, spacing: 0) {
            ForEach(Array(gs.enumerated()), id: \.element.0) { i, g in
                let mes = String(g.0.prefix(7))
                let mesAntes = i > 0 ? String(gs[i - 1].0.prefix(7)) : mesActual
                if mes != mesAntes {
                    Text(tituloMes(mes)).font(Letra.seccion).foregroundStyle(Lienzo.tinta)
                        .accessibilityAddTraits(.isHeader)
                        .padding(.top, Medida.entreSecciones).padding(.horizontal, Medida.xxs)
                }
                VStack(alignment: .leading, spacing: Medida.xs) {
                    HStack(alignment: .firstTextBaseline) {
                        // 3.2: «Lunes 21.» y no «LUNES 21.».
                        Text(tituloDia(g.0, g.1))
                            .font(Letra.pieFuerte).foregroundStyle(Lienzo.tintaSecundaria)
                            .accessibilityAddTraits(.isHeader)
                            .padding(.leading, Medida.xxs)
                        Spacer()
                        if let n = netoDia(g.1) {
                            Text(n).font(Letra.pie).monospacedDigit().foregroundStyle(Lienzo.tintaSecundaria).padding(.trailing, Medida.xxs)
                        }
                    }
                    ListaMovs(filas: g.1, oculto: oculto, conDia: false, abrir: abrir)
                }
                .padding(.top, mes != mesAntes ? Medida.xs : Medida.l)
                .modifier(EscalonadoInicial(indice: i))
            }
            }
        }
        if !texto.isEmpty || filtro != .todo {
            Button("buscar en todos tus movimientos.") { hoja = .buscar }.buttonStyle(.capsula(.blanco, ancho: true))
                .padding(.top, Medida.m)
        }
        HStack(spacing: Medida.xs) {
            if m.total > m.filas.count {
                Button("ver \(min(30, m.total - m.filas.count)) más.", action: mas).buttonStyle(.capsula(.claro))
            }
            Spacer()
            // mobileFinMenu.
            Menu {
                ForEach(OpcionFinanzas.allCases) { o in Button(o.titulo) { hoja = .opcion(o) } }
            } label: {
                Text("más opciones.").font(Letra.pieFuerte).estiloEnlace().frame(minHeight: Medida.toque)
            }
        }
        .padding(.top, Medida.m)
    }
}

// MARK: - planificación.

private struct PestanaPlanificacion: View {
    let m: ModeloPlanificacion
    let ritmo: ModeloCuentas.Ritmo?
    let oculto: Bool
    @Binding var hoja: HojaFinanzas?

    private func color(_ s: String) -> Color { s == "superado" ? Lienzo.negativo : s == "aviso" ? Lienzo.aviso : Lienzo.naranja }
    private func din(_ v: Double) -> String { CifraFin.texto(v, oculto: oculto) }

    var body: some View {
        let _ = Repintes.nota("PestanaPlanificacion")
        if m.categorias.isEmpty && m.otros.isEmpty {
            TarjetaInvitacion(frase: m.ingresos != 0 ? "todo está sin asignar." : "este mes no tienes presupuestos.",
                              destacado: "reparte el mes en casillas.", boton: "repartir el mes.") { hoja = .presupuesto }
                .padding(.top, Medida.m)
        } else {
            if !m.categorias.isEmpty {
                TarjetaSeccion(titulo: "presupuestos.", enTarjeta: false) {
                    TarjetaLista(elementos: m.categorias) { cat in filaCategoria(cat) }
                }
            }
            if !m.otros.isEmpty {
                TarjetaSeccion(titulo: "otros destinos.") {
                    ForEach(Array(m.otros.enumerated()), id: \.offset) { i, a in
                        FilaDato(etiqueta: a.label, valor: din(a.amount), separador: i < m.otros.count - 1)
                    }
                    Text("Cuentan como repartido; sin categoría no se puede seguir su gasto.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        .padding(.top, Medida.xs)
                }
            }
            BotonFin(texto: "editar presupuestos.", acento: true) { hoja = .presupuesto }.padding(.top, Medida.l)
        }
        // El ritmo del gasto va con el plan del mes; en cuentas y en resumen se repetía (30-12).
        if let r = ritmo {
            TarjetaSeccion(titulo: "ritmo.") {
                VStack(alignment: .leading, spacing: Medida.xxs) {
                    textoRitmo(r).font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
                    if let p = r.previsto, p != 0 {
                        Text("A este ritmo, unos \(din(p)) a final de mes.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                    }
                }
            }
            .padding(.bottom, Medida.s)
        }
        Button("¿me lo puedo permitir?") { hoja = .permitir }.buttonStyle(.capsula(.blanco, ancho: true)).padding(.top, Medida.xs)
    }

    private func textoRitmo(_ r: ModeloCuentas.Ritmo) -> Text {
        var t = Text(din(r.gasto)).fontWeight(.semibold) + Text(" gastados hasta hoy")
        if r.antes != 0 {
            let dif = (oculto ? "•••" : FormatoFin.dinero(abs(r.dif))) + (r.dif > 0 ? " más" : " menos")
            t = t + Text(", ") + Text(dif).foregroundColor(r.dif > 0 ? Lienzo.negativo : Lienzo.positivo) + Text(" que a día \(r.dia) de \(r.mesPasado)")
        }
        return t + Text(".")
    }

    private func filaCategoria(_ cat: ModeloPlanificacion.Categoria) -> some View {
        let sub = [cat.refunded > 0 ? "\(din(cat.refunded)) devueltos" : nil, "el mes pasado \(din(cat.lastMonth))", cat.casillas > 1 ? "\(cat.casillas) casillas" : nil]
            .compactMap { $0 }.joined(separator: ", ")
        return VStack(alignment: .leading, spacing: Medida.xs) {
            HStack(alignment: .center, spacing: Medida.s) {
                IconoCategoria(icono: cat.icono, color: cat.color, tam: Medida.icono)
                VStack(alignment: .leading, spacing: 1) {
                    Text(cat.nombre).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta).lineLimit(1)
                    Text("plan. \(din(cat.planned))").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                }
                Spacer(minLength: Medida.xs)
                VStack(alignment: .trailing, spacing: 1) {
                    Text(din(cat.spent)).font(Letra.numero).foregroundStyle(Lienzo.tinta)
                    Text("de \(din(cat.available))").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                }
            }
            BarraFina(valor: min(100, max(2, cat.percentage)) / 100, color: color(cat.status))
            HStack(alignment: .firstTextBaseline) {
                Text(sub + ".").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(2)
                Spacer(minLength: Medida.xs)
                Text(oculto ? "•••" : cat.estado).font(Letra.pieFuerte).foregroundStyle(cat.status == "superado" ? Lienzo.negativo : Lienzo.tinta)
            }
        }
        .padding(.vertical, Medida.s)
        .accessibilityElement(children: .combine)
        .accessibilityValue("\(Int(cat.percentage.rounded())) por ciento gastado.")
    }
}

// MARK: - resumen.

private struct PestanaResumen: View {
    let m: ModeloResumen
    let oculto: Bool
    @Binding var hoja: HojaFinanzas?
    let logos: LogosFinanzas
    let web: () -> Void

    private func din(_ v: Double) -> String { CifraFin.texto(v, oculto: oculto) }
    private func pctSinMas(_ v: Double) -> String { FormatoFin.pct(v).replacingOccurrences(of: "+", with: "") }

    var body: some View {
        let _ = Repintes.nota("PestanaResumen")
        panelMes("este mes.", m.esteMes, conSueldo: true)
        panelMes("mes anterior.", m.mesAnterior, conSueldo: false)
        GastosPorCategoriaView(oculto: oculto)
        panelAhorro
        panelPrevision
        panelObjetivo
        panelRentabilidad
        panelSuscripciones
    }

    private func cifra(_ t: String, negativa: Bool = false) -> some View {
        CifraGrande(texto: t, tono: negativa ? Lienzo.negativo : nil)
    }

    private func barra(_ nombre: String, _ v: Double, _ falta: Double, _ max: Double, color: Color) -> some View {
        HStack(spacing: Medida.xs) {
            Text(nombre).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).frame(width: 44, alignment: .leading)
            BarraFina(valor: v / max, color: color, falta: falta / max)
            Text(din(v)).font(Letra.pieFuerte).monospacedDigit().foregroundStyle(Lienzo.tinta)
        }
        .accessibilityElement(children: .combine)
    }

    private func panelMes(_ titulo: String, _ mes: ModeloResumen.Mes, conSueldo: Bool) -> some View {
        let neto = mes.entra - mes.sale
        let max = Swift.max(mes.entra + mes.falta, mes.sale, mes.sueldo, 1)
        return TarjetaSeccion(titulo: titulo, detalle: mes.nombre + ".", arriba: titulo == "este mes." ? Medida.m : Medida.entreSecciones) {
            VStack(alignment: .leading, spacing: Medida.xs) {
                cifra(oculto ? "•••" : (neto >= 0 ? "+" : "−") + FormatoFin.dinero(abs(neto)), negativa: neto < 0)
                Text((neto >= 0 ? "te queda" : "has gastado más de lo que ha entrado") + (mes.falta > 0 ? ", y aún falta por entrar \(din(mes.falta)) del sueldo previsto" : "") + ".")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                VStack(spacing: Medida.xs) {
                    barra("entra.", mes.entra, mes.falta, max, color: Lienzo.positivo)
                    barra("sale.", mes.sale, 0, max, color: Lienzo.naranja)
                }
                .padding(.top, Medida.xxs)
                if conSueldo && mes.sueldo != 0 { FilaDato(etiqueta: "sueldo previsto.", valor: din(mes.sueldo), separador: false) }
            }
        }
    }

    private var panelAhorro: some View {
        let a = m.ahorro
        let anterior = a.meses.last
        let conAnio = (a.meses.first?.anio).map { $0 != a.anioActual } ?? false
        let desde = a.meses.first.map { $0.nombre + (conAnio ? " de \($0.anio)" : "") } ?? ""
        let nota: String = {
            guard let anterior else { return "Aparece al cerrar el primer mes con movimientos." }
            return "de lo que entró en \(anterior.nombre), el último mes cerrado" + (a.media.map { ", frente a un \(pctSinMas($0)) de media desde \(desde)" } ?? "") + "."
        }()
        return TarjetaSeccion(titulo: "tasa de ahorro.", detalle: anterior.map { $0.nombre + "." } ?? "de lo que entra.") {
            VStack(alignment: .leading, spacing: Medida.xs) {
                cifra(anterior == nil ? "sin datos" : anterior!.tasa == nil ? "sin ingresos" : pctSinMas(anterior!.tasa!), negativa: (anterior?.tasa ?? 0) < 0)
                Text(nota).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                VStack(spacing: Medida.xs) {
                    ForEach(Array(a.meses.reversed().enumerated()), id: \.offset) { _, x in filaAhorro(x, conAnio: conAnio, enCurso: false) }
                    filaAhorro(a.enCurso, conAnio: conAnio, enCurso: true)
                }
                .padding(.top, Medida.xxs)
            }
        }
    }

    private func filaAhorro(_ x: ModeloResumen.MesAhorro, conAnio: Bool, enCurso: Bool) -> some View {
        let ancho = x.tasa.map { Swift.max(2, Swift.min(100, abs($0))) } ?? 0
        let neg = (x.tasa ?? 0) < 0
        return HStack(spacing: Medida.xs) {
            Text(x.nombre + (conAnio ? " \(x.anio)" : "") + (enCurso ? ", en curso" : "") + ".")
                .font(Letra.pie).foregroundStyle(enCurso ? Lienzo.tintaSecundaria : Lienzo.tinta).frame(width: 116, alignment: .leading).lineLimit(1).minimumScaleFactor(0.8)
            BarraFina(valor: ancho / 100, color: neg ? Lienzo.negativo : (enCurso ? Lienzo.tintaTerciaria : Lienzo.positivo))
            Text(x.tasa == nil ? "sin ingresos" : pctSinMas(x.tasa!)).font(Letra.pieFuerte).monospacedDigit()
                .foregroundStyle(neg ? Lienzo.negativo : Lienzo.tinta).frame(width: 78, alignment: .trailing)
        }
        .accessibilityElement(children: .combine)
    }

    private var panelObjetivo: some View {
        let o = m.objetivo
        let frase: String = {
            if o.objetivo == 0 { return "Tu patrimonio es de \(din(o.actual)). Ponte un objetivo para ver cuándo llegas." }
            if o.conseguido { return "Objetivo conseguido: tienes \(din(o.actual)) de \(din(o.objetivo))." }
            if o.ritmo <= 0 { return "A este ritmo no llegas: en los últimos meses tu patrimonio \(o.ritmo < 0 ? "baja" : "no crece"). Te faltan \(din(o.objetivo - o.actual))." }
            let n = o.mesesHasta ?? 0
            return "Al ritmo de los últimos meses (\(din(o.ritmo)) al mes) llegarías en \(n) \(n == 1 ? "mes" : "meses"). Te faltan \(din(o.objetivo - o.actual))."
        }()
        return TarjetaSeccion(titulo: "camino al objetivo.", accion: (o.objetivo != 0 ? "cambiar." : "poner objetivo.", { hoja = .objetivo })) {
            VStack(alignment: .leading, spacing: Medida.xs) {
                if o.objetivo > 0 {
                    let parte = max(0, min(1, o.actual / o.objetivo))
                    HStack(spacing: Medida.s) {
                        BarraFina(valor: parte, color: Lienzo.naranja)
                        Text(oculto ? "•••" : "\(Int(parte * 100)) %").font(Letra.pieFuerte).monospacedDigit().foregroundStyle(Lienzo.tinta)
                    }
                }
                Text(frase).font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                if o.puntos.count < 2 {
                    Text("La previsión aparece en cuanto haya un par de meses de movimientos.").font(Letra.pie).foregroundStyle(Lienzo.tintaTerciaria)
                } else if !oculto {
                    GraficaObjetivo(o: o).frame(height: 140).padding(.top, Medida.xs)
                }
            }
        }
    }

    // Cuánto rinde cada inversión; cuánto hay en cada sitio está en «todo tu dinero.» (cuentas.).
    @ViewBuilder private var panelRentabilidad: some View {
        let filas = m.activos.filter { !$0.ficha.isEmpty }
        if !filas.isEmpty {
            TarjetaSeccion(titulo: "rentabilidad.") {
                ForEach(Array(filas.enumerated()), id: \.offset) { i, f in
                    Button { hoja = .inversion(f.ficha) } label: {
                        HStack(alignment: .center, spacing: Medida.xs) {
                            Text(f.nombre + ".").font(Letra.cuerpo).foregroundStyle(Lienzo.tinta).lineLimit(1)
                            FlechaFila()
                            Spacer()
                            variacion(f)
                        }
                        .frame(minHeight: 48)
                        .overlay(alignment: .bottom) { if i < filas.count - 1 { Rectangle().fill(Lienzo.filo).frame(height: 1) } }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.pulsable(0.98))
                    .accessibilityElement(children: .combine)
                    .accessibilityHint("abrir la ficha de la inversión.")
                }
            }
        }
    }

    private func variacion(_ f: ModeloResumen.Activo) -> some View {
        let p = f.pct ?? 0
        return Text(oculto ? "•••" : f.pct.map { FormatoFin.pct($0) } ?? "sin datos").font(Letra.numero).monospacedDigit()
            .foregroundStyle(oculto || f.pct == nil || abs(p) < 0.05 ? Lienzo.tintaSecundaria : p > 0 ? Lienzo.positivo : Lienzo.negativo)
    }

    private var panelSuscripciones: some View {
        let mes = m.suscripciones.reduce(0) { $0 + ($1.alMes ?? $1.importe) }
        let media = m.suscripciones.contains { !($0.cuando ?? "").isEmpty } ? " de media" : ""
        return TarjetaSeccion(titulo: "suscripciones y fijos.", accion: ("gestionar.", { hoja = .gestor })) {
            VStack(alignment: .leading, spacing: Medida.s) {
                Text("\(din(mes)) al mes\(media), \(din(mes * 12)) al año.").font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                if m.suscripciones.isEmpty {
                    Text("No tienes suscripciones ni gastos fijos activos.").font(Letra.pie).foregroundStyle(Lienzo.tintaTerciaria)
                } else {
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: Medida.xs), GridItem(.flexible(), spacing: Medida.xs)], spacing: Medida.xs) {
                        ForEach(m.suscripciones) { x in
                            Button { hoja = .gestor } label: {
                                VStack(alignment: .leading, spacing: Medida.xxs) {
                                    LogoSuscripcion(id: x.id, titulo: x.titulo, logos: logos, lado: 28)
                                    Text(x.titulo).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta).lineLimit(1)
                                    Text(din(x.importe)).font(Letra.numero).foregroundStyle(Lienzo.tinta)
                                    Text(x.faltan == 0 ? "hoy." : x.faltan == 1 ? "mañana." : (x.cuando ?? "").isEmpty ? "día \(x.dia), en \(x.faltan) días." : (x.cuando ?? "") + ".")
                                        .font(Letra.pie).foregroundStyle(x.faltan <= 3 ? Lienzo.naranjaProfundo : Lienzo.tintaSecundaria)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(Medida.s)
                                .background(Lienzo.fondo, in: RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
                                .contentShape(RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
                            }
                            .buttonStyle(.pulsable)
                            .accessibilityHint("gestionar suscripciones.")
                        }
                    }
                }
            }
        }
    }

    private var panelPrevision: some View {
        let p = m.prevision
        var filas: [(String, String)] = [("fijos que quedan.", din(p.fijos))]
        if let v = p.programados, v != 0 { filas.append(("gastos programados.", din(v))) }
        if let v = p.planes, v != 0 { filas.append(("planes por pagar.", din(v))) }
        if p.variable != 0 { filas.append(("gasto normal hasta fin de mes.", din(p.variable))) }
        if p.porEntrar != 0 { filas.append(("sueldo por entrar.", din(p.porEntrar))) }
        if let col = p.colchon { filas.append(("colchón.", String(format: "%.1f", col).replacingOccurrences(of: ".", with: ",") + " meses")) }
        if !p.top.isEmpty { filas.append(("donde más gastas.", p.top)) }
        return TarjetaSeccion(titulo: "fin de mes.", detalle: "previsión.") {
            VStack(alignment: .leading, spacing: Medida.xs) {
                cifra(din(p.fin), negativa: p.fin < 0)
                Text("en tus cuentas el día \(p.ultimoDia), contando lo ya comprometido\(p.variable != 0 ? ", tu gasto normal" : "")\(p.porEntrar != 0 ? " y el sueldo por entrar" : "").")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                VStack(spacing: 0) {
                    ForEach(Array(filas.enumerated()), id: \.offset) { i, f in FilaDato(etiqueta: f.0, valor: f.1, separador: i < filas.count - 1) }
                }
            }
        }
        .padding(.bottom, Medida.xs)
    }
}

// finResGraficaObjetivo: lo real en naranja, la previsión a este ritmo en naranja discontinuo, la raya del objetivo en
// gris. Se dibuja de izquierda a derecha al aparecer.
private struct GraficaObjetivo: View {
    let o: ModeloResumen.Objetivo
    @State private var visto: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento

    var body: some View {
        Canvas { ctx, size in
            let reales = o.puntos.map(\.valor)
            let horizonte = o.mesesHasta.map { min($0, 36) } ?? 12
            let proy = (1...max(horizonte, 1)).map { o.actual + o.ritmo * Double($0) }
            var todos = reales + proy
            if o.objetivo > 0 { todos.append(o.objetivo) }
            var lo = todos.min() ?? 0, hi = todos.max() ?? 1
            let hueco = (hi - lo) * 0.12 != 0 ? (hi - lo) * 0.12 : (abs(hi) * 0.1 != 0 ? abs(hi) * 0.1 : 100)
            lo -= hueco; hi += hueco
            let total = Double(reales.count - 1 + proy.count)
            let x = { (i: Double) in CGFloat(i / total) * size.width }
            let y = { (v: Double) in size.height - CGFloat((v - lo) / (hi - lo)) * size.height }
            var real = Path()
            for (i, v) in reales.enumerated() {
                let p = CGPoint(x: x(Double(i)), y: y(v))
                if i == 0 { real.move(to: p) } else { real.addLine(to: p) }
            }
            let i0 = Double(reales.count - 1)
            var area = real
            area.addLine(to: CGPoint(x: x(i0), y: size.height)); area.addLine(to: CGPoint(x: 0, y: size.height)); area.closeSubpath()
            ctx.fill(area, with: .color(Lienzo.naranjaSuave))
            if o.objetivo > 0 {
                var l = Path(); l.move(to: CGPoint(x: 0, y: y(o.objetivo))); l.addLine(to: CGPoint(x: size.width, y: y(o.objetivo)))
                ctx.stroke(l, with: .color(Lienzo.tintaTerciaria), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
            }
            var hoy = Path(); hoy.move(to: CGPoint(x: x(i0), y: 0)); hoy.addLine(to: CGPoint(x: x(i0), y: size.height))
            ctx.stroke(hoy, with: .color(Lienzo.filoFuerte), lineWidth: 1)
            ctx.stroke(real, with: .color(Lienzo.naranja), style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            var prev = Path(); prev.move(to: CGPoint(x: x(i0), y: y(o.actual)))
            for (k, v) in proy.enumerated() { prev.addLine(to: CGPoint(x: x(i0 + Double(k + 1)), y: y(v))) }
            ctx.stroke(prev, with: .color(Lienzo.naranja.opacity(0.5)), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [4, 5]))
            ctx.fill(Path(ellipseIn: CGRect(x: x(i0) - 3.5, y: y(o.actual) - 3.5, width: 7, height: 7)), with: .color(Lienzo.naranja))
        }
        .mask(alignment: .leading) {
            GeometryReader { g in Rectangle().frame(width: g.size.width * visto) }
        }
        .onAppear { withAnimation(Muelle.o(Muelle.suave, reducido: sinMovimiento).delay(0.1)) { visto = 1 } }
        .accessibilityLabel("Patrimonio de los últimos meses y su previsión" + (o.fecha.isEmpty ? "." : ", llegarías al objetivo en \(o.fecha)."))
    }
}

extension Color {
    // Colores de categoría guardados como «#rrggbb» (financeProCategoryColor). En tinta, su gris (Grises.deColor).
    init(hexWeb: String) {
        let h = hexWeb.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        self = Color.deUsuario(UInt32(h, radix: 16) ?? 0x78716c)
    }
}

// 3.9.0: qué estado de los datos de Finanzas ya pasó por el motor JS (prepararFinanzas y la salud y suscripciones
// detectadas de cuentas), guardado entre arranques: la huella son los bytes de las claves de Finanzas y el día (las
// cifras dependen de «hoy»). Si coincide, no hace falta arrancar JavaScriptCore.
enum VigenciaFinanzas {
    private static let formato: DateFormatter = {
        let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f
    }()

    // La huella recorre todos los bytes de Finanzas: nunca en el hilo que pinta.
    static func fuera<T: Sendable>(_ f: @escaping @Sendable () -> T) async -> T { await Task.detached(priority: .userInitiated, operation: f).value }

    static func huella(_ doc: DocumentoBitacora) -> String {
        var h = SHA256()
        for k in MotorFinanzas.claves { h.update(data: doc.bytes(de: k) ?? Data()); h.update(data: Data([0])) }
        h.update(data: Data(formato.string(from: Date()).utf8))
        return h.finalize().map { String(format: "%02x", $0) }.joined()
    }

    private static func clave(_ que: String, _ uid: String?) -> String { "bitacora-fin-\(que)-\(uid ?? "")" }
    static func preparado(_ doc: DocumentoBitacora, uid: String?) -> Bool { UserDefaults.standard.string(forKey: clave("preparado", uid)) == huella(doc) }
    static func marcarPreparado(_ doc: DocumentoBitacora, uid: String?) { UserDefaults.standard.set(huella(doc), forKey: clave("preparado", uid)) }
    static func extrasVigentes(_ doc: DocumentoBitacora, uid: String?) -> Bool { UserDefaults.standard.string(forKey: clave("extras", uid)) == huella(doc) }
    static func marcarExtras(_ doc: DocumentoBitacora, uid: String?) { UserDefaults.standard.set(huella(doc), forKey: clave("extras", uid)) }
    // Al salir se borra la copia que estas huellas daban por buena.
    static func olvidar(_ uid: String) { for q in ["preparado", "extras"] { UserDefaults.standard.removeObject(forKey: clave(q, uid)) } }
}
