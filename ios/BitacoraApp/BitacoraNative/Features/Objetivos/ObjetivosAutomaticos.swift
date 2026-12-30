import SwiftUI

// 3.13: los objetivos que se cuentan solos. Los mide js/objetivos.js, el mismo código de la web, en el motor de Finanzas
// (objetivos-puente.js). Aquí se junta con lo leído, se da por conseguido lo que llega y se crean y editan.

struct AutoObjetivo: Sendable, Equatable { let fuente, ref, desde: String }

struct MedidaObjetivo: Decodable, Sendable, Equatable {
    struct Contado: Decodable, Sendable, Equatable { let titulo, dia: String }
    let id: String
    let automatico, dinero, vencido, perdido, llega: Bool
    let grupo, avance, tiempo, cuenta: String
    let pct: Int?
    let sinFecha: Int
    let contado: [Contado]
}

struct DatosObjetivos: Decodable, Sendable, Equatable {
    struct Opcion: Decodable, Sendable, Equatable, Identifiable { let id, nombre: String }
    struct Fuente: Decodable, Sendable, Equatable, Identifiable {
        let id, nombre, grupo, unidad: String
        let periodo: Bool
        let refs: [Opcion]?
    }
    let objetivos: [MedidaObjetivo]
    let fuentes: [Fuente]
    let desdes: [Opcion]
    let desdeInicial: String
}

// Los colores suaves de la web (--obj-* y .tud en css/capas.css); «todo tu dinero.» usa los mismos.
enum ColorObjetivo {
    static let oro = Color(claro: 0xDDBB78, oscuro: 0xB8975A)
    static let salvia = Color(claro: 0x8DBB9F, oscuro: 0x6F9C81)
    static let lila = Color(claro: 0xB7A2CE, oscuro: 0x937EAB)

    static func de(_ grupo: String?) -> Color {
        switch grupo {
        case "ocio": lila
        case "dinero": salvia
        case "constancia": oro
        case "aprender": Color(claro: 0xCFA396, oscuro: 0xA9806F)
        default: Lienzo.naranja
        }
    }
}

extension PantallaObjetivos {
    func con(_ medidas: [MedidaObjetivo]) -> PantallaObjetivos {
        let por = Dictionary(medidas.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        return PantallaObjetivos(todos.map { g in var x = g; x.medida = por[g.id]; return x }, oculto: oculto)
    }
}

extension MemoriaObjetivos {
    private static var dandoPorHechos: Set<String> = []

    // Lo que pinta la lista y la ficha: primero lo guardado (`mientras`) y después lo mismo con lo automático ya medido.
    static func leer(_ c: AppCoordinator, mientras: (PantallaObjetivos) -> Void, archivo: String = #fileID, linea: Int = #line) async -> PantallaObjetivos? {
        let uid = c.sesion?.userId ?? ""
        let r = c.revision
        let hoy = CalendarioBitacora.madrid.dia(de: Date()).iso
        if let h = objetivos, h.uid == uid, h.revision == r, h.dia == hoy { return h.valor }
        guard let doc = await c.documentoVisible() else { return nil }
        guard let leido = await ultimaGana({
            PantallaObjetivos(LecturaObjetivos.objetivos(doc), oculto: ((try? doc.valor(de: "blurFinances")) ?? nil)?.booleano == true)
        }, archivo: archivo, linea: linea) else { return nil }
        var nuevo = leido
        if leido.todos.contains(where: { $0.auto != nil }) {
            // Mientras mide se conserva lo último medido de cada uno, para que las cifras no bailen.
            let antes = objetivos.flatMap { $0.uid == uid ? $0.valor.todos.compactMap(\.medida) : nil } ?? []
            mientras(leido.con(antes))
            guard let d = try? await MotorFinanzas.compartido.objetivos(doc), !Task.isCancelled,
                  let datos = try? JSONDecoder().decode(DatosObjetivos.self, from: d) else { return leido.con(antes) }
            nuevo = leido.con(datos.objetivos)
            await darPorConseguidos(nuevo, doc, c)
        }
        objetivos = Hueco(uid: uid, revision: r, valor: nuevo, dia: hoy)
        return nuevo
    }

    // objetivosRevisar: el que llega a su meta se completa solo, con lo que llevaba ese día. Uno reabierto a mano, no.
    private static func darPorConseguidos(_ p: PantallaObjetivos, _ doc: DocumentoBitacora, _ c: AppCoordinator) async {
        for g in p.todos where g.medida?.llega == true && !dandoPorHechos.contains(g.id) {
            dandoPorHechos.insert(g.id)
            if await cambiar(c, g.id, "conseguir", doc) { c.avisar(AvisoApp(titulo: "objetivo conseguido.", detalle: g.titulo)) }
            dandoPorHechos.remove(g.id)
        }
    }

