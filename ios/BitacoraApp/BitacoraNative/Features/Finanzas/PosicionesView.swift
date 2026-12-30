import SwiftUI

// 3.6 (09-12): lo de las inversiones que la web ganó el 08-12 (js/inversion.js, «POSICIONES Y PRECIOS EN DIRECTO»):
// horizonte, riesgo y «cuenta en tu patrimonio» de cada cuenta, sus posiciones (compras y ventas con coste medio),
// el plan de cada una, cuentas nuevas y los precios de CoinGecko y Yahoo cada minuto con Finanzas a la vista. Las cifras
// y lo que se guarda salen del motor (finanzas-puente.js), con las mismas funciones que la web.

private func escribirInv(_ c: AppCoordinator, _ funcion: String, _ args: [String]) async throws -> String? {
    let m = try await motorListo(c)
    let r = try await m.crudo(funcion, args)
    guard await encolarCambiosFinanzas(r, c) else { throw ErrorMotorFinanzas.js("no se pudo guardar en este iPhone.") }
    return (try? LectorJSON.valor(r))?["resultado"]?.texto
}

private func pctTexto(_ v: Double?, _ dec: Int = 2) -> String {
    guard let v, v.isFinite else { return "" }
    return (v > 0 ? "+" : v < 0 ? "−" : "") + String(format: "%.\(dec)f", abs(v)).replacingOccurrences(of: ".", with: ",") + " %"
}

private func cantidadTexto(_ v: Double) -> String {
    let f = NumberFormatter()
    f.locale = Locale(identifier: "es_ES"); f.numberStyle = .decimal; f.maximumFractionDigits = 8
    return f.string(from: NSNumber(value: v)) ?? String(v)
}

private func numeroEditable(_ v: Double?) -> String {
    guard let v else { return "" }
    return v == v.rounded() ? String(Int(v)) : String(v).replacingOccurrences(of: ".", with: ",")
}

let horizontesInversion: [(String, String)] = [("", "sin horizonte"), ("corto", "corto plazo"), ("medio", "medio plazo"), ("largo", "largo plazo")]
let riesgosInversion: [(String, String)] = [("", "sin riesgo"), ("bajo", "riesgo bajo"), ("medio", "riesgo medio"), ("alto", "riesgo alto")]

// MARK: - datos

struct PatrimonioFin: Decodable, Equatable {
    struct Apartado: Decodable, Equatable, Identifiable { let nombre: String; let valor: Double; var id: String { nombre } }
    struct Inversion: Decodable, Equatable, Identifiable {
        let id, nombre, etiquetas: String
        let valor, aportado, ganancia: Double
        let pct: Double?
        let vivo, fuera: Bool
    }
    let total, liquido, apartado, dentro, fuera: Double
    let patrimonio: Double?
    let ahorro: [Apartado]
    let inversiones: [Inversion]
}

struct DatosPosiciones: Decodable, Equatable {
    struct Op: Decodable, Equatable, Identifiable { let id, fecha, dia, tipo: String; let cantidad, precio, comision: Double }
    struct Plan: Decodable, Equatable { let motivo, salida, cada: String; let objetivo, aportacion: Double? }
    struct Pos: Decodable, Equatable, Identifiable {
        let id, nombre, simbolo, tipo, fuente, idPrecio, precioEn: String
        let cantidad, coste, medio, realizado: Double
        let precio, cambio24h, valor, ganancia, pct: Double?
        let operaciones: [Op]
        let plan: Plan
    }
    let horizonte, riesgo: String
    let enPatrimonio: Bool
    let efectivo: Double
    let sinPrecio: Bool
    let posiciones: [Pos]
}

struct ActivoCotizado: Decodable, Equatable, Identifiable, Hashable {
    let fuente, id, nombre: String
    let simbolo: String?
    let tipo: String?
    let mercado: String?
    var clave: String { fuente + ":" + id }
    var detalle: String {
        [simbolo, tipo.map { ["cripto": "cripto", "accion": "acción", "etf": "etf", "fondo": "fondo"][$0] ?? $0 }, mercado]
            .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    }
}

// MARK: - precios

/// invActualizarPrecios en el iPhone: pide a la función `cotizaciones` los precios de las posiciones y se los pasa al
/// motor. Los últimos se guardan en el iPhone (como `bitacora-precios` en la web) para que sin red sigan valiendo.
@MainActor
enum PreciosInversion {
    private static var ultima = Date.distantPast
    private static var guardadosPuestos = false
    private static let clave = "bitacora-precios"

