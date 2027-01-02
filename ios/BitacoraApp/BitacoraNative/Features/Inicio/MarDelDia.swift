import SwiftUI

// 3.17: el mar del día (js/mar.js). En Inicio, detrás de la barra, cada cosa con hora es una ola a su hora y el sol va por
// la hora que es. Es decorativo: lo mismo está en la lista, así que no se toca ni lo lee VoiceOver.
struct MarDia: Equatable {
    struct Cosa: Equatable { let t: Double; let ambito: Ambito; let hecha: Bool }
    var cosas: [Cosa] = []
    var esHoy = true

    static func horas(_ h: String?) -> Double? {
        let p = (h ?? "").split(separator: ":").compactMap { Double($0) }
        return p.count >= 2 ? p[0] + p[1] / 60 : nil
    }

    init(cosas: [Cosa] = [], esHoy: Bool = true) { self.cosas = cosas; self.esHoy = esHoy }

    init(_ v: VistaInicio, ahora: Date = Date()) {
        esHoy = v.dia == v.hoy
        let t = Self.hora(ahora)
        cosas = v.agenda.compactMap { c in
            guard let h = Self.horas(c.hora), !c.suave else { return nil }
            let fin = max(h, Self.horas(c.evento?.fin) ?? h)
            return Cosa(t: h, ambito: c.ambito, hecha: c.tarea != nil ? c.hecha : v.dia < v.hoy || (esHoy && fin < t))
        }.sorted { $0.t < $1.t }
    }

    static func hora(_ d: Date) -> Double {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = CalendarioBitacora.madrid.zona
        let c = cal.dateComponents([.hour, .minute], from: d)
        return Double(c.hour ?? 0) + Double(c.minute ?? 0) / 60
    }
}

// marTrazar: las olas se combinan, no se suman; varias juntas no se amontonan y ningún punto pisa a otro.
struct TrazoMar {
    static let alto: CGFloat = 218
    private static let nivel: CGFloat = 84, cresta: CGFloat = 32, ladera: CGFloat = 18, hueco: CGFloat = 15, borde: CGFloat = 26
    let ancho: CGFloat
    let puntos: [CGFloat]
    private let de: Double, a: Double

    init(ancho: CGFloat, cosas: [MarDia.Cosa]) {
        self.ancho = ancho
        let de = min(7, cosas.map { $0.t.rounded(.down) }.min() ?? 7), a = max(22, cosas.map { $0.t.rounded(.up) }.max() ?? 22)
        self.de = de; self.a = a
        var ultimo = -CGFloat.infinity
        var p = cosas.map { c -> CGFloat in
            let x = max(Self.x(c.t, de, a, ancho), ultimo + Self.hueco)
            ultimo = x
            return x
        }
        var tope = ancho - Self.borde
        for i in p.indices.reversed() {
            guard p[i] > tope else { break }
            p[i] = tope
            tope -= Self.hueco
        }
        puntos = p
    }

    private static func x(_ t: Double, _ de: Double, _ a: Double, _ ancho: CGFloat) -> CGFloat {
        borde + CGFloat((min(a, max(de, t)) - de) / (a - de)) * (ancho - 2 * borde)
    }
    func x(_ t: Double) -> CGFloat { Self.x(t, de, a, ancho) }
    func y(_ x: CGFloat) -> CGFloat {
        let quieto = puntos.reduce(CGFloat(1)) { r, q in r * (1 - exp(-((x - q) * (x - q)) / (Self.ladera * Self.ladera))) }
        return Self.nivel + Self.cresta / 7 * sin(x / (Self.ladera * 3.5)) - Self.cresta * (1 - quieto)
    }

    func agua(_ f: (CGFloat) -> CGFloat) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: -3, y: Self.alto))
        for x in stride(from: CGFloat(-3), through: ancho + 3, by: 3) { p.addLine(to: CGPoint(x: x, y: f(x))) }
        p.addLine(to: CGPoint(x: ancho + 3, y: Self.alto))
        p.closeSubpath()
        return p
    }
}

// El agua y las marcas, dibujadas una vez: la marea solo las mueve (escala y opacidad), sin volver a pintarlas.
private struct OlasMar: View, Equatable {
    let dia: MarDia
    let ancho: CGFloat

    private enum Tono {
        // Las tres aguas: claro .30 .20 .24, oscuro .30 .16 .18.
        static let una = Color(claro: 0x7A9FD6, oscuro: 0x5F86CC, alfaClaro: 0.30, alfaOscuro: 0.30)
        static let dos = Color(claro: 0x7A9FD6, oscuro: 0x5F86CC, alfaClaro: 0.20, alfaOscuro: 0.16)
        static let tres = Color(claro: 0x7A9FD6, oscuro: 0x5F86CC, alfaClaro: 0.24, alfaOscuro: 0.18)
    }