    // Conseguir, abrir o fijar, con las reglas de la web (objetivosCambiar).
    @discardableResult
    static func cambiar(_ c: AppCoordinator, _ id: String, _ que: String, _ documento: DocumentoBitacora? = nil) async -> Bool {
        var doc = documento
        if doc == nil { doc = await c.documentoVisible() }
        guard let doc, let r = try? await MotorFinanzas.compartido.cambioObjetivo(doc, "objetivosCambiar", [id, que]),
              let op = MetodoOp.opCampos(objetivo: id, cambio: r) else { c.avisar("no se pudo cambiar el objetivo.", error: true); return false }
        return await c.guardar(op)
    }

    // Una vez al día, con la app ya abierta: lo que haya llegado se da por conseguido sin tener que entrar en Objetivos.
    static func repasoDelDia(_ c: AppCoordinator) async {
        guard let uid = c.sesion?.userId else { return }
        let clave = "bitacora.objetivos.repaso." + uid, hoy = CalendarioBitacora.madrid.dia(de: Date()).iso
        guard UserDefaults.standard.string(forKey: clave) != hoy else { return }
        if await leer(c, mientras: { _ in }) != nil { UserDefaults.standard.set(hoy, forKey: clave) }
    }
}

struct BorradorObjetivo: Encodable, Equatable {
    var id: String?
    var titulo = "", modo = "auto", fuente = "", ref = "", desde = "", limite = "", meta = "", actual = "", unidad = "", plazo = "short", notas = ""

    init(_ g: Objetivo?) {
        guard let g else { return }
        id = g.id; titulo = g.titulo; plazo = g.plazo; notas = g.notas; unidad = g.unidad; limite = g.limite
        modo = g.auto != nil ? "auto" : g.numerico ? "numero" : "simple"
        fuente = g.auto?.fuente ?? ""; ref = g.auto?.ref ?? ""; desde = g.auto?.desde ?? ""
        meta = g.meta == 0 ? "" : LecturaObjetivos.cifra(g.meta)
        actual = g.actual == 0 ? "" : LecturaObjetivos.cifra(g.actual)
    }

    var json: String { (try? JSONEncoder().encode(self)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}" }
}

struct EditorObjetivo: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let objetivo: Objetivo?
    @State private var b: BorradorObjetivo
    @State private var original: BorradorObjetivo
    @State private var datos: DatosObjetivos?
    @State private var propuesto = ""
    @State private var nota = ""
    @State private var fallo = ""
    @State private var guardando = false
    @State private var confirmarBorrado = false
    @State private var descartar = false

    private struct Vista: Decodable { let titulo, nota: String }
    private static let iso: DateFormatter = {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f
    }()

    init(objetivo: Objetivo?) {
        self.objetivo = objetivo
        let inicial = BorradorObjetivo(objetivo)
        _b = State(initialValue: inicial); _original = State(initialValue: inicial)
    }

    private var fuente: DatosObjetivos.Fuente? { datos?.fuentes.first { $0.id == b.fuente } }
    private var grupos: [String] { (datos?.fuentes ?? []).reduce(into: []) { if !$0.contains($1.grupo) { $0.append($1.grupo) } } }
    private var desdes: [DatosObjetivos.Opcion] {
        let lista = datos?.desdes ?? []
        return lista.contains { $0.id == b.desde } ? lista : lista + [.init(id: b.desde, nombre: "desde el " + b.desde)]
    }