    /// true si llegaron precios nuevos (para repintar).
    @discardableResult
    static func actualizar(_ c: AppCoordinator, forzar: Bool = false) async -> Bool {
        guard let motor = try? await motorListo(c) else { return false }
        if !guardadosPuestos, let g = UserDefaults.standard.string(forKey: clave) {
            guardadosPuestos = true
            _ = try? await motor.crudo("inversionPrecios", [g])
        }
        guard forzar || Date().timeIntervalSince(ultima) > 55 else { return false }
        guard let pd = try? await motor.crudo("inversionPreciosPedir"),
              let pedir = try? JSONSerialization.jsonObject(with: pd) as? [String: Any] else { return false }
        let cripto = pedir["cripto"] as? [String] ?? [], valores = pedir["valores"] as? [String] ?? []
        guard !(cripto.isEmpty && valores.isEmpty) else { return false }
        ultima = Date()
        guard let s = try? await c.entorno.auth.sesionValida(),
              let cuerpo = try? JSONSerialization.data(withJSONObject: ["cripto": cripto, "valores": valores]) else { return false }
        let cliente = c.entorno.cliente
        guard let res = try? await cliente.enviar(cliente.peticion("functions/v1/cotizaciones", metodo: "POST", token: s.accessToken, cuerpo: cuerpo, tiempo: 15)),
              res.1 == 200, let texto = String(data: res.0, encoding: .utf8) else { return false }
        guardar(res.0)
        guard let r = try? await motor.crudo("inversionPrecios", [texto]) else { return false }
        _ = await encolarCambiosFinanzas(r, c)
        return true
    }

    private static func guardar(_ nuevos: Data) {
        guard let n = try? JSONSerialization.jsonObject(with: nuevos) as? [String: Any] else { return }
        var todo = UserDefaults.standard.string(forKey: clave).flatMap { $0.data(using: .utf8) }
            .flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
        for k in ["cripto", "valores"] {
            var grupo = todo[k] as? [String: Any] ?? [:]
            for (id, v) in n[k] as? [String: Any] ?? [:] where !(v is NSNull) { grupo[id] = v }
            todo[k] = grupo
        }
        if let d = try? JSONSerialization.data(withJSONObject: todo), let s = String(data: d, encoding: .utf8) {
            UserDefaults.standard.set(s, forKey: clave)
        }
    }

    /// invOpBuscar: bitcoin, VWCE, un ISIN... nil si no se pudo buscar.
    static func buscar(_ c: AppCoordinator, _ q: String) async -> [ActivoCotizado]? {
        guard let s = try? await c.entorno.auth.sesionValida(),
              let cuerpo = try? JSONSerialization.data(withJSONObject: ["buscar": q]) else { return nil }
        let cliente = c.entorno.cliente
        struct R: Decodable { let resultados: [ActivoCotizado]? }
        guard let res = try? await cliente.enviar(cliente.peticion("functions/v1/cotizaciones", metodo: "POST", token: s.accessToken, cuerpo: cuerpo, tiempo: 15)),
              res.1 == 200, let r = try? JSONDecoder().decode(R.self, from: res.0) else { return nil }
        return r.resultados ?? []
    }
}

// MARK: - «todo tu dinero.» (pestaña cuentas)

/// renderPatrimonioMovil: lo líquido, lo apartado y lo invertido en una tarjeta, con el reparto en una barra.
private struct Subrayado: ViewModifier {
    let color: Color
    func body(content: Content) -> some View {
        content.background(alignment: .bottom) { color.opacity(0.45).frame(height: 9).padding(.horizontal, -3).padding(.bottom, 1) }
    }
}

struct TodoTuDinero: View {
    let p: PatrimonioFin
    let oculto: Bool
    let abrir: (String) -> Void
    let nueva: () -> Void

    private func din(_ v: Double) -> String { CifraFin.texto(v, oculto: oculto) }
    private var partes: [(String, Double, Color)] {
        [("líquido", p.liquido, ColorObjetivo.oro), ("apartado", p.apartado, ColorObjetivo.salvia),
         ("invertido", p.dentro, Lienzo.naranja), ("fuera del patrimonio", p.fuera, ColorObjetivo.lila)].filter { $0.1 > 0 }
    }

