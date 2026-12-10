import SwiftUI

// 3.7 (petición de Alejandro): «avisos.» reúne lo que avisa y cuándo: los cumpleaños (con su editor completo, que
// antes solo existía en la web) y los avisos automáticos de bitácora, los mismos interruptores que Ajustes → avisos.

struct Cumple: Identifiable, Equatable, Sendable {
    let id: String
    let nombre: String
    let mes: Int
    let dia: Int
    /// nil si no se sabe (`sinAnio`): se guarda como 2000, como la web.
    let anio: Int?
    let notas: String
}

enum LecturaCumples {
    static func leer(_ doc: DocumentoBitacora) -> [Cumple] {
        (((try? doc.valor(de: "entries")) ?? nil)?.lista ?? []).compactMap { o in
            guard o["type"]?.texto == "birthday", let id = o["id"]?.comoId,
                  let f = (o["birthDate"]?.texto ?? o["date"]?.texto).flatMap(LocalDay.init(iso:)) else { return nil }
            let nombre = (o["title"]?.texto ?? o["firstName"]?.texto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return Cumple(id: id, nombre: nombre.isEmpty ? "sin nombre" : nombre, mes: f.month, dia: f.day,
                          anio: o["sinAnio"]?.booleano == true ? nil : f.year, notas: o["notes"]?.texto ?? "")
        }
    }

    /// El próximo día que lo cumple, desde hoy (hoy incluido).
    static func proximo(_ c: Cumple, hoy: LocalDay) -> LocalDay {
        func en(_ y: Int) -> LocalDay? { LocalDay(year: y, month: c.mes, day: c.dia) ?? LocalDay(year: y, month: 3, day: 1) }
        if let este = en(hoy.year), este >= hoy { return este }
        return en(hoy.year + 1) ?? hoy
    }

    static func ordenados(_ l: [Cumple], hoy: LocalDay) -> [Cumple] {
        l.sorted { proximo($0, hoy: hoy) < proximo($1, hoy: hoy) || (proximo($0, hoy: hoy) == proximo($1, hoy: hoy) && $0.nombre < $1.nombre) }
    }

    static let meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
}

// saveEntry type birthday (js/entradas.js): nombre, fecha y notas; sin año, `birthDate` 2000 y `sinAnio`.
// Lo demás de la entrada (etiquetas, `regaloAviso`, lo que añada la web) se conserva.
enum FichaCumpleOp {
    static let tipo = "fichaCumple"

    static func op(id: String, nombre: String, fecha: String, sinAnio: Bool, notas: String) -> OperacionBitacora {
        OperacionesExtra.op(tipo, ["id": .string(id), "nombre": .string(nombre), "fecha": .string(fecha), "sinAnio": .bool(sinAnio), "notas": .string(notas)])
    }

