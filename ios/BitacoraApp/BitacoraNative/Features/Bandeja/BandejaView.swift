import SwiftUI
import UserNotifications

// Bandeja del conector (js/conector.js): lo que Claude, ChatGPT, Siri o el correo dejan en `conector_bandeja`.
// Igual que la web, lo automático (OPS_AUTOMATICAS) se aplica solo, con línea en `registroConector` y deshacer; el dinero
// y los borrados esperan a que se acepten o rechacen aquí. Lo que el iPhone aún no sabe aplicar se queda en el servidor
// para la web, sin perderse.
struct FilaBandeja: Identifiable, Equatable, Sendable {
    let id: String
    let op: [String: JSONValue]
    let creado: String
    var tipo: String { op["tipo"]?.texto ?? "" }
}

@MainActor
@Observable
final class EstadoBandeja {
    static let shared = EstadoBandeja()
    var pendientes: [FilaBandeja] = []
    var enLaWeb = 0
    var error: String?
    @ObservationIgnored var ultima = Date.distantPast
    @ObservationIgnored var revisando = false
    @ObservationIgnored var borradoFallido = Date.distantPast

    // Es de la cuenta que sale: la siguiente no ve sus propuestas.
    func vaciar() {
        pendientes = []
        enLaWeb = 0
        error = nil
        ultima = .distantPast
        borradoFallido = .distantPast
    }
}

@MainActor
enum BandejaConector {
    static let automaticas: Set<String> = ["evento", "editar_evento", "entrada", "ocio", "tarjetas", "compra", "ticket", "receta", "proyecto",
                                           "apuntar", "correo", "pedido", "objetivo", "laboral", "profe", "test", "tarea", "editar_tarea", "tarea_recurrente",
                                           "estudio_crear", "estudio_editar", "clase", "nota", "habito", "dia", "enlace", "deseo", "entrada_crear", "entrada_editar", "presupuesto"]
    // OPS_QUITAR y opEspera (js/conector.js): quitar algo de dentro espera validación aunque su tipo se aplique solo.
    nonisolated static let quitan: [String: Set<String>] = ["plato": ["quitar"], "deseo": ["quitar"], "clase": ["quitar"], "objetivo": ["quitar", "hito_quitar"], "proyecto": ["quitar"],
                                                "laboral": ["cita_quitar"], "carrera": ["quitar_perfil", "quitar_oferta"], "profe": ["sesion_quitar"],
                                                "listas": ["borrar_lista", "borrar", "quitar_hechas"], "presupuesto": ["quitar"]]
    nonisolated static func quitaAlgo(_ op: [String: JSONValue]) -> Bool {
        let tipo = op["tipo"]?.texto ?? ""
        if tipo == "laboral", !(op["quitar"]?.lista ?? []).isEmpty { return true }
        return quitan[tipo]?.contains(op["accion"]?.texto ?? "") ?? false
    }
    // Lo que ni la web ni el iPhone aplican solo. Lo que el iPhone no conoce (lista nueva de la web) sigue saliendo aquí.
    static func espera(_ op: [String: JSONValue]) -> Bool {
        !automaticas.contains(op["tipo"]?.texto ?? "") || op["espera"]?.booleano == true || quitaAlgo(op)
    }
    private static let claveVistas = "bitacora.bandeja.avisadas"