    // Cada bloque con su nombre y su total subrayados de su color, sin nada en medio; las cuentas líquidas ya están arriba, en sus tarjetas.
    var body: some View {
        TarjetaSeccion(titulo: "todo tu dinero.", detalle: din(p.total)) {
            if let pat = p.patrimonio {
                Text("tu patrimonio, \(din(pat)).").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).padding(.bottom, Medida.xs)
            }
            if p.total > 0 {
                GeometryReader { g in
                    HStack(spacing: 2) {
                        ForEach(partes, id: \.0) { x in
                            RoundedRectangle(cornerRadius: 3).fill(x.2).frame(width: max(4, (g.size.width - CGFloat(partes.count - 1) * 2) * x.1 / p.total))
                        }
                    }
                }
                .frame(height: 8)
                .accessibilityHidden(true)
            }
            cabeza("líquido", p.liquido, ColorObjetivo.oro)
            if p.apartado > 0 || !p.ahorro.isEmpty {
                cabeza("apartado", p.apartado, ColorObjetivo.salvia)
                ForEach(p.ahorro) { a in FilaDato(etiqueta: a.nombre + ".", valor: din(a.valor), separador: false) }
            }
            cabeza("invertido", p.dentro, Lienzo.naranja)
            ForEach(p.inversiones.filter { !$0.fuera }) { fila($0) }
            if p.fuera > 0 {
                cabeza("fuera del patrimonio", p.fuera, ColorObjetivo.lila)
                ForEach(p.inversiones.filter { $0.fuera }) { fila($0) }
            }
            Button(action: nueva) {
                Label("nueva cuenta de inversión.", systemImage: "plus")
                    .font(Letra.pieFuerte).foregroundStyle(Lienzo.naranjaProfundo)
                    .frame(minHeight: Medida.toque)
            }
            .buttonStyle(.pulsable(0.94))
        }
    }

    private func cabeza(_ nombre: String, _ v: Double, _ color: Color) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
            Text(nombre + ".").font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta).lineLimit(1).minimumScaleFactor(0.85).modifier(Subrayado(color: color))
            Spacer(minLength: Medida.xs)
            if p.total > 0, v > 0 {
                Text("\(Int((v / p.total * 100).rounded())) %").font(Letra.pie).monospacedDigit().foregroundStyle(Lienzo.tinta.opacity(0.75))
            }
            Text(din(v)).font(Letra.numero).monospacedDigit().foregroundStyle(Lienzo.tinta).modifier(Subrayado(color: color))
        }
        .padding(.top, Medida.m)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private func fila(_ i: PatrimonioFin.Inversion) -> some View {
        Button { abrir(i.id) } label: {
            HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(i.nombre + ".").font(Letra.cuerpo).foregroundStyle(Lienzo.tinta)
                    if i.vivo { Text("en directo.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
                }
                Spacer(minLength: Medida.xs)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(din(i.valor)).font(Letra.numero).foregroundStyle(Lienzo.tinta).monospacedDigit()
                    Text(oculto ? "•••" : CifraFin.texto(i.ganancia, oculto: false, signo: true) + (i.pct.map { ", " + pctTexto($0, 1) } ?? ""))
                        .font(Letra.pie).monospacedDigit()
                        .foregroundStyle(i.ganancia < 0 ? Lienzo.negativo : Lienzo.tintaSecundaria)
                }
            }
            .padding(.vertical, Medida.xs)
            .contentShape(Rectangle())
        }
        .buttonStyle(.pulsable)
        .accessibilityHint("abre la cuenta de inversión")
    }
}

// MARK: - cuenta nueva

struct NuevaInversionView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let creada: (String) -> Void
    @State private var nombre = ""
    @State private var notas = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            FormCasa {
                Section {
                    TextField("Trade Republic, MyInvestor...", text: $nombre)
                    TextField("notas (opcional)", text: $notas)
                } footer: {
                    Text(error ?? "Sus traspasos «a tu inversión» se reconocen por su nombre en el concepto. Si es la segunda cuenta, la primera conserva los suyos.")
                        .foregroundStyle(error == nil ? Lienzo.tintaSecundaria : Lienzo.negativo)
                }
                BotonFin(texto: "crear la cuenta.", acento: true) {
                    Task {
                        do {
                            let id = try await escribirInv(c, "inversionCrear", [nombre, notas])
                            cerrar()
                            if let id { creada(id) }
                        } catch { self.error = mensajeMotor(error, "no se pudo crear.") }
                    }
                }
                .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
            }
            .font(Letra.cuerpo)
            .scrollContentBackground(.hidden)
            .background(Lienzo.fondo)
            .navigationTitle("nueva inversión.")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { cerrar() } } }
        }
    }
}

