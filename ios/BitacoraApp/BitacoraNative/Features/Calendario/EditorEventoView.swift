import SwiftUI

struct EditorEvento: Identifiable, Equatable {
    let id: String
    let nuevo: Bool
    var fecha: LocalDay
    var hora: String?
    var titulo = ""
    var lugar = ""
    var notas = ""
    // «Solo ese día» de una serie: `id` es el del evento suelto que se va a crear y esto, la serie de la que sale.
    var sueltoDe: String? = nil
}

// «Se repite» tal como se elige en el editor.
struct ReglaEditor: Equatable {
    var cada = ""
    var dias: Set<Int> = []
    var conHasta = false
    var hasta = Date()

    // Los días y la fecha solo cuentan si se usan.
    static func == (a: ReglaEditor, b: ReglaEditor) -> Bool {
        a.cada == b.cada && (a.cada != "semana" || a.dias == b.dias)
            && (a.cada.isEmpty || (a.conHasta == b.conHasta && (!a.conHasta || a.hasta == b.hasta)))
    }

    static let opciones: [(String, String)] = [("", "no se repite."), ("dia", "cada día."), ("semana", "cada semana."), ("mes", "cada mes."), ("anio", "cada año.")]
}

struct EditorEventoView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let inicial: EditorEvento

    @State private var titulo: String
    @State private var lugar: String
    @State private var notas: String
    @State private var fecha: Date
    @State private var conHora: Bool
    @State private var hora: Date
    // Hora de fin en `endTime`, como los eventos que la web importa de un .ics o comparte (social.js). Sin ella vale
    // «hasta las HH:MM» de las notas, lo que escribe Apuntar.
    @State private var conFin = false
    @State private var fin: Date
    @State private var finInicial: String?
    @State private var guardando = false
    @State private var confirmarBorrado = false
    @State private var descartar = false
    @State private var error: String?
    @FocusState private var enfocado: Bool
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    // Tipo de ocio explícito (ValorarOcio): con él, Bitácora crea «valorar …» tres horas después del final.
    @State private var ocio = ""
    @State private var ocioInicial = ""
    @State private var ocioTocado = false
    // 3.7: la categoría de la web (`eventType`); vacía hasta que se elige o se lee la del evento.
    @State private var categoria = ""
    @State private var categoriaInicial = ""
    @State private var categoriaTocada = false
    @State private var regla = ReglaEditor()
    @State private var reglaInicial = ReglaEditor()
    @State private var avisos: Set<Int> = [60]
    @State private var avisosIniciales: Set<Int> = [60]
    // Hasta leer lo guardado no se sabe si se repite: guardar antes movería la fecha de una serie como la de un evento.
    @State private var leido = false
    static let opcionesOcio: [(String, String)] = [("", "nada."), ("movie", "película."), ("series", "serie."), ("concierto", "concierto."),
                                                   ("teatro", "teatro."), ("book", "libro."), ("game", "videojuego.")]

    private static var cal: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = CalendarioBitacora.madrid.zona
        return c
    }

    init(inicial: EditorEvento) {
        self.inicial = inicial
        _titulo = State(initialValue: inicial.titulo)
        _lugar = State(initialValue: inicial.lugar)
        _notas = State(initialValue: inicial.notas)
        let f = Self.cal.date(from: DateComponents(year: inicial.fecha.year, month: inicial.fecha.month, day: inicial.fecha.day, hour: 12)) ?? Date()
        _fecha = State(initialValue: f)
        let p = (inicial.hora ?? "").split(separator: ":").compactMap { Int($0) }
        _conHora = State(initialValue: p.count >= 2)
        let h = p.count >= 2 ? (Self.cal.date(bySettingHour: p[0], minute: p[1], second: 0, of: f) ?? f) : (Self.cal.date(bySettingHour: 10, minute: 0, second: 0, of: f) ?? f)
        _hora = State(initialValue: h)
        _fin = State(initialValue: h.addingTimeInterval(2 * 3600))
    }

    // Bitácora 2.0: hoja sobre el lienzo, campos en tarjetas blancas, el día y la hora en filas limpias, el ocio en
    // chips y «guardar.» en cápsula negra pegada abajo.
    var body: some View {
        VStack(spacing: 0) {
            barraSuperior
            ScrollView {
                VStack(alignment: .leading, spacing: Medida.m) {
                    VStack(spacing: 0) {
                        campo("qué es.", texto: $titulo).focused($enfocado)
                        SeparadorFila(sangria: 0)
                        campo("dónde.", texto: $lugar)
                        SeparadorFila(sangria: 0)
                        TextField("", text: $notas, prompt: Text("notas.").foregroundColor(Lienzo.tintaTerciaria), axis: .vertical)
                            .lineLimit(1...4)
                            .font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
                            .padding(.vertical, Medida.s)
                    }
                    .tarjeta(relleno: Medida.rellenoTarjeta)

                    EtiquetaSeccion(texto: "cuándo").padding(.top, Medida.xs)
                    VStack(spacing: 0) {
                        fila("día.") { DatePicker("día.", selection: $fecha, displayedComponents: .date).labelsHidden() }
                        SeparadorFila(sangria: 0)
                        interruptor("a una hora.", $conHora)
                        if conHora {
                            SeparadorFila(sangria: 0)
                            fila("empieza.") { DatePicker("hora.", selection: $hora, displayedComponents: .hourAndMinute).labelsHidden() }
                                .transition(.opacity)
                            SeparadorFila(sangria: 0)
                            interruptor("hasta una hora.", $conFin).transition(.opacity)
                            if conFin {
                                SeparadorFila(sangria: 0)
                                fila("acaba.") { DatePicker("acaba.", selection: $fin, displayedComponents: .hourAndMinute).labelsHidden() }
                                    .transition(.opacity)
                            }
                        }
                    }
                    .tarjeta(relleno: Medida.rellenoTarjeta)
                    .environment(\.locale, Locale(identifier: "es_ES"))

                    if inicial.sueltoDe == nil { seccionRepite }
                    if conHora { seccionAvisos.transition(.opacity) }

                    EtiquetaSeccion(texto: "categoría").padding(.top, Medida.xs)
                    filaCategorias(CategoriaEvento.lista, elegida: CategoriaEvento.deportes.contains(categoria) ? "deportes" : categoria)
                    if categoria == "deportes" || CategoriaEvento.deportes.contains(categoria) {
                        filaCategorias(["deportes"] + CategoriaEvento.deportes, elegida: categoria)
                            .transition(.opacity)
                    }

                    EtiquetaSeccion(texto: "de ocio").padding(.top, Medida.xs)
                    ScrollView(.horizontal) {
                        HStack(spacing: Medida.xs) {
                            ForEach(Self.opcionesOcio, id: \.0) { o in
                                let on = ocio == o.0
                                Button {
                                    guard !on else { return }
                                    Haptica.seleccion()
                                    withAnimation(Muelle.o(Muelle.rapido, reducido: sinMovimiento)) { ocio = o.0; ocioTocado = true }
                                } label: {
                                    Chip(texto: o.1, tono: on ? .oscuro : .blanco).frame(minHeight: Medida.toque)
                                }
                                .buttonStyle(.pulsable(0.92))
                                .accessibilityAddTraits(on ? .isSelected : [])
                            }
                        }
                        .padding(.horizontal, Medida.margen)
                    }
                    .scrollIndicators(.hidden)
                    .padding(.horizontal, -Medida.margen)
                    if !ocio.isEmpty {
                        Text("tres horas después de que acabe, bitácora te pondrá «valorar \(ValorarOcio.nombre(ocio))» en el plan.")
                            .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                            .padding(.horizontal, Medida.xxs)
                            .transition(.opacity)
                    }

                    if let error {
                        Text(error).font(Letra.pie).foregroundStyle(Lienzo.negativo).padding(.horizontal, Medida.xxs)
                    }

                    if !inicial.nuevo {
                        Button { confirmarBorrado = true } label: {
                            Text("borrar evento.").foregroundStyle(Lienzo.negativo)
                        }
                        .buttonStyle(.capsula(.blanco, ancho: true))
                        .padding(.top, Medida.l)
                    }
                }
                .padding(.horizontal, Medida.margen)
                .padding(.top, Medida.xs)
                .padding(.bottom, Medida.l)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Button(guardando ? "guardando…" : "guardar.") { Task { await guardar() } }
                    .buttonStyle(.capsula(.oscuro, ancho: true))
                    .disabled(guardando || limpio(titulo).isEmpty || !(inicial.nuevo || leido))
                    .padding(.horizontal, Medida.margen)
                    .padding(.vertical, Medida.xs)
                    .background(Lienzo.fondo)
            }
        }
        .fondoLienzo()
        .tint(Lienzo.naranja)
        .animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento), value: ocio.isEmpty)
        .animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento), value: categoria)
        .confirmationDialog(!reglaInicial.cada.isEmpty ? "¿borrar toda la serie, también lo pasado?" : "¿borrar este evento?", isPresented: $confirmarBorrado, titleVisibility: .visible) {
            Button("borrar.", role: .destructive) { Task { await enviar(borrado) } }
            Button("cancelar.", role: .cancel) {}
        }
        .onAppear { if inicial.nuevo { enfocado = true } }
        .onChange(of: fecha) { antes, ahora in
            // Una semanal de un solo día, el de su fecha, sigue a la fecha.
            if regla.cada == "semana", regla.dias == [Repeticion.diaSemana(Self.dia(antes))] { regla.dias = [Repeticion.diaSemana(Self.dia(ahora))] }
        }
        .onChange(of: titulo) { _, t in
            guard inicial.nuevo, !ocioTocado else { return }
            ocio = ValorarOcio.clase(["title": .string(t)]) ?? ""
        }
        .task {
            defer { leido = true }
            guard !inicial.nuevo, !leido, let doc = await c.documentoVisible(),
                  let e = (((try? doc.valor(de: "entries")) ?? nil)?.lista ?? []).first(where: { $0["id"]?.comoId == (inicial.sueltoDe ?? inicial.id) })?.objeto else { return }
            leerRegla(e)
            let t = e["eventType"]?.texto ?? ""
            categoriaInicial = t
            if !categoriaTocada { categoria = t }
            let v = ValorarOcio.clase(e) ?? ""
            if !ocioTocado { ocio = v }
            ocioInicial = v
            if let f = ValorarOcio.horaFin(e), let m = ValorarOcio.minutos(f) {
                finInicial = e["endTime"]?.texto.flatMap { $0.isEmpty ? nil : $0 }
                fin = Self.cal.date(bySettingHour: m / 60, minute: m % 60, second: 0, of: fecha) ?? fin
                conFin = true
            }
        }
        .preguntarAlDescartar(cambiado, preguntar: $descartar) { cerrar() }
        .presentationDetents([.large])
    }

    // Cerrar a la izquierda y el título en el centro, como las hojas del sistema pero con las piezas de la casa.
    private var barraSuperior: some View {
        ZStack {
            Text(inicial.nuevo ? "nuevo evento." : "evento.")
                .font(Letra.seccion).foregroundStyle(Lienzo.tinta)
                .accessibilityAddTraits(.isHeader)
            HStack {
                BotonRedondo(sistema: "xmark", tono: .sutil, tamano: 34, etiqueta: "cancelar") {
                    if cambiado { descartar = true } else { cerrar() }
                }
                Spacer()
            }
        }
        .padding(.horizontal, Medida.margen - 6)
        .padding(.top, Medida.s)
        .padding(.bottom, Medida.xxs)
    }

    private func campo(_ placeholder: String, texto: Binding<String>) -> some View {
        TextField("", text: texto, prompt: Text(placeholder).foregroundColor(Lienzo.tintaTerciaria))
            .font(Letra.cuerpo)
            .foregroundStyle(Lienzo.tinta)
            .frame(minHeight: Medida.alturaControl + 4)
    }

    private func fila<Control: View>(_ titulo: String, @ViewBuilder control: () -> Control) -> some View {
        HStack(spacing: Medida.xs) {
            Text(titulo).font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
            Spacer(minLength: Medida.xs)
            control()
        }
        .frame(minHeight: Medida.alturaControl + 4)
    }

    private func interruptor(_ titulo: String, _ valor: Binding<Bool>) -> some View {
        Toggle(isOn: valor.animation(Muelle.o(Muelle.rapido, reducido: sinMovimiento))) {
            Text(titulo).font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
        }
        .tint(Lienzo.naranja)
        .sensoryFeedback(.impact(weight: .light, intensity: 0.7), trigger: valor.wrappedValue)
        .frame(minHeight: Medida.alturaControl + 4)
    }

    // Fila deslizable de categorías con su símbolo, como el selector de la web.
    private func filaCategorias(_ tipos: [String], elegida: String) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: Medida.xs) {
                ForEach(tipos, id: \.self) { t in
                    let on = elegida == t
                    Button {
                        guard !on else { return }
                        Haptica.seleccion()
                        withAnimation(Muelle.o(Muelle.rapido, reducido: sinMovimiento)) { categoria = t; categoriaTocada = true }
                    } label: {
                        HStack(spacing: 6) {
                            Image(CategoriaEvento.imagen(t)).resizable().scaledToFit().frame(width: 13, height: 13)
                            Text(CategoriaEvento.nombre(t) + ".").font(Letra.pieFuerte).lineLimit(1)
                        }
                        .padding(.horizontal, 11).frame(height: 30)
                        .foregroundStyle(on ? Lienzo.sobreOscuro : Lienzo.tinta)
                        .background(on ? Lienzo.oscuro : Lienzo.tarjeta, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .frame(minHeight: Medida.toque)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.pulsable(0.92))
                    .accessibilityLabel(CategoriaEvento.nombre(t))
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(.horizontal, Medida.margen)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -Medida.margen)
    }

    private func limpio(_ s: String, _ max: Int = 500) -> String { String(s.trimmingCharacters(in: .whitespacesAndNewlines).prefix(max)) }

    private static func dia(_ f: Date) -> LocalDay {
        let d = cal.dateComponents([.year, .month, .day], from: f)
        return LocalDay(year: d.year!, month: d.month!, day: d.day!)!
    }

    private func leerRegla(_ e: [String: JSONValue]) {
        avisos = Set(Repeticion.avisos(e))
        avisosIniciales = avisos
        guard inicial.sueltoDe == nil, let r = Repeticion.regla(e) else { return }
        regla.cada = r["cada"]?.texto ?? ""
        if regla.cada == "semana" { regla.dias = Set(Repeticion.diasSemana(e)) }
        if let h = r["hasta"]?.texto.flatMap(LocalDay.init(iso:)) {
            regla.conHasta = true
            regla.hasta = Self.cal.date(from: DateComponents(year: h.year, month: h.month, day: h.day, hour: 12)) ?? regla.hasta
        }
        reglaInicial = regla
    }

    @ViewBuilder private var seccionRepite: some View {
        EtiquetaSeccion(texto: "se repite").padding(.top, Medida.xs)
        filaChips(ReglaEditor.opciones.map { ($0.0, $0.1) }, activa: { regla.cada == $0 }) { k in
            regla.cada = k
            if k == "semana", regla.dias.isEmpty { regla.dias = [Repeticion.diaSemana(Self.dia(fecha))] }
            if !regla.conHasta { regla.hasta = max(regla.hasta, fecha) }
        }
        if regla.cada == "semana" {
            filaChips([1, 2, 3, 4, 5, 6, 0].map { ($0, Repeticion.nombresDias[$0] + ".") }, activa: { regla.dias.contains($0) }) { n in
                // Al menos un día: sin ninguno no habría serie.
                if regla.dias.contains(n) { if regla.dias.count > 1 { regla.dias.remove(n) } } else { regla.dias.insert(n) }
            }
            .transition(.opacity)
        }
        if !regla.cada.isEmpty {
            VStack(spacing: 0) {
                interruptor("hasta un día.", $regla.conHasta)
                if regla.conHasta {
                    SeparadorFila(sangria: 0)
                    fila("último día.") { DatePicker("último día.", selection: $regla.hasta, displayedComponents: .date).labelsHidden() }
                        .transition(.opacity)
                }
            }
            .tarjeta(relleno: Medida.rellenoTarjeta)
            .environment(\.locale, Locale(identifier: "es_ES"))
            .transition(.opacity)
            if ["mes", "anio"].contains(regla.cada), Self.dia(fecha).day > 28 {
                Text("si un mes no tiene ese día, cae en el último.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                    .padding(.horizontal, Medida.xxs)
            }
        }
    }

    @ViewBuilder private var seccionAvisos: some View {
        // Los minutos que no están en la lista (los puede poner la web o el conector) también se ven, para poder quitarlos.
        let minutos = Set(Repeticion.opcionesAviso.map(\.minutos)).union(avisosIniciales).sorted()
        EtiquetaSeccion(texto: "avisos").padding(.top, Medida.xs)
        filaChips(minutos.map { ($0, Repeticion.textoAvisos([$0]) + ".") }, activa: { avisos.contains($0) }) { n in
            if avisos.contains(n) { avisos.remove(n) } else { avisos.insert(n) }
        }
    }

    private func filaChips<K: Hashable>(_ opciones: [(K, String)], activa: @escaping (K) -> Bool, tocar: @escaping (K) -> Void) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: Medida.xs) {
                ForEach(opciones, id: \.0) { o in
                    Button {
                        Haptica.seleccion()
                        withAnimation(Muelle.o(Muelle.rapido, reducido: sinMovimiento)) { tocar(o.0) }
                    } label: {
                        Chip(texto: o.1, tono: activa(o.0) ? .oscuro : .blanco).frame(minHeight: Medida.toque)
                    }
                    .buttonStyle(.pulsable(0.92))
                    .accessibilityAddTraits(activa(o.0) ? .isSelected : [])
                }
            }
            .padding(.horizontal, Medida.margen)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -Medida.margen)
    }

    private var borrado: OperacionBitacora {
        if let serie = inicial.sueltoDe { return SeriesOp.opSoltar(serie: serie, dia: inicial.fecha) }
        return reglaInicial.cada.isEmpty ? .borrarEntrada(id: inicial.id) : SeriesOp.opBorrar(serie: inicial.id)
    }

    // La repetición y los avisos van aparte de los campos: su operación recalcula el primer día de la serie, como la web.
    private var guardadoSerie: OperacionBitacora? {
        let dia = Self.dia(fecha)
        var repite: JSONValue?
        if regla != reglaInicial {
            if regla.cada.isEmpty { repite = .null } else {
                var r: [String: JSONValue] = ["cada": .string(regla.cada)]
                if regla.cada == "semana" { r["dias"] = .array(regla.dias.sorted().map { .number(String($0)) }) }
                if regla.conHasta { r["hasta"] = .string(Self.dia(regla.hasta).iso) }
                repite = .object(r)
            }
        }
        let mueve = !reglaInicial.cada.isEmpty && dia != inicial.fecha
        let otros = avisos != avisosIniciales
        guard repite != nil || mueve || otros else { return nil }
        return SeriesOp.opGuardar(id: inicial.id, fecha: mueve ? dia : nil, repite: repite, avisos: otros ? avisos.sorted() : nil)
    }

    private func guardar() async {
        if !regla.cada.isEmpty, regla.conHasta, Self.dia(regla.hasta) < Self.dia(fecha) {
            error = "la repetición acaba antes de empezar."
            return
        }
        await enviar(guardado, despues: guardadoSerie)
    }

    private var guardado: OperacionBitacora {
        let dia = Self.dia(fecha)
        let h = Self.cal.dateComponents([.hour, .minute], from: hora)
        let horaTexto = conHora ? String(format: "%02d:%02d", h.hour ?? 0, h.minute ?? 0) : nil
        if inicial.nuevo {
            return .guardarEvento(id: inicial.id, fecha: dia.iso, hora: horaTexto, titulo: limpio(titulo), lugar: limpio(lugar), notas: limpio(notas, 2000))
        }
        if let serie = inicial.sueltoDe {
            var campos = ["title": limpio(titulo), "place": limpio(lugar), "notes": limpio(notas, 2000), "date": dia.iso, "time": horaTexto ?? ""]
            if ocio != ocioInicial { campos.merge(Self.camposOcio(ocio)) { _, b in b } }
            if finTexto != finInicial { campos["endTime"] = finTexto ?? "" }
            if categoriaTocada, categoria != categoriaInicial { campos["eventType"] = categoria }
            return SeriesOp.opSuelto(serie: serie, dia: inicial.fecha, id: inicial.id, campos: campos)
        }
        // Solo lo que cambió: si la web tocó otro campo mientras tanto, se queda.
        var campos: [String: String] = [:]
        if limpio(titulo) != inicial.titulo { campos["title"] = limpio(titulo) }
        if limpio(lugar) != inicial.lugar { campos["place"] = limpio(lugar) }
        if limpio(notas, 2000) != inicial.notas { campos["notes"] = limpio(notas, 2000) }
        if dia != inicial.fecha, reglaInicial.cada.isEmpty { campos["date"] = dia.iso }
        if horaTexto != inicial.hora { campos["time"] = horaTexto ?? "" }
        if ocio != ocioInicial { campos.merge(Self.camposOcio(ocio)) { _, b in b } }
        if finTexto != finInicial { campos["endTime"] = finTexto ?? "" }
        if categoriaTocada, categoria != categoriaInicial { campos["eventType"] = categoria }
        return .parcharEvento(id: inicial.id, campos: campos)
    }

    // B10: el borrador frente a lo que se abrió (el ocio que se pone solo por el título no cuenta).
    private var cambiado: Bool {
        let d = Self.cal.dateComponents([.year, .month, .day], from: fecha)
        let h = Self.cal.dateComponents([.hour, .minute], from: hora)
        let horaTexto: String? = conHora ? String(format: "%02d:%02d", h.hour ?? 0, h.minute ?? 0) : nil
        let dia = LocalDay(year: d.year ?? 0, month: d.month ?? 0, day: d.day ?? 0)
        let textos = limpio(titulo) != limpio(inicial.titulo) || limpio(lugar) != limpio(inicial.lugar)
        let notasCambiadas = limpio(notas, 2000) != limpio(inicial.notas, 2000)
        let cuando = dia != inicial.fecha || horaTexto != inicial.hora || finTexto != finInicial
        let serie = regla != reglaInicial || avisos != avisosIniciales
        return textos || notasCambiadas || cuando || serie || (ocioTocado && ocio != ocioInicial) || (categoriaTocada && categoria != categoriaInicial)
    }

    private var finTexto: String? {
        guard conHora, conFin else { return nil }
        let h = Self.cal.dateComponents([.hour, .minute], from: fin)
        return String(format: "%02d:%02d", h.hour ?? 0, h.minute ?? 0)
    }

    // Para la web, película, concierto y teatro también van en `eventType` (cine, concierto, teatro).
    static func camposOcio(_ ocio: String) -> [String: String] {
        let tipo = ["movie": "cine", "concierto": "concierto", "teatro": "teatro"][ocio] ?? "otro"
        return ["ocioTipo": ocio, "eventType": tipo]
    }

    // El id viene decidido al abrir: dos toques en «guardar.» guardan el mismo evento una vez.
    private func enviar(_ op: OperacionBitacora, despues: OperacionBitacora? = nil) async {
        guard !guardando else { return }
        guardando = true
        defer { guardando = false }
        do {
            var ops = [op]
            var extra: [String: String] = [:]
            if inicial.nuevo, !ocio.isEmpty { extra = Self.camposOcio(ocio) }
            if inicial.nuevo, let f = finTexto { extra["endTime"] = f }
            if inicial.nuevo, categoriaTocada, !categoria.isEmpty { extra["eventType"] = categoria }
            if !extra.isEmpty { ops.append(.parcharEvento(id: inicial.id, campos: extra)) }
            if let despues { ops.append(despues) }
            // «valorar …» suena con la app cerrada solo si hay permiso de avisos.
            if !ocio.isEmpty { _ = await Recordatorios.pedirPermiso() }
            try await c.encolar(ops)
            cerrar()
        } catch {
            self.error = "no se pudo guardar en este iPhone."
        }
    }
}
