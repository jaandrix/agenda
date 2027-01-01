import SwiftUI

// El icono de cada tipo de «apuntar.», del mismo juego.
struct IconoApunte: View {
    let tipo: String
    private static let de = ["tarea": "plan", "evento": "calendario", "gasto": "gasto", "nota": "notas", "compra": "despensa", "rutina": "rutinas", "viaje": "viajes"]

    var body: some View { IconoSolido(nombre: Self.de[tipo] ?? "estudios").aspectRatio(1, contentMode: .fit) }
}

// Catálogo común (doc 03): lienzo de 24, trazo de 1,9 con extremos y uniones redondos, siluetas simples y un solo
// detalle lleno que, activo, toma el color de `detalle`. Sin SF Symbols ni letras. La barra y el menú salen de aquí.
struct Icono: View {
    let id: String
    var activo = false
    var detalle: Color = Paleta.acento

    // Vistas de la web → metáfora del catálogo.
    static func deVista(_ vista: String) -> String {
        switch vista {
        case "calendar": "calendario"
        case "home": "panorama"
        case "planner": "plan"
        case "compra": "despensa"
        case "habits": "rutinas"
        case "notes": "notas"
        case "events": "eventos"
        case "finances": "finanzas"
        case "work": "empleo"
        case "studies", "estudiar", "universidad": "estudios"
        case "documents": "documentos"
        case "goals": "objetivos"
        case "projects": "proyectos"
        case "links": "enlaces"
        case "culture": "ocio"
        case "friends": "social"
        case "travels": "viajes"
        case "actualizaciones": "envios"
        case "collectibles": "coleccionables"
        case "tags": "etiquetas"
        case "graph": "conexiones"
        case "bandeja": "propuestas"
        case "suggestions": "sugerencias"
        case "settings": "ajustes"
        default: vista
        }
    }

    private var trazo: StrokeStyle { StrokeStyle(lineWidth: 1.9, lineCap: .round, lineJoin: .round) }
    private var tinta: AnyShapeStyle { activo ? AnyShapeStyle(detalle) : AnyShapeStyle(.foreground) }

    private func t(_ f: @escaping (inout Path) -> Void) -> some View { Path { p in f(&p) }.stroke(style: trazo) }
    private func punto(_ x: CGFloat, _ y: CGFloat, _ d: CGFloat = 3.4) -> some View {
        Circle().fill(tinta).frame(width: d, height: d).position(x: x, y: y)
    }
    private func solido(_ x: CGFloat, _ y: CGFloat, _ d: CGFloat) -> some View {
        Circle().fill(.foreground).frame(width: d, height: d).position(x: x, y: y)
    }
    private func aro(_ x: CGFloat, _ y: CGFloat, _ d: CGFloat) -> some View {
        Circle().stroke(style: trazo).frame(width: d, height: d).position(x: x, y: y)
    }
    private func lleno(_ f: @escaping (inout Path) -> Void) -> some View { Path { p in f(&p) }.fill(tinta) }
    private func caja(_ r: CGRect, _ radio: CGFloat) -> some View {
        Path { $0.addRoundedRect(in: r, cornerSize: CGSize(width: radio, height: radio), style: .continuous) }.stroke(style: trazo)
    }
    private func arco(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, desde: CGFloat, hasta: CGFloat, giro: Double = 0) -> some View {
        Circle().trim(from: desde, to: hasta).stroke(style: trazo).frame(width: r * 2, height: r * 2)
            .rotationEffect(.degrees(giro)).position(x: x, y: y)
    }

    var body: some View {
        Group {
            if let nuevo = IconoSolido.delCatalogo[id] {
                IconoSolido(nombre: nuevo).padding(1)
            } else {
                ZStack { dibujo }
            }
        }
        .frame(width: 24, height: 24)
        .accessibilityHidden(true)
    }