// MARK: - en la ficha de la cuenta

enum HojaPosicion: Identifiable {
    case operacion(DatosPosiciones.Pos?), posicion(String)
    var id: String {
        switch self {
        case .operacion(let p): return "op:" + (p?.id ?? "nueva")
        case .posicion(let id): return "pos:" + id
        }
    }
}

/// invAjustesHtml e invPosicionesHtml, como secciones de la ficha (FichaInversionView, que lleva el estado y las hojas:
/// un `.sheet` o un `.task` dentro de un Form se aplicaría a cada fila).
struct SeccionesPosiciones: View {
    let nombre: String
    let d: DatosPosiciones?
    let oculto: Bool
    let abrir: (HojaPosicion) -> Void
    let ajustar: (String, String) -> Void

    private func din(_ v: Double) -> String { CifraFin.texto(v, oculto: oculto) }

    var body: some View {
        Section {
            CampoNombreCuenta(nombre: nombre) { ajustar("nombre", $0) }
            Picker("horizonte.", selection: Binding(get: { d?.horizonte ?? "" }, set: { ajustar("horizonte", $0) })) {
                ForEach(horizontesInversion, id: \.0) { Text($0.1).tag($0.0) }
            }
            Picker("riesgo.", selection: Binding(get: { d?.riesgo ?? "" }, set: { ajustar("riesgo", $0) })) {
                ForEach(riesgosInversion, id: \.0) { Text($0.1).tag($0.0) }
            }
            Toggle("cuenta en tu patrimonio.", isOn: Binding(get: { d?.enPatrimonio ?? true }, set: { ajustar("enPatrimonio", $0 ? "true" : "false") }))
                .tint(Lienzo.naranja)
        } header: { Text("la cuenta.") } footer: {
            Text("Fuera del patrimonio (lo volátil, como la cripto), suma en todo tu dinero pero no en el patrimonio ni en su objetivo.")
        }

        Section {
            if let d, !d.posiciones.isEmpty {
                if porPeso.count > 1 { reparto }
                ForEach(porPeso) { p in
                    Button { abrir(.posicion(p.id)) } label: { filaPosicion(p) }
                        .buttonStyle(.pulsable)
                }
                if d.efectivo > 0 || d.sinPrecio {
                    Text((d.efectivo > 0 ? "Más \(din(d.efectivo)) de efectivo sin invertir en la cuenta. " : "")
                         + (d.sinPrecio ? "Lo que no tiene precio cuenta a lo que costó." : "Precios de CoinGecko y Yahoo Finance, al día cada minuto con Finanzas abierta."))
                        .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                }
            } else {
                Text("Sin posiciones. Si en esta cuenta compras activos concretos (bitcoin, una acción, un ETF), apúntalos y su valor irá al día solo.")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
            }
            Button { abrir(.operacion(nil)) } label: { Label("compra o venta.", systemImage: "plus") }
                .foregroundStyle(Lienzo.naranjaProfundo)
        } header: { Text("posiciones.") }
    }

    // Como la web: la que más pesa primero, y cuánto es cada una de la cuenta (lo que está sin invertir también cuenta).
    private func vale(_ p: DatosPosiciones.Pos) -> Double { max(0, p.valor ?? p.coste) }
    private var porPeso: [DatosPosiciones.Pos] { (d?.posiciones ?? []).sorted { vale($0) > vale($1) } }
    private var totalCuenta: Double { porPeso.reduce(0) { $0 + vale($1) } + max(0, d?.efectivo ?? 0) }
    private func peso(_ v: Double) -> String {
        guard totalCuenta > 0 else { return "" }
        let x = v / totalCuenta * 100
        return x > 0 && x < 1 ? "menos del 1 %" : "\(Int(x.rounded())) %"
    }
    private var reparto: some View {
        let partes = porPeso.map { vale($0) }.filter { $0 > 0 }
        let sueltos = max(0, d?.efectivo ?? 0)
        let huecos = CGFloat(max(0, partes.count - (sueltos > 0 ? 0 : 1))) * 2
        return GeometryReader { g in
            HStack(spacing: 2) {
                ForEach(partes.indices, id: \.self) { i in
                    Rectangle().fill(Lienzo.naranja.opacity([1, 0.72, 0.52, 0.36][min(i, 3)]))
                        .frame(width: max(2, (g.size.width - huecos) * partes[i] / max(totalCuenta, 0.01)))
                }
                if sueltos > 0 { Rectangle().fill(Lienzo.filo) }
            }
        }
        .frame(height: 8)
        .clipShape(Capsule())
        .padding(.vertical, 4)
        .accessibilityHidden(true)
    }

