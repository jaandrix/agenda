import SwiftUI

// «tu gente.» (js/bajo-demanda/gente.js): una ficha por persona con lo que ya hay de ella. Lo calcula MotorGente con el
// código de la web; aquí se pinta y cada cambio va por la cola como `PersonaOp`. Solo lo ve su dueño.
struct TuGenteView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    let estado: SocialEstado
    @State private var datos: ListaGente?
    @State private var error: String?
    @State private var buscar = ""
    @State private var verOcultas = false
    @State private var nueva = false

    private var visibles: [PersonaFila] {
        let q = LecturaNotas.normalizar(buscar).trimmingCharacters(in: .whitespaces)
        return (datos?.personas ?? []).filter { (verOcultas || !$0.oculta) && (q.isEmpty || $0.busca.contains(q)) }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                CabeceraPagina(titulo: "tu gente.", subtitulo: "lo que ya tienes apuntado con cada persona. solo lo ves tú.") {
                    BotonRedondo(sistema: "plus", tono: .oscuro, etiqueta: "nueva persona") { Haptica.ligera(); nueva = true }
                }
                if let error { Text(error).font(Letra.pie).foregroundStyle(Lienzo.negativo) }
                if let datos {
                    ForEach(datos.parecidas) { duda($0) }
                    if datos.personas.count > 7 { BuscadorCapsula(texto: $buscar, placeholder: "buscar a una persona") }
                    if datos.personas.isEmpty {
                        TarjetaInvitacion(frase: "aún no hay nadie.", destacado: "salen de tus cumpleaños, tus viajes y tus grupos de gastos.", boton: "añadir a alguien.") { nueva = true }
                    } else if visibles.isEmpty {
                        EstadoVacio(texto: "nadie con ese nombre.", icono: "social")
                    } else {
                        TarjetaFilas {
                            ForEach(Array(visibles.enumerated()), id: \.element.id) { i, p in
                                if i > 0 { SeparadorFila(sangria: Medida.rellenoTarjeta + Medida.icono + Medida.s) }
                                NavigationLink { PersonaView(clave: p.clave, estado: estado).huecoDeBarra() } label: { fila(p) }.buttonStyle(EstiloFila())
                            }
                        }
                    }
                    let ocultas = datos.personas.filter(\.oculta).count
                    if ocultas > 0 {
                        Button(verOcultas ? "esconder las que quitaste." : "ver las que quitaste, \(ocultas).") { verOcultas.toggle() }
                            .font(Letra.pieFuerte).estiloEnlace().frame(minHeight: Medida.toque)
                    }
                } else if error == nil {
                    ProgressView().tint(Lienzo.tintaTerciaria).frame(maxWidth: .infinity).padding(.top, Medida.xl)
                }
            }
            .padding(.horizontal, Medida.margen)
            .padding(.top, Medida.xs)
            .padding(.bottom, Medida.xl)
            .animation(Muelle.o(Muelle.suave, reducido: sinMovimiento), value: datos)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .fondoLienzo()
        .task(id: Vez(c.revision, estado.datos?.grupos.count ?? -1)) { await cargar() }
        .hoja(isPresented: $nueva) { EditorPersona(ficha: nil).environment(c) }
    }

    private func fila(_ p: PersonaFila) -> some View {
        HStack(spacing: Medida.s) {
            InicialCuadrada(nombre: p.nombre)
            VStack(alignment: .leading, spacing: 2) {
                Text(p.nombre).font(Letra.cuerpoFuerte).foregroundStyle(p.oculta ? Lienzo.tintaSecundaria : Lienzo.tinta).lineLimit(1)
                if !p.detalle.isEmpty { Text(p.detalle).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(2).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: Medida.xs)
            FlechaFila()
        }
        .padding(.horizontal, Medida.rellenoTarjeta)
        .padding(.vertical, Medida.xs)
        .frame(minHeight: 60)
        .contentShape(Rectangle())
    }

    private func duda(_ x: ParejaParecida) -> some View {
        VStack(alignment: .leading, spacing: Medida.s) {
            Text("¿\(x.nombreA) y \(x.nombreB) son la misma persona?").font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: Medida.xs) {
                Button("sí, unir.") { cambiar(["que": .string("unir"), "clave": .string(x.a), "otra": .string(x.b)]) }.buttonStyle(.capsula)
                Button("no.") { cambiar(["que": .string("distintas"), "clave": .string(x.a), "otra": .string(x.b)]) }.buttonStyle(.capsula(.claro))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .tarjeta()
    }

    private func cambiar(_ d: [String: JSONValue]) { Task { if case .mal(let t) = await CambioGente.hacer(d, c) { error = t } } }

    private func cargar() async {
        guard let doc = await c.documentoVisible() else { return }
        do {
            let motor = MotorGente.compartido
            try await motor.cargar(doc, tapar: CambioGente.tapar)
            if let d = estado.datos { try await motor.grupos(d.grupos, yo: d.yo) }
            datos = try await motor.lista()
            error = nil
        } catch { self.error = "no se pudo preparar tu gente." }
    }
}

// Cuándo volver a calcular: al cambiar el documento o al llegar los grupos de gastos.
private struct Vez<R: Equatable>: Equatable {
    let revision: R, grupos: Int
    init(_ r: R, _ g: Int) { revision = r; grupos = g }
}

@MainActor
enum CambioGente {
    enum Resultado { case bien(String), mal(String) }
    static var tapar: Bool { UserDefaults.standard.bool(forKey: "bitacora-fin-tapar") }

    // Con el documento al día, se le pide el cambio a gente.js y lo que devuelve va a la cola.
    static func hacer(_ d: [String: JSONValue], _ c: AppCoordinator) async -> Resultado {
        guard let doc = await c.documentoVisible() else { return .mal("no se pudo guardar en este iPhone.") }
        do {
            let motor = MotorGente.compartido
            try await motor.cargar(doc, tapar: tapar)
            let r = try await motor.cambiar(d)
            if let e = r["error"]?.texto { Haptica.error(); return .mal(e) }
            if let op = PersonaOp.op(r), !(await c.guardar(op)) { return .mal("no se pudo guardar en este iPhone.") }
            Haptica.exito()
            return .bien(r["clave"]?.texto ?? "")
        } catch { return .mal("no se pudo guardar en este iPhone.") }
    }
}

struct PersonaView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let estado: SocialEstado
    @State private var clave: String
    @State private var ficha: FichaPersona?
    @State private var noEsta = false
    @State private var regalo = ""
    @State private var error: String?
    @State private var editando = false
    @State private var uniendo = false
    @State private var ocupado = false

    init(clave: String, estado: SocialEstado) { _clave = State(initialValue: clave); self.estado = estado }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                if let f = ficha { contenido(f) }
                else if noEsta { EstadoVacio(texto: "esta persona ya no está.", icono: "social").padding(.top, Medida.xl) }
            }
            .padding(.horizontal, Medida.margen)
            .padding(.top, Medida.xs)
            .padding(.bottom, Medida.xl)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .fondoLienzo()
        .task(id: Vez(c.revision, clave.hashValue)) { await cargar() }
        .hoja(isPresented: $editando) { EditorPersona(ficha: ficha) { clave = $0 }.environment(c) }
        .hoja(isPresented: $uniendo) { UnirPersona(clave: clave, nombre: ficha?.nombre ?? "") { otra in pedir(["que": .string("unir"), "otra": .string(otra)]) } }
    }

    @ViewBuilder private func contenido(_ f: FichaPersona) -> some View {
        CabeceraPagina(titulo: f.nombre, subtitulo: f.relacion.isEmpty ? nil : f.relacion + ".") {
            Menu {
                Button("editar.") { editando = true }
                Button("unir con otra.") { uniendo = true }
                Button(f.oculta ? "volver a ponerla en la lista." : "quitar de la lista.") { pedir(["que": .string("ocultar")]) { if !f.oculta { cerrar() } } }
            } label: {
                Image(systemName: "ellipsis").font(.system(size: 15, weight: .bold)).foregroundStyle(Lienzo.tinta)
                    .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
            }
            .accessibilityLabel("opciones")
        }
        if let error { Text(error).font(Letra.pie).foregroundStyle(Lienzo.negativo) }
        let sabido = [("cumpleaños.", f.cumple), ("le gusta.", f.gustos), ("mejor evitar.", f.evitar), ("notas.", f.notas)].filter { !$0.1.isEmpty }
        if !sabido.isEmpty {
            VStack(alignment: .leading, spacing: Medida.s) {
                ForEach(sabido, id: \.0) { t, v in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        Text(v).font(Letra.cuerpo).foregroundStyle(Lienzo.tinta).fixedSize(horizontal: false, vertical: true).textSelection(.enabled)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .tarjeta()
        }
        if !f.posibles.isEmpty {
            TarjetaSeccion(titulo: "¿es de esta persona?") {
                ForEach(Array(f.posibles.enumerated()), id: \.element.clave) { i, x in
                    if i > 0 { SeparadorFila(sangria: 0) }
                    HStack(spacing: Medida.xs) {
                        texto(x)
                        Button("sí.") { marcar(x, true) }.buttonStyle(.capsula).accessibilityLabel("sí, \(x.titulo) es de esta persona")
                        Button("no.") { marcar(x, false) }.buttonStyle(.capsula(.claro)).accessibilityLabel("no, \(x.titulo) no es de esta persona")
                    }
                    .frame(minHeight: 56)
                }
            }
        }
        TarjetaSeccion(titulo: "regalos.") {
            ForEach(f.regalos) { r in
                HStack(spacing: Medida.s) {
                    CasillaMarcar(hecha: r.hecho, etiqueta: r.texto) { pedir(["que": .string("regaloMarcar"), "id": .string(r.id)]) }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(r.texto).font(Letra.cuerpo).foregroundStyle(r.hecho ? Lienzo.tintaSecundaria : Lienzo.tinta)
                        if !r.meta.isEmpty { Text(r.meta).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    BotonRedondo(sistema: "xmark", tono: .sutil, tamano: 30, etiqueta: "quitar \(r.texto)") { pedir(["que": .string("regaloQuitar"), "id": .string(r.id)]) }
                }
                .frame(minHeight: 52)
            }
            HStack(spacing: Medida.xs) {
                TextField("una idea de regalo.", text: $regalo).font(Letra.cuerpo).submitLabel(.done).onSubmit(nuevoRegalo)
                    .padding(.horizontal, Medida.s).frame(height: Medida.alturaControl)
                    .background(Lienzo.sutil, in: RoundedRectangle(cornerRadius: Medida.radioControl, style: .continuous))
                Button("añadir.", action: nuevoRegalo).buttonStyle(.capsula).disabled(regalo.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .padding(.top, Medida.xs)
        }
        lista("próximos planes.", f.futuros)
        lista("lo que habéis hecho.", f.pasados)
        if !f.cuentas.isEmpty {
            TarjetaSeccion(titulo: "cuentas.") {
                ForEach(Array(f.cuentas.enumerated()), id: \.element.id) { i, x in
                    if i > 0 { SeparadorFila(sangria: 0) }
                    NavigationLink { SocialGrupoView(id: x.id, estado: estado).huecoDeBarra() } label: {
                        FilaTarjeta(titulo: x.titulo, detalle: cuenta(x, tapar: f.tapar)) { FlechaFila() }
                    }
                    .buttonStyle(.pulsable(0.98))
                }
            }
        }
        lista("en tus notas.", f.enNotas)
    }

    private func texto(_ x: FichaPersona.Cosa) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(x.titulo).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta).lineLimit(2)
            if !x.meta.isEmpty { Text(x.meta + ".").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private func lista(_ titulo: String, _ cosas: [FichaPersona.Cosa]) -> some View {
        if !cosas.isEmpty {
            TarjetaSeccion(titulo: titulo, detalle: cosas.count > 1 ? "\(cosas.count)" : nil) {
                ForEach(Array(cosas.enumerated()), id: \.element.clave) { i, x in
                    if i > 0 { SeparadorFila(sangria: 0) }
                    HStack(spacing: Medida.xs) {
                        texto(x)
                        Menu { Button("no es de esta persona.") { marcar(x, false) } } label: {
                            Image(systemName: "ellipsis").font(.system(size: 13, weight: .bold)).foregroundStyle(Lienzo.tintaSecundaria)
                                .frame(width: Medida.toque, height: Medida.toque).contentShape(Rectangle())
                        }
                        .accessibilityLabel("opciones de «\(x.titulo)»")
                    }
                    .frame(minHeight: 52)
                }
            }
        }
    }

    private func cuenta(_ x: FichaPersona.Cuenta, tapar: Bool) -> String {
        if x.centimos == 0 { return "nada que saldar entre vosotros." }
        if tapar { return "hay cuentas pendientes." }
        return (x.centimos > 0 ? "para saldar, te paga " : "para saldar, le pagas ") + CuentasSocial.dinero(abs(x.centimos)) + "."
    }

    private func marcar(_ x: FichaPersona.Cosa, _ es: Bool) { pedir(["que": .string("marcar"), "id": .string(x.id), "es": .bool(es)]) }

    private func nuevoRegalo() {
        let t = regalo.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        pedir(["que": .string("regaloNuevo"), "texto": .string(String(t.prefix(200)))]) { regalo = "" }
    }

    // Una persona que solo salía de los datos recibe su id con el primer cambio: desde ahí se la busca por él.
    private func pedir(_ d: [String: JSONValue], despues: @escaping () -> Void = {}) {
        guard !ocupado else { return }
        ocupado = true
        var d = d
        d["clave"] = .string(clave)
        Task {
            defer { ocupado = false }
            switch await CambioGente.hacer(d, c) {
            case .bien(let nueva): error = nil; if !nueva.isEmpty { clave = nueva }; despues()
            case .mal(let t): error = t
            }
        }
    }

    private func cargar() async {
        guard let doc = await c.documentoVisible() else { return }
        let motor = MotorGente.compartido
        try? await motor.cargar(doc, tapar: CambioGente.tapar)
        if let f = try? await motor.ficha(clave) { ficha = f; noEsta = false } else { noEsta = ficha == nil }
    }
}

private struct UnirPersona: View {
    @Environment(\.dismiss) private var cerrar
    let clave: String
    let nombre: String
    let elegir: (String) -> Void
    @State private var otras: [PersonaFila] = []

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Medida.s) {
                Text("unir con otra.").font(Letra.titulo).foregroundStyle(Lienzo.tinta).accessibilityAddTraits(.isHeader)
                Text("elige quién es la misma persona que \(nombre). se juntan sus fichas y no se pierde nada de lo escrito.")
                    .font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                if otras.isEmpty { EstadoVacio(texto: "no hay nadie más.", icono: "social") }
                else {
                    TarjetaFilas {
                        ForEach(otras) { p in
                            Button { elegir(p.clave); cerrar() } label: {
                                Text(p.nombre).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                                    .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading).padding(.horizontal, Medida.rellenoTarjeta).contentShape(Rectangle())
                            }
                            .buttonStyle(EstiloFila())
                        }
                    }
                }
            }
            .padding(Medida.margen)
            .padding(.top, Medida.s)
        }
        .fondoLienzo()
        .presentationDetents([.medium, .large])
        .task { otras = ((try? await MotorGente.compartido.lista())?.personas ?? []).filter { $0.clave != clave && !$0.oculta } }
    }
}