    static func ahoraISO() -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: Date())
    }

    static func leer(_ c: AppCoordinator) async throws -> [FilaBandeja] {
        let s = try await c.entorno.auth.sesionValida()
        let cl = c.entorno.cliente
        let (d, codigo) = try await cl.enviar(cl.peticion("rest/v1/conector_bandeja", consulta: [
            URLQueryItem(name: "select", value: "id,op,creado"), URLQueryItem(name: "order", value: "creado")], token: s.accessToken))
        guard codigo == 200 else { throw ErrorRed.servidor(codigo) }
        return (try LectorJSON.valor(d).lista ?? []).compactMap { f in
            guard let id = f["id"]?.comoId, let op = f["op"]?.objeto else { return nil }
            return FilaBandeja(id: id, op: op, creado: f["creado"]?.texto ?? "")
        }
    }

    // Una propuesta se borra del servidor solo cuando la nube ya tiene su cambio: hasta entonces, si este iPhone pierde la
    // cola, la propuesta sigue ahí. Aplicarla dos veces no puede pasar: su operación mira antes `registroConector`.
    private static func borrarConfirmadas(_ c: AppCoordinator, uid: String) async {
        let e = EstadoBandeja.shared
        guard Date().timeIntervalSince(e.borradoFallido) > 30 else { return }
        let refs = Array(await c.entorno.sync.bandejaPorBorrar().prefix(100))
        guard !refs.isEmpty, let s = try? await c.entorno.auth.sesionValida(), s.userId == uid else { return }
        let ids = refs.map { $0.hasPrefix("ia_") ? String($0.dropFirst(3)) : $0 }
        let cl = c.entorno.cliente
        let r = try? await cl.enviar(cl.peticion("rest/v1/conector_bandeja", consulta: [URLQueryItem(name: "id", value: "in.(\(ids.joined(separator: ",")))")],
                                                 metodo: "DELETE", token: s.accessToken))
        guard let r, (200..<300).contains(r.1) else { e.borradoFallido = Date(); return }
        await c.entorno.sync.bandejaBorrada(refs)
    }

    static func opConector(_ f: FilaBandeja, origen: String) -> OperacionBitacora {
        OperacionesExtra.op(OperacionesExtra.conector, ["ref": .string("ia_" + f.id), "op": .object(f.op), "origen": .string(origen),
                                                        "cuando": .string(ahoraISO()), "hoy": .string(CalendarioBitacora.madrid.dia(de: Date()).iso),
                                                        "ahoraMs": .number(String(Int64(Date().timeIntervalSince1970 * 1000)))])
    }

    // aplicarBandejaConector: como mucho cada 30 s, al sincronizar y al volver a la app.
    static func revisar(_ c: AppCoordinator, forzar: Bool = false) async {
        let e = EstadoBandeja.shared
        guard let uid = c.sesion?.userId, !e.revisando else { return }
        e.revisando = true
        defer { e.revisando = false }
        await borrarConfirmadas(c, uid: uid)
        guard forzar || Date().timeIntervalSince(e.ultima) > 30, let leidas = try? await leer(c), c.sesion?.userId == uid else { return }
        e.ultima = Date()
        // Lo que ya va en la cola, está apartado o la nube confirmó no se vuelve a aplicar ni a proponer.
        let enCola = await c.entorno.sync.bandejaSinConfirmar()
        let atendidas = enCola.union(await c.entorno.sync.bandejaPorBorrar())
        let filas = leidas.filter { !atendidas.contains("ia_" + $0.id) }
        let doc = await c.documentoVisible()
        let eventos = Set((((try? doc?.valor(de: "entries")) ?? nil)?.lista ?? []).compactMap { $0["id"]?.comoId })
        var nuevos = Set<String>()
        var aplicar: [FilaBandeja] = []
        for f in filas where !espera(f.op) && OperacionesExtra.sabeAplicar(f.op) {
            // Una entrada cuyo evento aún no está (lo crea otra fila que la web no ha aplicado) espera a la siguiente vuelta.
            if f.tipo == "entrada", let eid = f.op["eventoId"]?.comoId, !eventos.contains(eid), !nuevos.contains(eid) { continue }
            if f.tipo == "evento" { nuevos.insert("ia_" + f.id) }
            aplicar.append(f)
        }
        var bien: [FilaBandeja] = [], hechos: [String] = [], fallidos = 0
        if !aplicar.isEmpty, await c.guardar(aplicar.map { opConector($0, origen: "auto") }) {
            let doc = await c.documentoVisible()
            bien = aplicar.filter { !OperacionesExtra.fallida("ia_" + $0.id, en: doc) }
            fallidos = aplicar.count - bien.count
            hechos = resumenes(bien, en: doc)
        }
        guard c.sesion?.userId == uid else { return }
        let hechas = Set(aplicar.map(\.id))
        e.pendientes = filas.filter { espera($0.op) }
        e.enLaWeb = filas.filter { !espera($0.op) && !hechas.contains($0.id) }.count
        // Con la bandeja delante ya se ve, como en la web.
        if c.pestana != .mas || c.rutaMas.last != "bandeja", let a = AvisoApp.deFuera(hechos: hechos, origenes: Set((bien.isEmpty ? aplicar : bien).map(origen)), esperan: sinAvisar(e.pendientes).count, fallidos: fallidos) { c.avisar(a) }
        await avisarNuevas(e.pendientes)
    }

    private static func sinAvisar(_ pendientes: [FilaBandeja]) -> [FilaBandeja] {
        let vistas = Set(UserDefaults.standard.stringArray(forKey: claveVistas) ?? [])
        return pendientes.filter { !vistas.contains($0.id) }
    }

    static func origen(_ f: FilaBandeja) -> String {
        f.op["origen"]?.texto == "siri" ? "Siri" : f.op["origen"]?.texto == "correo" || f.tipo == "correo" ? "tu correo" : "Claude o ChatGPT"
    }

    // El `resumen` de cada una en el historial, con la fecha dicha como en la web.
    static func resumenes(_ filas: [FilaBandeja], en doc: DocumentoBitacora?) -> [String] {
        let lineas = ((try? doc?.valor(de: "registroConector")) ?? nil)?.lista ?? []
        let hoy = CalendarioBitacora.madrid.dia(de: Date()).iso
        return filas.map { f in
            let r = lineas.first { $0["id"]?.texto == "ia_" + f.id }?["resumen"]?.texto ?? ""
            return conFechas(r.isEmpty ? describir(f.op).texto : r, hoy: hoy)
        }
    }

    nonisolated static func conFechas(_ texto: String, hoy: String) -> String {
        let meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
        var r = texto, desde = r.startIndex
        while let m = r.range(of: #"\bel \d{4}-\d{2}-\d{2}\b"#, options: .regularExpression, range: desde..<r.endIndex) {
            let iso = String(r[m].suffix(10))
            let dicho = iso == hoy ? "hoy" : LocalDay(iso: iso).map { "el \($0.day) de \(meses[$0.month - 1])" } ?? "el \(iso)"
            let antes = r.distance(from: r.startIndex, to: m.lowerBound)
            r.replaceSubrange(m, with: dicho)
            desde = r.index(r.startIndex, offsetBy: antes + dicho.count)
        }
        return r
    }

    // Notificación local la primera vez que se ve una propuesta que espera validación.
    static func avisarNuevas(_ pendientes: [FilaBandeja]) async {
        var vistas = Set(UserDefaults.standard.stringArray(forKey: claveVistas) ?? [])
        let nuevas = pendientes.filter { !vistas.contains($0.id) }
        guard !nuevas.isEmpty else { return }
        vistas.formUnion(nuevas.map(\.id))
        UserDefaults.standard.set(Array(vistas.suffix(400)), forKey: claveVistas)
        let centro = UNUserNotificationCenter.current()
        var estado = await centro.notificationSettings().authorizationStatus
        if estado == .notDetermined {
            _ = try? await centro.requestAuthorization(options: [.alert, .sound, .badge])
            estado = await centro.notificationSettings().authorizationStatus
        }
        guard estado == .authorized || estado == .provisional else { return }
        let contenido = UNMutableNotificationContent()
        contenido.title = "propuestas."
        contenido.body = nuevas.count == 1 ? "\(describir(nuevas[0].op).tipo): \(describir(nuevas[0].op).texto). espera que lo valides."
            : "Claude propone \(nuevas.count) cambios que esperan que los valides."
        contenido.sound = .default
        contenido.userInfo = ["url": "bitacora://bandeja"]
        try? await centro.add(UNNotificationRequest(identifier: "bandeja-\(nuevas[0].id)", content: contenido, trigger: nil))
    }

    // describirOpConector, en corto, para lo que suele esperar validación.
    nonisolated static func describir(_ op: [String: JSONValue]) -> (tipo: String, texto: String, meta: String) {
        let t = { (k: String) in op[k]?.texto ?? "" }
        if quitaAlgo(op) { return ("quitar", t("resumen"), "se puede deshacer después") }
        let importe = op["importe"].map { $0.texto ?? EscritorJSON.texto($0) } ?? ""
        switch t("tipo") {
        case "movimiento" where t("clase") == "traspaso": return ("traspaso", "\(importe) €, \(t("concepto").isEmpty ? "sin concepto" : t("concepto"))", [t("fecha"), "\(t("cuenta")) a \(t("aCuenta"))"].filter { !$0.isEmpty }.joined(separator: ", "))
        case "movimiento" where t("clase") == "ahorro": return (t("type") == "income" ? "vuelta de un ahorro" : "ahorro", "\(importe) €, \(t("concepto").isEmpty ? "sin concepto" : t("concepto"))", [t("fecha"), t("cuenta"), op["emergencia"]?.booleano == true ? "fondo de emergencia" : ""].filter { !$0.isEmpty }.joined(separator: ", "))
        case "fondo": return ("fondo de emergencia", [op["valor"].map { "\($0.texto ?? EscritorJSON.texto($0)) €" } ?? "", t("nombre").isEmpty ? "" : "«\(t("nombre"))»"].filter { !$0.isEmpty }.joined(separator: ", "), "se aplica en la web")
        case "movimiento": return (t("type") == "income" ? "nuevo ingreso" : "nuevo gasto", "\(importe) €, \(t("concepto").isEmpty ? "sin concepto" : t("concepto"))", [t("fecha"), t("cuenta")].filter { !$0.isEmpty }.joined(separator: ", "))
        case "editar_movimiento": return ("corregir movimiento", "«\(t("resumen"))»", "")
        case "importar": return ("importar extracto", "\(max(0, t("csv").split(whereSeparator: \.isNewline).count - 1)) filas", t("cuenta"))
        case "borrar": return ("borrar \(t("coleccion"))", t("resumen"), "se puede deshacer después")
        case "tarea": return ("nueva tarea", "«\(t("titulo"))»", t("fecha"))
        case "evento": return ("nuevo evento", "«\(t("titulo"))»", t("fecha"))
        default: return (t("tipo").replacingOccurrences(of: "_", with: " "), t("titulo").isEmpty ? t("resumen") : "«\(t("titulo"))»", t("fecha"))
        }
    }
}