    private func filaPosicion(_ p: DatosPosiciones.Pos) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Medida.xs) {
            VStack(alignment: .leading, spacing: 2) {
                Text(p.nombre).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                Text([porPeso.count > 1 ? peso(vale(p)) : "", p.simbolo, p.tipo, "\(cantidadTexto(p.cantidad)) a \(din(p.medio)) de media"].filter { !$0.isEmpty }.joined(separator: ", "))
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                Text(p.precio.map { "precio \(FormatoFin.dinero($0))" + (p.cambio24h.map { ", hoy \(pctTexto($0))" } ?? "") } ?? "sin precio.")
                    .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
            }
            Spacer(minLength: Medida.xs)
            VStack(alignment: .trailing, spacing: 2) {
                Text(din(p.valor ?? p.coste)).font(Letra.numero).foregroundStyle(Lienzo.tinta).monospacedDigit()
                if let g = p.ganancia {
                    Text(oculto ? "•••" : CifraFin.texto(g, oculto: false, signo: true) + ", " + pctTexto(p.pct))
                        .font(Letra.pie).monospacedDigit().foregroundStyle(g < 0 ? Lienzo.negativo : Lienzo.positivo)
                }
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityHint("abre sus operaciones y su plan")
    }
}

/// El nombre de la cuenta: se guarda al pulsar «hecho» en el teclado o al salir del campo.
private struct CampoNombreCuenta: View {
    let nombre: String
    let guardar: (String) -> Void
    @State private var texto = ""
    @FocusState private var enfocado: Bool

    var body: some View {
        LabeledContent("nombre.") {
            TextField("nombre", text: $texto)
                .multilineTextAlignment(.trailing)
                .submitLabel(.done)
                .focused($enfocado)
        }
        .onAppear { texto = nombre }
        .onChange(of: nombre) { _, n in texto = n }
        .onChange(of: enfocado) { _, dentro in
            guard !dentro else { return }
            let t = texto.trimmingCharacters(in: .whitespacesAndNewlines)
            if t.isEmpty { texto = nombre } else if t != nombre { guardar(t) }
        }
    }
}

// MARK: - compra o venta