struct EditorPersona: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let ficha: FichaPersona?
    var hecho: (String) -> Void = { _ in }
    @State private var campos: [String: String]
    @State private var original: [String: String]
    @State private var error: String?
    @State private var guardando = false
    @State private var descartar = false

    init(ficha: FichaPersona?, hecho: @escaping (String) -> Void = { _ in }) {
        self.ficha = ficha
        self.hecho = hecho
        let d = ["nombre": ficha?.nombre ?? "", "alias": (ficha?.alias ?? []).joined(separator: ", "), "relacion": ficha?.relacion ?? "",
                 "gustos": ficha?.gustos ?? "", "evitar": ficha?.evitar ?? "", "notas": ficha?.notas ?? ""]
        _campos = State(initialValue: d)
        _original = State(initialValue: d)
    }

    private func campo(_ k: String) -> Binding<String> { Binding(get: { campos[k] ?? "" }, set: { campos[k] = $0 }) }
    private var cambiado: Bool { campos != original }

    var body: some View {
        NavigationStack {
            FormCasa {
                Section {
                    TextField("nombre.", text: campo("nombre")).textContentType(.name)
                    TextField("también la llamas (con comas).", text: campo("alias"))
                    TextField("de qué os conocéis.", text: campo("relacion"))
                }
                Section {
                    TextField("le gusta.", text: campo("gustos"), axis: .vertical).lineLimit(1...4)
                    TextField("mejor evitar.", text: campo("evitar"), axis: .vertical).lineLimit(1...4)
                    TextField("notas.", text: campo("notas"), axis: .vertical).lineLimit(1...6)
                } footer: {
                    if let error { Text(error).foregroundStyle(Lienzo.negativo) }
                    else { Text("solo lo ves tú. no se le envía nada ni se une a su cuenta.") }
                }
            }
            .font(Letra.cuerpo)
            .scrollContentBackground(.hidden)
            .background(Lienzo.fondo)
            .navigationTitle(ficha == nil ? "persona nueva." : "editar.")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { if cambiado { descartar = true } else { cerrar() } } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("guardar.", action: guardar).disabled(guardando || (campos["nombre"] ?? "").trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .preguntarAlDescartar(cambiado, preguntar: $descartar) { cerrar() }
        }
        .presentationDetents([.large])
    }

    private func guardar() {
        guard !guardando else { return }
        guardando = true
        var d: [String: JSONValue] = campos.mapValues { .string($0) }
        d["que"] = .string("guardar")
        if let ficha { d["clave"] = .string(ficha.clave) }
        Task {
            defer { guardando = false }
            switch await CambioGente.hacer(d, c) {
            case .bien(let clave): hecho(clave); cerrar()
            case .mal(let t): error = t
            }
        }
    }
}