    var body: some View {
        let m = TrazoMar(ancho: ancho, cosas: dia.cosas)
        Canvas { c, _ in
            let sup = m.agua(m.y)
            c.fill(sup, with: .color(Lienzo.fondo))
            c.fill(sup, with: .color(Tono.una))
            c.fill(m.agua { 116 - 6 * sin($0 / 52 + 1) }, with: .color(Tono.dos))
            c.fill(m.agua { 150 - 5 * sin($0 / 44 + 3) }, with: .color(Tono.tres))
        }
        .frame(width: ancho, height: TrazoMar.alto)
    }
}

private struct MarcasMar: View, Equatable {
    let dia: MarDia
    let ancho: CGFloat

    private enum Tono {
        static let sol = Color(claro: 0xF0B45C, oscuro: 0xE0A45A)
        static let luna = Color(claro: 0xC3CBDA, oscuro: 0xD8D3C6)
    }

    var body: some View {
        let m = TrazoMar(ancho: ancho, cosas: dia.cosas)
        ZStack(alignment: .bottom) {
            if dia.esHoy {
                TimelineView(.everyMinute) { ctx in
                    let t = MarDia.hora(ctx.date), x = m.x(t)
                    Circle().fill(t < 7 || t >= 21 ? Tono.luna : Tono.sol)
                        .frame(width: 22, height: 22)
                        .position(x: x, y: m.y(x) - 4.6)
                }
                .frame(width: ancho, height: TrazoMar.alto)
            }
            Canvas { c, _ in
                var libre: CGFloat = -99
                for (i, cosa) in dia.cosas.enumerated() {
                    let x = m.puntos[i], y = m.y(x)
                    if x - libre >= 24 {
                        libre = x
                        c.draw(Text("\(Int(cosa.t))").font(Letra.hora).foregroundStyle(Lienzo.tintaSecundaria), at: CGPoint(x: x, y: y - 17))
                    }
                    let r = CGRect(x: x - 5.5, y: y - 5.5, width: 11, height: 11)
                    c.fill(Path(ellipseIn: r.insetBy(dx: -1.2, dy: -1.2)), with: .color(Lienzo.fondo))
                    if cosa.hecha { c.stroke(Path(ellipseIn: r.insetBy(dx: 1, dy: 1)), with: .color(cosa.ambito.punto), lineWidth: 2.3) }
                    else { c.fill(Path(ellipseIn: r), with: .color(cosa.ambito.punto)) }
                }
            }
            .frame(width: ancho, height: TrazoMar.alto)
        }
    }
}

// 3.18 (Alejandro: «pasar de no tener azul a tenerlo es muy brusco»): el mar está siempre detrás de la barra. En Inicio sube
// con las cosas del día; en lo demás, se hunde hasta quedar casi escondido detrás de la barra. Al pasar de pestaña con el dedo lo sigue.
// Lee del coordinador solo lo suyo: que cambie el mar no vuelve a evaluar el armazón.
struct MarDeFondo: View {
    @Environment(AppCoordinator.self) private var c
    @Environment(\.accessibilityReduceMotion) private var sinMovimiento
    let ancho: CGFloat
    private static let calma: CGFloat = 0.22, bajada: CGFloat = 0.72

    var body: some View {
        let inicio = c.paso.inicio(c.pestana)
        let alta: CGFloat = c.marEncogido ? Self.bajada : 1
        let marcas = c.marEncogido ? 0 : inicio
        let conDedo = c.paso.otra != nil
        ZStack(alignment: .bottom) {
            // Lo de la lista se va antes de llegar a las olas.
            LinearGradient(stops: [.init(color: Lienzo.fondo.opacity(0), location: 0), .init(color: Lienzo.fondo, location: 0.4), .init(color: Lienzo.fondo, location: 1)],
                           startPoint: .top, endPoint: .bottom)
                .frame(height: 110)
                .frame(height: TrazoMar.alto + 22, alignment: .top)
                .opacity(marcas)
            OlasMar(dia: c.mar, ancho: ancho).equatable()
                .scaleEffect(y: Self.calma + (alta - Self.calma) * inicio, anchor: .bottom)
            MarcasMar(dia: c.mar, ancho: ancho).equatable()
                .offset(y: TrazoMar.alto * 0.3 * (1 - inicio))
                .opacity(max(0, marcas * 1.6 - 0.6))
        }
        .frame(width: ancho)
        .transaction(value: c.pestana) { if !conDedo { $0.animation = sinMovimiento ? nil : .smooth(duration: 0.5) } }
        .animation(sinMovimiento ? nil : .easeOut(duration: 0.3), value: c.marEncogido)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}