/// openInvOperacion / guardarInvOperacion.
struct OperacionInversionView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let cuenta: String
    let posicion: DatosPosiciones.Pos?

    @State private var activo: ActivoCotizado?
    @State private var buscar = ""
    @State private var resultados: [ActivoCotizado]?
    @State private var buscando = false
    @State private var venta = false
    @State private var cantidad = ""
    @State private var precio = ""
    @State private var comision = ""
    @State private var fecha = Date()
    @State private var error: String?
    @State private var guardando = false

    var body: some View {
        NavigationStack {
            FormCasa {
                Section {
                    if let a = activo {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(a.nombre).font(Letra.cuerpoFuerte)
                                if !a.detalle.isEmpty { Text(a.detalle).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
                            }
                            Spacer()
                            if posicion == nil {
                                Button { activo = nil } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Lienzo.tintaTerciaria) }
                                    .accessibilityLabel("cambiar de activo")
                            }
                        }
                    } else {
                        TextField("bitcoin, VWCE, un ISIN...", text: $buscar)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                        if buscando { Text("buscando.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
                        else if let r = resultados {
                            if r.isEmpty { Text("no aparece nada.").font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria) }
                            ForEach(r) { x in
                                Button { activo = x } label: {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(x.nombre).font(Letra.cuerpoFuerte).foregroundStyle(Lienzo.tinta)
                                        Text(x.detalle).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                                    }
                                }
                            }
                        }
                    }
                } header: { Text("activo.") }

                Section {
                    Picker("tipo.", selection: $venta) {
                        Text("compra.").tag(false)
                        Text("venta.").tag(true)
                    }
                    .pickerStyle(.segmented)
                    campo("cantidad.", "0,006827", $cantidad)
                    campo("precio por unidad.", posicion?.precio.map { numeroEditable($0) } ?? "43.787,72", $precio)
                    campo("comisión.", "0,00", $comision)
                    DatePicker("fecha.", selection: $fecha, displayedComponents: .date)
                } footer: {
                    if let error { Text(error).foregroundStyle(Lienzo.negativo) }
                    else { Text("Precio y comisión en euros. La comisión cuenta en el coste medio.") }
                }

                BotonFin(texto: guardando ? "guardando." : "guardar.", acento: true) { Task { await guardar() } }
                    .disabled(guardando)
                    .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
            }
            .font(Letra.cuerpo)
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .background(Lienzo.fondo)
            .navigationTitle("compra o venta.")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("cancelar.") { cerrar() } } }
            .task(id: buscar) {
                let q = buscar.trimmingCharacters(in: .whitespaces)
                guard activo == nil, q.count >= 2 else { resultados = nil; return }
                try? await Task.sleep(nanoseconds: 350_000_000)
                guard !Task.isCancelled else { return }
                buscando = true
                let r = await PreciosInversion.buscar(c, q)
                guard !Task.isCancelled else { return }
                buscando = false
                resultados = r
                if r == nil { error = "no se ha podido buscar." }
            }
            .onAppear {
                if let p = posicion, activo == nil {
                    activo = ActivoCotizado(fuente: p.fuente, id: p.idPrecio, nombre: p.nombre, simbolo: p.simbolo, tipo: nil, mercado: nil)
                }
            }
        }
    }

    private func campo(_ titulo: String, _ ejemplo: String, _ valor: Binding<String>) -> some View {
        HStack {
            Text(titulo)
            Spacer()
            TextField(ejemplo, text: valor).keyboardType(.decimalPad).multilineTextAlignment(.trailing).monospacedDigit().frame(maxWidth: 160)
        }
    }

    private func guardar() async {
        guard let a = activo else { error = "Elige el activo."; return }
        var act: [String: Any] = ["fuente": a.fuente, "id": a.id, "simbolo": a.simbolo ?? "", "nombre": a.nombre, "tipo": a.tipo ?? (a.fuente == "coingecko" ? "cripto" : "accion")]
        if let p = posicion { act["posId"] = p.id }
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        let op: [String: Any] = ["tipo": venta ? "venta" : "compra", "cantidad": cantidad, "precio": precio, "comision": comision, "fecha": f.string(from: fecha)]
        guard let ad = try? JSONSerialization.data(withJSONObject: act), let od = try? JSONSerialization.data(withJSONObject: op),
              let at = String(data: ad, encoding: .utf8), let ot = String(data: od, encoding: .utf8) else { return }
        guardando = true; defer { guardando = false }
        do {
            _ = try await escribirInv(c, "inversionOperacion", [cuenta, at, ot])
            Haptica.ligera()
            await PreciosInversion.actualizar(c, forzar: true)
            cerrar()
        } catch { self.error = mensajeMotor(error, "no se pudo guardar.") }
    }
}

// MARK: - una posición