    @ViewBuilder private var dibujo: some View {
        switch id {
        case "buscar":
            aro(10.5, 10.5, 12)
            t { p in p.move(to: .init(x: 15, y: 15)); p.addLine(to: .init(x: 20, y: 20)) }
        case "web":
            aro(12, 12, 17)
            Ellipse().stroke(style: trazo).frame(width: 7.5, height: 17).position(x: 12, y: 12)
            t { p in p.move(to: .init(x: 3.8, y: 12)); p.addLine(to: .init(x: 20.2, y: 12)) }
        // Ajustes (0.22): mismo trazo y mismo punto de acento que el resto del catálogo.
        case "letra":
            t { p in p.move(to: .init(x: 4, y: 19)); p.addLine(to: .init(x: 9.5, y: 5)); p.addLine(to: .init(x: 15, y: 19)) }
            t { p in p.move(to: .init(x: 6.3, y: 14)); p.addLine(to: .init(x: 12.7, y: 14)) }
            punto(18.5, 17.5, 4)
        case "datos":
            t { p in p.move(to: .init(x: 12, y: 4)); p.addLine(to: .init(x: 12, y: 14)); p.move(to: .init(x: 8, y: 10.5)); p.addLine(to: .init(x: 12, y: 14.5)); p.addLine(to: .init(x: 16, y: 10.5)) }
            t { p in p.move(to: .init(x: 4.5, y: 15)); p.addLine(to: .init(x: 4.5, y: 19.5)); p.addLine(to: .init(x: 19.5, y: 19.5)); p.addLine(to: .init(x: 19.5, y: 15)) }
        case "salir":
            t { p in p.move(to: .init(x: 13, y: 4.5)); p.addLine(to: .init(x: 5.5, y: 4.5)); p.addLine(to: .init(x: 5.5, y: 19.5)); p.addLine(to: .init(x: 13, y: 19.5)) }
            t { p in p.move(to: .init(x: 10, y: 12)); p.addLine(to: .init(x: 19.5, y: 12)); p.move(to: .init(x: 16.5, y: 9)); p.addLine(to: .init(x: 19.5, y: 12)); p.addLine(to: .init(x: 16.5, y: 15)) }
        case "correo":
            caja(CGRect(x: 3.8, y: 6, width: 16.4, height: 12), 3)
            t { p in p.move(to: .init(x: 4.5, y: 7)); p.addLine(to: .init(x: 12, y: 12.5)); p.addLine(to: .init(x: 19.5, y: 7)) }
        case "voz":
            t { p in for (x, h) in [(5.0, 4.0), (8.5, 9.0), (12.0, 14.0), (15.5, 9.0), (19.0, 4.0)] { p.move(to: .init(x: x, y: 12 - h / 2)); p.addLine(to: .init(x: x, y: 12 + h / 2)) } }
        case "suscripcion":
            caja(CGRect(x: 3.5, y: 6, width: 17, height: 12), 3)
            t { p in p.move(to: .init(x: 3.5, y: 10)); p.addLine(to: .init(x: 20.5, y: 10)) }
            punto(16.5, 14.5, 3.4)
        case "borrar":
            t { p in p.move(to: .init(x: 4.5, y: 7)); p.addLine(to: .init(x: 19.5, y: 7)); p.move(to: .init(x: 9.5, y: 7)); p.addLine(to: .init(x: 10, y: 4.5)); p.addLine(to: .init(x: 14, y: 4.5)); p.addLine(to: .init(x: 14.5, y: 7)) }
            t { p in p.move(to: .init(x: 6.5, y: 7)); p.addLine(to: .init(x: 7.5, y: 19.5)); p.addLine(to: .init(x: 16.5, y: 19.5)); p.addLine(to: .init(x: 17.5, y: 7)) }
        // 0.27: las listas de Panorama, una caja con tareas en árbol.
        case "apartados":
            caja(CGRect(x: 4, y: 4, width: 7, height: 7), 2.5)
            caja(CGRect(x: 13, y: 4, width: 7, height: 7), 2.5)
            caja(CGRect(x: 4, y: 13, width: 7, height: 7), 2.5)
            punto(16.5, 16.5, 5)
        default:
            caja(CGRect(x: 4, y: 4, width: 16, height: 16), 5)
            punto(12, 12)
        }
    }
}

// La barra de abajo usa el catálogo: el detalle lleno de la pestaña activa toma el acento.
struct IconoBarra: View {
    let id: String
    var activo = false
    var detalle: Color = Paleta.progreso

    var body: some View { Icono(id: id, activo: activo, detalle: detalle) }
}

/// La estrella de Eventos (img/marca/estrella-eventos.svg, viewBox 0 0 100 100): cuatro puntas desiguales, la larga
/// hacia arriba a la derecha.
struct EstrellaEventos: Shape {
    func path(in r: CGRect) -> Path {
        let s = min(r.width, r.height) / 100
        let ox = r.minX + (r.width - 100 * s) / 2, oy = r.minY + (r.height - 100 * s) / 2
        func q(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * s, y: oy + y * s) }
        let tramos: [(CGFloat, CGFloat, CGFloat, CGFloat, CGFloat, CGFloat)] = [
            (45.0, 4.5, 48.5, 25.5, 53.5, 25.9), (58.5, 26.3, 92.3, 6.0, 93.1, 9.1), (93.9, 12.2, 64.3, 49.0, 61.9, 56.5),
            (59.5, 64.0, 71.1, 83.0, 69.1, 84.4), (67.1, 85.8, 47.9, 69.6, 41.5, 70.6), (35.1, 71.6, 7.0, 95.9, 5.5, 94.6),
            (4.0, 93.2, 25.7, 62.0, 26.5, 57.1), (27.3, 52.2, 13.2, 47.5, 13.9, 45.4), (14.6, 43.3, 30.2, 40.4, 33.1, 36.4),
            (36.0, 32.4, 41.0, 6.5, 43, 5.5),
        ]
        var p = Path()
        p.move(to: q(43, 5.5))
        for t in tramos { p.addCurve(to: q(t.4, t.5), control1: q(t.0, t.1), control2: q(t.2, t.3)) }
        p.closeSubpath()
        return p
    }
}