    static func aplicar(_ d: [String: JSONValue], _ valores: [String: JSONValue?]) -> [String: JSONValue?] {
        guard let id = d["id"]?.texto, let nombre = d["nombre"]?.texto?.trimmingCharacters(in: .whitespacesAndNewlines), !nombre.isEmpty,
              let f = d["fecha"]?.texto, LocalDay(iso: f) != nil else { return valores }
        let sinAnio = d["sinAnio"]?.booleano == true
        let fecha = sinAnio ? "2000" + f.dropFirst(4) : f
        var lista = (valores["entries"] ?? nil)?.lista ?? []
        let campos: [String: JSONValue] = ["title": .string(String(nombre.prefix(120))), "firstName": .string(String(nombre.prefix(120))),
                                           "birthDate": .string(String(fecha)), "date": .string(String(fecha)),
                                           "notes": .string(String((d["notas"]?.texto ?? "").prefix(2000)))]
        if let n = lista.firstIndex(where: { $0["id"]?.comoId == id }) {
            guard var e = lista[n].objeto, e["type"]?.texto == "birthday" else { return valores }
            let antes = e
            campos.forEach { e[$0.key] = $0.value }
            if sinAnio { e["sinAnio"] = .bool(true) } else { e.removeValue(forKey: "sinAnio") }
            guard e != antes else { return valores }
            lista[n] = .object(e)
        } else {
            var e = campos
            e["id"] = .string(id); e["type"] = .string("birthday"); e["categoryId"] = .string("cat_general")
            e["tags"] = .array([]); e["lastName"] = .string("")
            if sinAnio { e["sinAnio"] = .bool(true) }
            lista.append(.object(e))
        }
        var r = valores
        r["entries"] = .some(.array(lista))
        return r
    }
}

struct CumpleEditando: Identifiable, Equatable {
    let id: String
    let cumple: Cumple?
}

struct EditorCumple: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let editando: CumpleEditando
    @State private var nombre: String
    @State private var conAnio: Bool
    @State private var fecha: Date
    @State private var notas: String
    @State private var borrar = false
    @State private var error: String?
    @State private var descartar = false
    @State private var original: [String]?
    private static let cal: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = CalendarioBitacora.madrid.zona; return c }()

    init(editando: CumpleEditando) {
        self.editando = editando
        let k = editando.cumple
        _nombre = State(initialValue: k?.nombre ?? "")
        _notas = State(initialValue: k?.notas ?? "")
        _conAnio = State(initialValue: k.map { $0.anio != nil } ?? false)
        let hoy = CalendarioBitacora.madrid.dia(de: Date())
        let comps = DateComponents(year: k?.anio ?? hoy.year, month: k?.mes ?? hoy.month, day: k?.dia ?? hoy.day, hour: 12)
        _fecha = State(initialValue: Self.cal.date(from: comps) ?? Date())
    }

    var body: some View {
        NavigationStack {
            FormCasa {
                Section {
                    TextField("de quién es.", text: $nombre)
                    DatePicker("el día.", selection: $fecha, displayedComponents: .date).environment(\.locale, Locale(identifier: "es_ES"))
                    Toggle("sé el año.", isOn: $conAnio.animation(Muelle.rapido))
                } footer: {
                    Text(conAnio ? "con el año, bitácora te dice cuántos cumple." : "sin el año no se cuenta la edad ni sale en «en este día».")
                }.listRowBackground(Paleta.superficie)
                Section {
                    TextField("notas (ideas de regalo, qué le gusta…).", text: $notas, axis: .vertical).lineLimit(1...6)
                } footer: {
                    if let error { Text(error).foregroundStyle(Paleta.error) }
                }.listRowBackground(Paleta.superficie)
                if editando.cumple != nil {
                    Section { Button("borrar el cumpleaños.", role: .destructive) { borrar = true } }.listRowBackground(Paleta.superficie)
                }
            }
            .font(Tipo.cuerpo).scrollContentBackground(.hidden).background(Paleta.fondo)
            .navigationTitle(editando.cumple == nil ? "nuevo cumpleaños." : "cumpleaños.").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { if cambiado { descartar = true } else { cerrar() } } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("guardar.") {
                        Task { await enviar(FichaCumpleOp.op(id: editando.id, nombre: nombre, fecha: fechaTexto, sinAnio: !conAnio, notas: notas.trimmingCharacters(in: .whitespacesAndNewlines))) }
                    }
                    .disabled(nombre.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .confirmationDialog("¿borrar este cumpleaños?", isPresented: $borrar, titleVisibility: .visible) {
                Button("borrar.", role: .destructive) { Task { await enviar(.borrarEntrada(id: editando.id)) } }
                Button("cancelar.", role: .cancel) {}
            }
            .onAppear { if original == nil { original = clave } }
            .preguntarAlDescartar(cambiado, preguntar: $descartar) { cerrar() }
        }
        .presentationDetents([.large])
    }

    private var fechaTexto: String { CalendarioBitacora.madrid.dia(de: fecha).iso }
    private var clave: [String] { [nombre, fechaTexto, conAnio ? "1" : "0", notas].map { $0.trimmingCharacters(in: .whitespacesAndNewlines) } }
    private var cambiado: Bool { original.map { $0 != clave } ?? false }

    private func enviar(_ op: OperacionBitacora) async {
        do { try await c.encolar(op); Haptica.exito(); cerrar() } catch { self.error = "no se pudo guardar en este iPhone." }
    }
}

struct AvisosView: View {
    @Environment(AppCoordinator.self) private var c
    @State private var cumples: [Cumple]?
    @State private var editando: CumpleEditando?
    @State private var verTodos = false