/// openInvPosicion: sus operaciones y su plan.
struct PosicionInversionView: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.dismiss) private var cerrar
    let cuenta: String
    let posId: String
    let oculto: Bool

    @State private var p: DatosPosiciones.Pos?
    @State private var motivo = ""
    @State private var objetivo = ""
    @State private var aportacion = ""
    @State private var cada = ""
    @State private var salida = ""
    @State private var error: String?
    @State private var borrarOp: DatosPosiciones.Op?
    @State private var borrarPos = false
    @State private var operacion = false

    var body: some View {
        NavigationStack {
            FormCasa {
                if let p {
                    Section {
                        Text("Tienes \(cantidadTexto(p.cantidad)) a \(CifraFin.texto(p.medio, oculto: oculto)) de media" + (p.realizado != 0 ? ", y \(p.realizado >= 0 ? "ganaste" : "perdiste") \(CifraFin.texto(abs(p.realizado), oculto: oculto)) en lo que vendiste." : "."))
                            .font(Letra.detalle).foregroundStyle(Lienzo.tintaSecundaria)
                        ForEach(p.operaciones) { o in
                            HStack(alignment: .firstTextBaseline) {
                                Text(o.dia).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).frame(width: 52, alignment: .leading)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(o.tipo + ".").font(Letra.cuerpoFuerte)
                                    Text("\(cantidadTexto(o.cantidad)) a \(FormatoFin.dinero(o.precio))" + (o.comision > 0 ? ", \(FormatoFin.dinero(o.comision)) de comisión" : ""))
                                        .font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria)
                                }
                            }
                            .swipeActions { Button("borrar", role: .destructive) { borrarOp = o } }
                            .contextMenu { Button("borrar esta operación.", role: .destructive) { borrarOp = o } }
                        }
                        Button { operacion = true } label: { Label("compra o venta.", systemImage: "plus") }
                            .foregroundStyle(Lienzo.naranjaProfundo)
                    } header: { Text("operaciones.") } footer: { Text("Desliza una operación para borrarla.") }

                    Section {
                        TextField("diversificar, apuesta a largo plazo...", text: $motivo, axis: .vertical).lineLimit(1...4)
                        HStack { Text("precio objetivo."); Spacer(); TextField("opcional", text: $objetivo).keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(maxWidth: 140) }
                        HStack { Text("aportación periódica."); Spacer(); TextField("opcional", text: $aportacion).keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(maxWidth: 140) }
                        Picker("cada.", selection: $cada) {
                            Text("sin aportación").tag("")
                            Text("semana").tag("semana")
                            Text("mes").tag("mes")
                            Text("trimestre").tag("trimestre")
                        }
                        TextField("cuándo venderías: si baja un 30 %, en 2030...", text: $salida)
                    } header: { Text("el plan.") } footer: {
                        if let error { Text(error).foregroundStyle(Lienzo.negativo) }
                    }

                    BotonFin(texto: "guardar el plan.", acento: true) { Task { await guardarPlan() } }
                        .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 4, trailing: 16))
                    Button("eliminar posición.", role: .destructive) { borrarPos = true }
                        .frame(maxWidth: .infinity)
                } else {
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
            .font(Letra.cuerpo)
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .background(Lienzo.fondo)
            .navigationTitle((p?.nombre ?? "posición") + ".")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("cerrar.") { cerrar() } } }
            .task { await cargar(conPlan: true) }
            .hoja(isPresented: $operacion, onDismiss: { Task { await cargar(conPlan: false) } }) { OperacionInversionView(cuenta: cuenta, posicion: p) }
            .confirmationDialog("¿Borrar esta operación?", isPresented: Binding(get: { borrarOp != nil }, set: { if !$0 { borrarOp = nil } }), titleVisibility: .visible) {
                Button("borrar.", role: .destructive) {
                    if let o = borrarOp { Task { await escribir("inversionBorrarOperacion", [cuenta, posId, o.id]); await cargar(conPlan: false) } }
                }
            }
            .confirmationDialog("¿Eliminar esta posición con todas sus operaciones? No borra nada de tus movimientos.", isPresented: $borrarPos, titleVisibility: .visible) {
                Button("eliminar.", role: .destructive) { Task { if await escribir("inversionBorrarPosicion", [cuenta, posId]) { cerrar() } } }
            }
        }
    }

    private func cargar(conPlan: Bool) async {
        guard let m = try? await motorListo(c), let d = try? await m.llamar("inversionPosiciones", [cuenta], como: DatosPosiciones.self) else { return }
        p = d.posiciones.first { $0.id == posId }
        if conPlan, let pl = p?.plan {
            motivo = pl.motivo; salida = pl.salida; cada = pl.cada
            objetivo = numeroEditable(pl.objetivo); aportacion = numeroEditable(pl.aportacion)
        }
    }

    @discardableResult
    private func escribir(_ f: String, _ args: [String]) async -> Bool {
        do { _ = try await escribirInv(c, f, args); return true }
        catch { self.error = mensajeMotor(error, "no se pudo guardar."); return false }
    }

    private func guardarPlan() async {
        let plan: [String: Any] = ["motivo": motivo, "objetivo": objetivo, "aportacion": aportacion, "cada": cada, "salida": salida]
        guard let d = try? JSONSerialization.data(withJSONObject: plan), let t = String(data: d, encoding: .utf8) else { return }
        if await escribir("inversionPlan", [cuenta, posId, t]) { Haptica.ligera(); cerrar() }
    }
}