// Propuestas 2.0 (24-11): cada propuesta en su tarjeta blanca con el icono del tipo, el cambio resumido y «validar.» /
// «descartar.» en cápsulas; al validarla o descartarla sale de la lista con un muelle. Lo último, en una tarjeta de filas.
struct BandejaView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    @State private var estado = EstadoBandeja.shared
    @State private var registro: [[String: JSONValue]] = []
    @State private var verTodo = false
    @State private var trabajando = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.entreTarjetas) {
                CabeceraPagina(titulo: "propuestas.",
                               subtitulo: estado.pendientes.isEmpty ? "nada esperando." : "\(estado.pendientes.count) esperan tu visto bueno.")
                    .padding(.bottom, Medida.xs)

                EtiquetaSeccion(texto: "esperan tu validación")
                if estado.pendientes.isEmpty {
                    EstadoVacio(texto: "lo que proponga claude con dinero, inversiones o para quitar algo aparecerá aquí.", icono: "propuestas")
                        .tarjeta()
                        .transition(.opacity)
                } else {
                    if estado.pendientes.count > 1 {
                        HStack(spacing: Medida.xs) {
                            Button("validar todo.") { aceptar(estado.pendientes) }.buttonStyle(.capsula(.oscuro, ancho: true))
                            Button("descartar todo.") { rechazar(estado.pendientes) }.buttonStyle(.capsula(.claro, ancho: true))
                        }
                        .transition(.opacity)
                    }
                    ForEach(Array(estado.pendientes.enumerated()), id: \.element.id) { i, f in
                        tarjeta(f)
                            .entradaEscalonada(i)
                            .transition(sinMovimiento ? .opacity : .asymmetric(
                                insertion: .opacity,
                                removal: .move(edge: .trailing).combined(with: .scale(scale: 0.92)).combined(with: .opacity)))
                    }
                }
                if estado.enLaWeb > 0 {
                    Text("\(estado.enLaWeb) \(estado.enLaWeb == 1 ? "cambio se aplicará" : "cambios se aplicarán") al abrir la web (ocio, despensa, estudios…).")
                        .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                        .padding(.horizontal, Medida.xxs)
                }

                EtiquetaSeccion(texto: "lo último")
                    .padding(.top, Medida.entreSecciones - Medida.entreTarjetas)
                ultimo
            }
            .padding(.horizontal, Medida.margen)
            .padding(.top, Medida.xs)
            .padding(.bottom, Medida.xl)
            .animation(Muelle.o(Muelle.suave, reducido: sinMovimiento), value: estado.pendientes.map(\.id))
            .animation(Muelle.o(Muelle.expandir, reducido: sinMovimiento), value: verTodo)
        }
        .fondoLienzo().scrollIndicators(.hidden)
        .refreshable { await c.sincronizar(); await BandejaConector.revisar(c, forzar: true) }
        .task { await BandejaConector.revisar(c, forzar: true) }
        .tareaVisible(id: c.revision) { await cargarRegistro() }
        .disabled(trabajando)
    }

    // MARK: - Propuesta

    private func tarjeta(_ f: FilaBandeja) -> some View {
        let d = BandejaConector.describir(f.op)
        let sabe = OperacionesExtra.sabeAplicar(f.op)
        return VStack(alignment: .leading, spacing: Medida.m) {
            HStack(alignment: .top, spacing: Medida.s) {
                IconoCuadrado(id: Self.icono(f.tipo), tono: f.tipo == "borrar" ? .oscuro : .claro)
                VStack(alignment: .leading, spacing: 3) {
                    Text(d.tipo.lowercased().conPuntoFinal).font(Letra.pieFuerte).foregroundStyle(Lienzo.tintaTerciaria)
                    Text(d.texto).font(Letra.tituloTarjeta).foregroundStyle(Lienzo.tinta)
                        .fixedSize(horizontal: false, vertical: true)
                    if !d.meta.isEmpty {
                        Text(d.meta).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                    }
                }
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            HStack(spacing: Medida.xs) {
                if sabe {
                    Button("validar.") { aceptar([f]) }.buttonStyle(.capsula(.oscuro, ancho: true))
                } else {
                    Button("validar en la web.") { c.web = Apartados.webURL("bandeja") }.buttonStyle(.capsula(.oscuro, ancho: true))
                }
                Button("descartar.") { rechazar([f]) }.buttonStyle(.capsula(.claro, ancho: true))
            }
        }
        .tarjeta()
        .accessibilityElement(children: .contain)
    }

    // El tipo de propuesta → el icono del catálogo común.
    private static func icono(_ tipo: String) -> String {
        switch tipo {
        case "movimiento", "editar_movimiento", "importar", "inversion", "posicion", "libro_inversion": return "finanzas"
        case "borrar": return "borrar"
        case "tarea", "editar_tarea", "tarea_recurrente": return "plan"
        case "evento", "editar_evento": return "calendario"
        case "nota": return "notas"
        default: return "propuestas"
        }
    }

    // MARK: - Lo último

    @ViewBuilder private var ultimo: some View {
        if registro.isEmpty {
            EstadoVacio(texto: "aún no hay nada.").tarjeta()
        } else {
            let lineas = verTodo ? registro : Array(registro.prefix(8))
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(lineas.enumerated()), id: \.offset) { n, l in
                    if n > 0 { SeparadorFila(sangria: 0) }
                    linea(l)
                }
            }
            .tarjeta(relleno: 0)
            if registro.count > 8 {
                Button(verTodo ? "ver solo lo último." : "ver todo el historial (\(registro.count)).") {
                    Haptica.ligera()
                    verTodo.toggle()
                }
                .buttonStyle(.capsula(.blanco, ancho: true))
            }
        }
    }

    private func linea(_ l: [String: JSONValue]) -> some View {
        let origen = l["origen"]?.texto ?? ""
        let deshecho = l["deshecho"]?.booleano == true
        return HStack(alignment: .center, spacing: Medida.s) {
            VStack(alignment: .leading, spacing: 2) {
                Text(l["resumen"]?.texto ?? "").font(Letra.cuerpo)
                    .foregroundStyle(deshecho ? Lienzo.tintaTerciaria : Lienzo.tinta).strikethrough(deshecho)
                Text([origen == "auto" ? "aplicado solo" : origen == "validado" ? "validado" : origen == "descartado" ? "descartado" : origen == "fallido" ? "sin aplicar" : origen,
                      deshecho ? "deshecho" : ""].filter { !$0.isEmpty }.joined(separator: ", ") + ".")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
            }
            Spacer(minLength: Medida.xs)
            if OperacionesExtra.sePuedeDeshacer(l), let ref = l["id"]?.comoId {
                Button("deshacer.") { deshacer(ref) }
                    .font(Letra.pieFuerte).foregroundStyle(Lienzo.tinta)
                    .frame(minHeight: Medida.toque)
                    .buttonStyle(.pulsable(0.92))
            } else if !deshecho, l["deshacer"]?.objeto != nil {
                Text("se deshace en la web.").font(Letra.pie).foregroundStyle(Lienzo.tintaTerciaria)
            }
        }
        .padding(.horizontal, Medida.rellenoTarjeta)
        .padding(.vertical, Medida.s)
    }

    private func cargarRegistro() async {
        guard let doc = await c.documentoVisible() else { return }
        await doc.preparar("registroConector")
        registro = (((try? doc.valor(de: "registroConector")) ?? nil)?.lista ?? []).compactMap(\.objeto)
    }

    private func aceptar(_ filas: [FilaBandeja]) {
        let sabe = filas.filter { OperacionesExtra.sabeAplicar($0.op) }
        guard !sabe.isEmpty else { return }
        trabajando = true
        Task {
            defer { trabajando = false }
            do {
                try await c.encolar(sabe.map { BandejaConector.opConector($0, origen: "validado") })
                Haptica.exito()
                withAnimation(Muelle.o(Muelle.suave, reducido: sinMovimiento)) {
                    estado.pendientes.removeAll { f in sabe.contains { $0.id == f.id } }
                }
                let doc = await c.documentoVisible()
                let mal = sabe.filter { OperacionesExtra.fallida("ia_" + $0.id, en: doc) }.count
                let bien = sabe.count - mal
                c.avisar([bien == 0 ? "" : bien == 1 ? "cambio validado." : "\(bien) cambios validados.",
                          mal == 0 ? "" : mal == 1 ? "uno se ha quedado sin aplicar." : "\(mal) se han quedado sin aplicar."].filter { !$0.isEmpty }.joined(separator: " "), error: mal > 0)
                await cargarRegistro()
            } catch { c.avisar("no se pudo guardar en este iphone.", error: true) }
        }
    }

    private func rechazar(_ filas: [FilaBandeja]) {
        trabajando = true
        Task {
            defer { trabajando = false }
            let ops = filas.map { f -> OperacionBitacora in
                let d = BandejaConector.describir(f.op)
                return OperacionesExtra.op(OperacionesExtra.descartarConector, ["ref": .string("ia_" + f.id), "cuando": .string(BandejaConector.ahoraISO()),
                                                                                "tipo": .string(f.tipo), "resumen": .string("\(d.tipo): \(d.texto)")])
            }
            do {
                try await c.encolar(ops)
                Haptica.media()
                withAnimation(Muelle.o(Muelle.suave, reducido: sinMovimiento)) {
                    estado.pendientes.removeAll { f in filas.contains { $0.id == f.id } }
                }
                c.avisar(filas.count == 1 ? "cambio descartado." : "\(filas.count) cambios descartados.")
                await cargarRegistro()
            } catch { c.avisar("no se pudo guardar en este iphone.", error: true) }
        }
    }

    private func deshacer(_ ref: String) {
        Task {
            // Lo que se cambió después se respeta, y se dice (mirado antes de deshacer, sobre lo que se ve).
            let dh = registro.first { $0["id"]?.comoId == ref }?["deshacer"]?.objeto ?? [:]
            var valores: [String: JSONValue?] = [:]
            if let doc = await c.documentoVisible() { for k in OperacionesExtra.clavesConector { valores[k] = (try? doc.valor(de: k)) ?? nil } }
            let respetado = ParcheConector.deshacer(dh, valores)?.saltado ?? false
            guard await c.guardar(OperacionesExtra.op(OperacionesExtra.quitarConector, ["ref": .string(ref)])) else { return }
            await cargarRegistro()
            guard registro.first(where: { $0["id"]?.comoId == ref })?["deshecho"]?.booleano == true else {
                Haptica.error()
                c.avisar("no se ha podido deshacer: todo sigue como estaba.", error: true)
                return
            }
            Haptica.ligera()
            c.avisar(respetado ? "deshecho, menos lo que habías cambiado después." : "deshecho.")
        }
    }
}

// La bandeja encima de lo que haya abierto (un aviso con un editor a medias): con su «cerrar.».
struct HojaPropuestas: View {
    @Environment(\.dismiss) private var cerrar
    var body: some View {
        NavigationStack {
            BandejaView()
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("cerrar.") { cerrar() } } }
        }
    }
}