    private var hoy: LocalDay { CalendarioBitacora.madrid.dia(de: Date()) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                CabeceraPagina(titulo: "avisos.", subtitulo: subtitulo) {
                    BotonRedondo(sistema: "plus", tono: .oscuro, etiqueta: "nuevo cumpleaños") {
                        Haptica.ligera()
                        editando = CumpleEditando(id: OperacionBitacora.nuevoIdEntrada(), cumple: nil)
                    }
                }
                .padding(.bottom, Medida.xxs)
                seccionCumples
                GrupoAvisosAutomaticos()
                    .padding(.top, Medida.s)
            }
            .padding(.horizontal, Medida.margen)
            .padding(.top, Medida.xs)
            .padding(.bottom, Medida.reservaBarra + Medida.xl)
        }
        .scrollIndicators(.hidden)
        .fondoLienzo()
        .refreshable { await c.sincronizar() }
        .tareaVisible(id: c.revision) {
            guard let doc = await c.documentoVisible() else { return }
            let h = hoy
            guard let nuevo = await ultimaGana({ LecturaCumples.ordenados(LecturaCumples.leer(doc), hoy: h) }) else { return }
            cumples = nuevo
        }
        .hoja(item: $editando) { e in EditorCumple(editando: e) }
    }

    private var subtitulo: String? {
        guard let cumples else { return nil }
        return cumples.count == 1 ? "1 cumpleaños." : "\(cumples.count) cumpleaños."
    }

    @ViewBuilder private var seccionCumples: some View {
        if let cumples {
            GrupoMenu(titulo: "cumpleaños.") {
                if cumples.isEmpty {
                    Text("aún no hay ninguno. con el + los apuntas, también sin saber el año.")
                        .font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                        .padding(Medida.rellenoTarjeta)
                }
                let visibles = verTodos ? cumples : Array(cumples.prefix(8))
                ForEach(Array(visibles.enumerated()), id: \.element.id) { n, k in
                    if n > 0 { SeparadorMenu() }
                    Button { editando = CumpleEditando(id: k.id, cumple: k) } label: { fila(k) }
                        .buttonStyle(.plain)
                }
                if cumples.count > 8 {
                    SeparadorMenu()
                    Button(verTodos ? "ver menos." : "ver los \(cumples.count).") { withAnimation(Muelle.rapido) { verTodos.toggle() } }
                        .font(Letra.boton).foregroundStyle(Lienzo.naranjaProfundo)
                        .frame(maxWidth: .infinity, minHeight: Medida.toque)
                }
            }
        }
    }

    private func fila(_ k: Cumple) -> some View {
        let p = LecturaCumples.proximo(k, hoy: hoy)
        let dias = hoy.dias(hasta: p)
        let cuando = dias == 0 ? "hoy" : dias == 1 ? "mañana" : "en \(dias) días"
        let fecha = "\(k.dia) de \(LecturaCumples.meses[k.mes - 1])"
        let edad = k.anio.map { ", cumple \(p.year - $0)" } ?? ""
        return FilaTarjeta(icono: "social", tonoIcono: dias <= 7 ? .suave : .claro, titulo: k.nombre + ".", detalle: fecha + edad) {
            Text(cuando).font(Letra.pieFuerte).foregroundStyle(dias <= 7 ? Lienzo.naranjaProfundo : Lienzo.tintaSecundaria).monospacedDigit()
        }
        .padding(.horizontal, Medida.rellenoTarjeta)
    }
}

/// Los interruptores de los avisos automáticos (`preferenciasAvisos`), en Ajustes → avisos y en «avisos.».
struct GrupoAvisosAutomaticos: View {
    @Environment(AppCoordinator.self) private var c
    @State private var apagados: Set<String> = []

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            GrupoMenu(titulo: "automáticos.") {
                ForEach(Array(OperacionesAjustes.avisos.enumerated()), id: \.offset) { n, a in
                    if n > 0 { SeparadorMenu() }
                    FilaInterruptor(icono: "avisos", titulo: a.titulo, detalle: a.texto,
                                    activo: Binding(get: { !apagados.contains(a.tipo) }, set: { v in poner(a.tipo, v) }))
                }
            }
            PieGrupo(texto: "los manda bitácora cada mañana a las 9:00 y antes de tus eventos: como mucho 3 al día y nunca dos veces lo mismo. valen para la web y para este iphone.")
        }
        .tareaVisible(id: c.revision) {
            guard let doc = await c.documentoVisible() else { return }
            guard let nuevo = await ultimaGana({ OperacionesAjustes.leer(doc).avisosApagados }) else { return }
            apagados = nuevo
        }
    }

    private func poner(_ tipo: String, _ v: Bool) {
        if v { apagados.remove(tipo) } else { apagados.insert(tipo) }
        Task {
            if await c.ponerAjuste("aviso:" + tipo, [OperacionesAjustes.avisoOp(tipo: tipo, activo: v)]) {
                if tipo == "eventos" { c.reconciliarAvisos() }
            } else {
                if v { apagados.insert(tipo) } else { apagados.remove(tipo) }
            }
        }
    }
}