    var body: some View {
        NavigationStack {
            FormCasa {
                Section {
                    Picker("se mide.", selection: $b.modo) {
                        Text("solo, con lo que apunto.").tag("auto")
                        Text("con un número.").tag("numero")
                        Text("sí o no, o con hitos.").tag("simple")
                    }
                } footer: {
                    Text(b.modo == "auto" ? "Bitácora lo cuenta con lo que ya apuntas y lo da por conseguido al llegar."
                         : b.modo == "numero" ? "Apuntas tú el avance: kilómetros, páginas, lo que sea." : "Se marca al conseguirlo. Con hitos, el avance sale de los hechos.")
                }
                if b.modo == "auto" { automatico }
                if b.modo == "numero" {
                    Section {
                        TextField("llevas.", text: $b.actual).keyboardType(.decimalPad)
                        TextField("meta.", text: $b.meta).keyboardType(.decimalPad)
                        TextField("unidad (libros, €, km).", text: $b.unidad)
                    }
                }
                Section {
                    TextField(propuesto.isEmpty || b.modo != "auto" ? "qué quieres conseguir." : propuesto, text: $b.titulo)
                    Picker("plazo.", selection: $b.plazo) { ForEach(LecturaObjetivos.plazos, id: \.0) { p in Text(p.1 + ".").tag(p.0) } }
                    Toggle("con fecha límite.", isOn: Binding(get: { !b.limite.isEmpty }, set: { b.limite = $0 ? Self.iso.string(from: Date()) : "" }))
                    if !b.limite.isEmpty {
                        DatePicker("fecha límite.", selection: Binding(get: { Self.iso.date(from: b.limite) ?? Date() }, set: { b.limite = Self.iso.string(from: $0) }),
                                   displayedComponents: .date)
                    }
                } footer: { if !fallo.isEmpty { Text(fallo).foregroundStyle(Lienzo.negativo) } }
                Section("notas.") { TextEditor(text: $b.notas).frame(minHeight: 80) }
                if objetivo != nil { Section { Button("eliminar objetivo.", role: .destructive) { confirmarBorrado = true } } }
            }
            .navigationTitle(objetivo == nil ? "nuevo objetivo." : "objetivo.").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { if b != original { descartar = true } else { cerrar() } } }
                ToolbarItem(placement: .confirmationAction) { Button("guardar.") { Task { await guardar() } }.disabled(guardando) }
            }
            .confirmationDialog("¿eliminar este objetivo?", isPresented: $confirmarBorrado, titleVisibility: .visible) {
                Button("eliminar.", role: .destructive) {
                    guard let id = objetivo?.id else { return }
                    Task { if await c.guardar(.borrarEntrada(id: id)) { cerrar() } }
                }
                Button("cancelar.", role: .cancel) {}
            }
            .preguntarAlDescartar(b != original, preguntar: $descartar) { cerrar() }
            .task { await preparar() }
            .task(id: b) { await vistaPrevia() }
        }
    }

    @ViewBuilder private var automatico: some View {
        if let datos {
            Section {
                Picker("qué cuenta.", selection: Binding(get: { b.fuente }, set: { elegir($0) })) {
                    if fuente == nil { Text("elige.").tag(b.fuente) }
                    ForEach(grupos, id: \.self) { g in
                        Section(g + ".") { ForEach(datos.fuentes.filter { $0.grupo == g }) { f in Text(f.nombre + ".").tag(f.id) } }
                    }
                }
                if let refs = fuente?.refs {
                    Picker("cuál.", selection: $b.ref) {
                        if !refs.contains(where: { $0.id == b.ref }) { Text("elige.").tag(b.ref) }
                        ForEach(refs) { r in Text(r.nombre).tag(r.id) }
                    }
                }
                TextField("meta" + (fuente.map { ", en " + $0.unidad } ?? "") + ".", text: $b.meta).keyboardType(.decimalPad)
                if fuente?.periodo == true {
                    Picker("cuenta.", selection: $b.desde) { ForEach(desdes) { d in Text(d.nombre + ".").tag(d.id) } }
                }
            } footer: { Text(nota) }
        } else {
            Section { ProgressView().tint(Lienzo.tintaSecundaria).frame(maxWidth: .infinity) }
        }
    }

    private func elegir(_ id: String) {
        b.fuente = id
        b.ref = datos?.fuentes.first { $0.id == id }?.refs?.first?.id ?? ""
    }

    private func preparar() async {
        guard datos == nil, let doc = await c.documentoVisible() else { return }
        guard let d = try? await MotorFinanzas.compartido.objetivos(doc), let r = try? JSONDecoder().decode(DatosObjetivos.self, from: d) else {
            fallo = "no se pudo cargar lo automático."
            return
        }
        // Lo que se rellena solo no cuenta como un cambio al cancelar.
        let intacto = b == original
        datos = r
        if b.fuente.isEmpty { elegir(r.fuentes.first?.id ?? ""); b.desde = r.desdeInicial }
        if intacto { original = b }
        await vistaPrevia()
    }

    private func vistaPrevia() async {
        try? await Task.sleep(for: .milliseconds(200))
        guard !Task.isCancelled, datos != nil, b.modo == "auto" else { return }
        guard let d = try? await MotorFinanzas.compartido.crudo("objetivosVista", [b.json]), let v = try? JSONDecoder().decode(Vista.self, from: d), !Task.isCancelled else { return }
        propuesto = v.titulo
        let oculto = MemoriaObjetivos.valor(MemoriaObjetivos.objetivos, uid: c.sesion?.userId)?.oculto == true
        nota = oculto && fuente?.unidad == "euros" ? "" : v.nota
    }

    private func guardar() async {
        guardando = true
        defer { guardando = false }
        guard let doc = await c.documentoVisible() else { return }
        do {
            let r = try await MotorFinanzas.compartido.cambioObjetivo(doc, "objetivosGuardar", [b.json])
            guard let op = MetodoOp.opCampos(objetivo: objetivo?.id ?? OperacionBitacora.nuevoIdEntrada(), cambio: r, nuevo: objetivo == nil) else { cerrar(); return }
            if await c.guardar(op) { cerrar() }
        } catch {
            fallo = ((error as? LocalizedError)?.errorDescription ?? "no se pudo guardar.").replacingOccurrences(of: "Error: ", with: "")
        }
    }
}
