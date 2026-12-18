import SwiftUI

// 3.8: los iconos de los apartados que dibujó Alejandro (calendario, plan, finanzas, estudios, rutinas, notas, viajes y empleo
// pasaron el 12-12 al estilo del reloj de arena, ver `concavo`) (hoja «Bitácora, iconos», lienzo 96 × 96). Macizos, de trazo
// redondo; los huecos se recortan con .destinationOut. Pintan con el color de primer plano, así que valen en claro y en
// oscuro. Generados desde su definición (generar_iconos.py): si cambia un icono, se vuelve a generar, no se retoca a mano.
struct IconoSolido: View {
    let nombre: String

    // id del catálogo de `Icono` → icono nuevo. Esfuerzo diario y agente de carrera no tienen apartado propio en iOS.
    static let delCatalogo: [String: String] = [
        "inicio": "inicio", "menu": "menu",
        "calendario": "calendario", "plan": "planificador", "finanzas": "finanzas", "estudios": "estudios",
        "rutinas": "habitos", "notas": "notas", "viajes": "viajes", "coleccionables": "coleccionables", "ocio": "ocio",
        "objetivos": "objetivos", "proyectos": "proyectos", "empleo": "agenda-laboral", "profesorado": "profesorado",
    ]

    var body: some View {
        Canvas { c, tam in
            let s = min(tam.width, tam.height) / 96
            c.translateBy(x: (tam.width - 96 * s) / 2, y: (tam.height - 96 * s) / 2)
            c.scaleBy(x: s, y: s)
            Self.dibujar(nombre, en: &c)
        }
        .accessibilityHidden(true)
    }

    private static let tinta = GraphicsContext.Shading.foreground
    private static func trazo(_ w: CGFloat) -> StrokeStyle { StrokeStyle(lineWidth: w, lineCap: .round, lineJoin: .round) }
    private static func rot(_ grados: CGFloat, _ cx: CGFloat, _ cy: CGFloat) -> CGAffineTransform {
        CGAffineTransform(translationX: cx, y: cy).rotated(by: grados * .pi / 180).translatedBy(x: -cx, y: -cy)
    }

    // 12-12: iconos «estilo reloj de arena» (lados curvados hacia dentro, puntas suaves), los mismos que la barra de la web
    // (NAV_ICONOS en js/nucleo.js, rejilla 100 pasada a 96). Relleno par-impar para los huecos y trazo redondo que redondea las puntas.
    private static func concavo(_ forma: Path, en c: inout GraphicsContext) {
        c.fill(forma, with: tinta, style: FillStyle(eoFill: true))
        c.stroke(forma, with: tinta, style: trazo(6.72))
    }

    // swiftlint:disable:next function_body_length cyclomatic_complexity
    private static func dibujar(_ nombre: String, en c: inout GraphicsContext) {
        switch nombre {
        case "inicio":
            concavo(Path { p in p.move(to: CGPoint(x: 11.52, y: 11.52)); p.addQuadCurve(to: CGPoint(x: 84.48, y: 11.52), control: CGPoint(x: 48, y: 17.28)); p.addQuadCurve(to: CGPoint(x: 84.48, y: 84.48), control: CGPoint(x: 78.72, y: 48)); p.addQuadCurve(to: CGPoint(x: 11.52, y: 84.48), control: CGPoint(x: 48, y: 78.72)); p.addQuadCurve(to: CGPoint(x: 11.52, y: 11.52), control: CGPoint(x: 17.28, y: 48)); p.closeSubpath(); p.addEllipse(in: CGRect(x: 36.48, y: 36.48, width: 23.04, height: 23.04)) }, en: &c)
        case "menu":
            concavo(Path { p in p.move(to: CGPoint(x: 9.6, y: 17.28)); p.addQuadCurve(to: CGPoint(x: 86.4, y: 17.28), control: CGPoint(x: 48, y: 22.08)); p.addQuadCurve(to: CGPoint(x: 86.4, y: 30.72), control: CGPoint(x: 82.56, y: 24)); p.addQuadCurve(to: CGPoint(x: 9.6, y: 30.72), control: CGPoint(x: 48, y: 25.92)); p.addQuadCurve(to: CGPoint(x: 9.6, y: 17.28), control: CGPoint(x: 13.44, y: 24)); p.closeSubpath(); p.move(to: CGPoint(x: 9.6, y: 44.16)); p.addQuadCurve(to: CGPoint(x: 86.4, y: 44.16), control: CGPoint(x: 48, y: 48.96)); p.addQuadCurve(to: CGPoint(x: 86.4, y: 57.6), control: CGPoint(x: 82.56, y: 50.88)); p.addQuadCurve(to: CGPoint(x: 9.6, y: 57.6), control: CGPoint(x: 48, y: 52.8)); p.addQuadCurve(to: CGPoint(x: 9.6, y: 44.16), control: CGPoint(x: 13.44, y: 50.88)); p.closeSubpath(); p.addEllipse(in: CGRect(x: 11.52, y: 67.2, width: 19.2, height: 19.2)) }, en: &c)
        case "calendario":
            concavo(Path { p in p.move(to: CGPoint(x: 9.6, y: 17.28)); p.addQuadCurve(to: CGPoint(x: 24.96, y: 17.28), control: CGPoint(x: 20.16, y: 18.34)); p.addQuadCurve(to: CGPoint(x: 28.8, y: 3.84), control: CGPoint(x: 28.9, y: 12.19)); p.addQuadCurve(to: CGPoint(x: 34.56, y: 17.28), control: CGPoint(x: 33.22, y: 12.19)); p.addQuadCurve(to: CGPoint(x: 59.52, y: 17.28), control: CGPoint(x: 47.04, y: 18.34)); p.addQuadCurve(to: CGPoint(x: 65.28, y: 3.84), control: CGPoint(x: 60.96, y: 12.19)); p.addQuadCurve(to: CGPoint(x: 69.12, y: 17.28), control: CGPoint(x: 65.28, y: 12.19)); p.addQuadCurve(to: CGPoint(x: 86.4, y: 15.36), control: CGPoint(x: 74.88, y: 17.47)); p.addQuadCurve(to: CGPoint(x: 84.48, y: 86.4), control: CGPoint(x: 81.79, y: 48.67)); p.addQuadCurve(to: CGPoint(x: 11.52, y: 84.48), control: CGPoint(x: 47.9, y: 79.97)); p.addQuadCurve(to: CGPoint(x: 9.6, y: 17.28), control: CGPoint(x: 14.11, y: 48.67)); p.closeSubpath(); p.addEllipse(in: CGRect(x: 51.84, y: 51.84, width: 19.2, height: 19.2)) }, en: &c)
        case "planificador":
            concavo(Path { p in p.move(to: CGPoint(x: 5.76, y: 17.28)); p.addQuadCurve(to: CGPoint(x: 48, y: 9.6), control: CGPoint(x: 21.6, y: 12.48)); p.addQuadCurve(to: CGPoint(x: 90.24, y: 17.28), control: CGPoint(x: 74.4, y: 12.48)); p.addQuadCurve(to: CGPoint(x: 48, y: 24.96), control: CGPoint(x: 74.4, y: 22.08)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 17.28), control: CGPoint(x: 21.6, y: 22.08)); p.closeSubpath(); p.move(to: CGPoint(x: 5.76, y: 48)); p.addQuadCurve(to: CGPoint(x: 34.56, y: 40.32), control: CGPoint(x: 16.42, y: 43.2)); p.addQuadCurve(to: CGPoint(x: 65.28, y: 48), control: CGPoint(x: 53.66, y: 43.2)); p.addQuadCurve(to: CGPoint(x: 34.56, y: 55.68), control: CGPoint(x: 53.66, y: 52.8)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 48), control: CGPoint(x: 16.42, y: 52.8)); p.closeSubpath(); p.move(to: CGPoint(x: 5.76, y: 78.72)); p.addQuadCurve(to: CGPoint(x: 40.32, y: 71.04), control: CGPoint(x: 18.62, y: 73.92)); p.addQuadCurve(to: CGPoint(x: 76.8, y: 78.72), control: CGPoint(x: 62.98, y: 73.92)); p.addQuadCurve(to: CGPoint(x: 40.32, y: 86.4), control: CGPoint(x: 62.98, y: 83.52)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 78.72), control: CGPoint(x: 18.62, y: 83.52)); p.closeSubpath() }, en: &c)
        case "finanzas":
            concavo(Path { p in p.move(to: CGPoint(x: 5.76, y: 88.32)); p.addQuadCurve(to: CGPoint(x: 17.28, y: 88.32), control: CGPoint(x: 14.4, y: 86.98)); p.addQuadCurve(to: CGPoint(x: 24.96, y: 55.68), control: CGPoint(x: 23.23, y: 71.9)); p.addQuadCurve(to: CGPoint(x: 32.64, y: 88.32), control: CGPoint(x: 30.34, y: 71.9)); p.addQuadCurve(to: CGPoint(x: 40.32, y: 88.32), control: CGPoint(x: 37.34, y: 86.98)); p.addQuadCurve(to: CGPoint(x: 51.84, y: 30.72), control: CGPoint(x: 46.18, y: 60.48)); p.addQuadCurve(to: CGPoint(x: 61.44, y: 88.32), control: CGPoint(x: 55.87, y: 60.48)); p.addQuadCurve(to: CGPoint(x: 69.12, y: 88.32), control: CGPoint(x: 63.84, y: 86.98)); p.addQuadCurve(to: CGPoint(x: 80.64, y: 5.76), control: CGPoint(x: 72.67, y: 48.96)); p.addQuadCurve(to: CGPoint(x: 90.24, y: 88.32), control: CGPoint(x: 82.37, y: 48.96)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 88.32), control: CGPoint(x: 48, y: 86.98)); p.closeSubpath() }, en: &c)
        case "estudios":
            concavo(Path { p in p.move(to: CGPoint(x: 5.76, y: 19.2)); p.addQuadCurve(to: CGPoint(x: 43.2, y: 28.8), control: CGPoint(x: 24.48, y: 27.26)); p.addQuadCurve(to: CGPoint(x: 43.2, y: 88.32), control: CGPoint(x: 41.09, y: 57.98)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 76.8), control: CGPoint(x: 24.48, y: 79.3)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 19.2), control: CGPoint(x: 7.87, y: 48.58)); p.closeSubpath(); p.move(to: CGPoint(x: 52.8, y: 28.8)); p.addQuadCurve(to: CGPoint(x: 90.24, y: 17.28), control: CGPoint(x: 71.52, y: 26.4)); p.addQuadCurve(to: CGPoint(x: 90.24, y: 76.8), control: CGPoint(x: 88.13, y: 47.71)); p.addQuadCurve(to: CGPoint(x: 52.8, y: 88.32), control: CGPoint(x: 71.52, y: 79.2)); p.addQuadCurve(to: CGPoint(x: 52.8, y: 28.8), control: CGPoint(x: 54.91, y: 57.89)); p.closeSubpath() }, en: &c)
        case "habitos":
            concavo(Path { p in p.move(to: CGPoint(x: 55.68, y: 4.51)); p.addQuadCurve(to: CGPoint(x: 62.4, y: 42.72), control: CGPoint(x: 57.98, y: 25.92)); p.addQuadCurve(to: CGPoint(x: 81.79, y: 76.42), control: CGPoint(x: 69.79, y: 58.46)); p.addQuadCurve(to: CGPoint(x: 45.31, y: 63.17), control: CGPoint(x: 62.02, y: 67.68)); p.addQuadCurve(to: CGPoint(x: 6.53, y: 63.07), control: CGPoint(x: 28.03, y: 61.63)); p.addQuadCurve(to: CGPoint(x: 36.19, y: 38.11), control: CGPoint(x: 23.9, y: 50.3)); p.addQuadCurve(to: CGPoint(x: 55.68, y: 4.51), control: CGPoint(x: 46.18, y: 23.9)); p.closeSubpath(); p.addEllipse(in: CGRect(x: 39.36, y: 41.28, width: 17.28, height: 17.28)) }, en: &c)
        case "esfuerzo-diario":
            c.stroke(Path { p in p.move(to: CGPoint(x: 60, y: 14)); p.addLine(to: CGPoint(x: 34, y: 46)); p.addLine(to: CGPoint(x: 62, y: 50)); p.addLine(to: CGPoint(x: 36, y: 82)) }, with: tinta, style: trazo(18))
        case "notas":
            concavo(Path { p in p.move(to: CGPoint(x: 9.6, y: 88.32)); p.addQuadCurve(to: CGPoint(x: 24.96, y: 48), control: CGPoint(x: 14.11, y: 70.08)); p.addQuadCurve(to: CGPoint(x: 88.32, y: 5.76), control: CGPoint(x: 58.18, y: 23.81)); p.addQuadCurve(to: CGPoint(x: 51.84, y: 67.2), control: CGPoint(x: 73.25, y: 34.56)); p.addQuadCurve(to: CGPoint(x: 9.6, y: 88.32), control: CGPoint(x: 29.18, y: 80.83)); p.closeSubpath(); p.move(to: CGPoint(x: 7.68, y: 90.24)); p.addQuadCurve(to: CGPoint(x: 28.8, y: 82.56), control: CGPoint(x: 18.14, y: 85.92)); p.addQuadCurve(to: CGPoint(x: 13.44, y: 69.12), control: CGPoint(x: 20.74, y: 76.22)); p.addQuadCurve(to: CGPoint(x: 7.68, y: 90.24), control: CGPoint(x: 11.04, y: 79.78)); p.closeSubpath() }, en: &c)
        case "viajes":
            concavo(Path { p in p.move(to: CGPoint(x: 7.68, y: 21.12)); p.addQuadCurve(to: CGPoint(x: 26.88, y: 12.48), control: CGPoint(x: 17.28, y: 19.78)); p.addQuadCurve(to: CGPoint(x: 26.88, y: 74.88), control: CGPoint(x: 25.92, y: 44.16)); p.addQuadCurve(to: CGPoint(x: 7.68, y: 84.48), control: CGPoint(x: 17.28, y: 76.7)); p.addQuadCurve(to: CGPoint(x: 7.68, y: 21.12), control: CGPoint(x: 8.64, y: 52.32)); p.closeSubpath(); p.move(to: CGPoint(x: 37.44, y: 12.48)); p.addQuadCurve(to: CGPoint(x: 58.56, y: 21.12), control: CGPoint(x: 48, y: 19.78)); p.addQuadCurve(to: CGPoint(x: 58.56, y: 84.48), control: CGPoint(x: 57.5, y: 52.32)); p.addQuadCurve(to: CGPoint(x: 37.44, y: 74.88), control: CGPoint(x: 48, y: 76.7)); p.addQuadCurve(to: CGPoint(x: 37.44, y: 12.48), control: CGPoint(x: 38.5, y: 44.16)); p.closeSubpath(); p.move(to: CGPoint(x: 69.12, y: 21.12)); p.addQuadCurve(to: CGPoint(x: 88.32, y: 12.48), control: CGPoint(x: 78.72, y: 19.78)); p.addQuadCurve(to: CGPoint(x: 88.32, y: 74.88), control: CGPoint(x: 87.36, y: 44.16)); p.addQuadCurve(to: CGPoint(x: 69.12, y: 84.48), control: CGPoint(x: 78.72, y: 76.7)); p.addQuadCurve(to: CGPoint(x: 69.12, y: 21.12), control: CGPoint(x: 70.08, y: 52.32)); p.closeSubpath(); p.addEllipse(in: CGRect(x: 39.36, y: 38.4, width: 17.28, height: 17.28)) }, en: &c)
        case "coleccionables":
            c.fill(Path { p in p.move(to: CGPoint(x: 33, y: 26)); p.addLine(to: CGPoint(x: 63, y: 26)); p.addLine(to: CGPoint(x: 78, y: 41)); p.addLine(to: CGPoint(x: 48, y: 74)); p.addLine(to: CGPoint(x: 18, y: 41)); p.closeSubpath() }, with: tinta)
            c.stroke(Path { p in p.move(to: CGPoint(x: 33, y: 26)); p.addLine(to: CGPoint(x: 63, y: 26)); p.addLine(to: CGPoint(x: 78, y: 41)); p.addLine(to: CGPoint(x: 48, y: 74)); p.addLine(to: CGPoint(x: 18, y: 41)); p.closeSubpath() }, with: tinta, style: trazo(18))
        case "ocio":
            // 3.8.5: el reloj de arena con la silueta estirada de la estrella de Eventos (las puntas tiradas en diagonal).
            let reloj = Path { p in p.move(to: CGPoint(x: 19.2, y: 12.48)); p.addCurve(to: CGPoint(x: 88.32, y: 4.8), control1: CGPoint(x: 38.4, y: 13.44), control2: CGPoint(x: 67.2, y: 9.6)); p.addCurve(to: CGPoint(x: 72, y: 24), control1: CGPoint(x: 90.24, y: 6.72), control2: CGPoint(x: 78.72, y: 17.28)); p.addCurve(to: CGPoint(x: 52.8, y: 48), control1: CGPoint(x: 63.36, y: 32.64), control2: CGPoint(x: 52.8, y: 41.28)); p.addCurve(to: CGPoint(x: 71.04, y: 72), control1: CGPoint(x: 52.8, y: 54.72), control2: CGPoint(x: 63.36, y: 63.36)); p.addCurve(to: CGPoint(x: 76.8, y: 85.44), control1: CGPoint(x: 76.8, y: 78.72), control2: CGPoint(x: 78.72, y: 83.52)); p.addCurve(to: CGPoint(x: 7.68, y: 92.16), control1: CGPoint(x: 57.6, y: 86.4), control2: CGPoint(x: 28.8, y: 88.32)); p.addCurve(to: CGPoint(x: 24.96, y: 72.96), control1: CGPoint(x: 5.76, y: 90.24), control2: CGPoint(x: 19.2, y: 80.64)); p.addCurve(to: CGPoint(x: 43.2, y: 48), control1: CGPoint(x: 32.64, y: 63.36), control2: CGPoint(x: 43.2, y: 54.72)); p.addCurve(to: CGPoint(x: 24.96, y: 24), control1: CGPoint(x: 43.2, y: 41.28), control2: CGPoint(x: 32.64, y: 32.64)); p.addCurve(to: CGPoint(x: 19.2, y: 12.48), control1: CGPoint(x: 19.2, y: 18.24), control2: CGPoint(x: 15.36, y: 13.44)); p.closeSubpath() }
            c.fill(reloj, with: tinta)
            c.stroke(reloj, with: tinta, style: trazo(4.8))
        case "objetivos":
            c.drawLayer { l in
                l.stroke(Path(ellipseIn: CGRect(x: 16, y: 24, width: 56, height: 56)), with: tinta, style: trazo(14))
                l.blendMode = .destinationOut
                l.stroke(Path { p in p.move(to: CGPoint(x: 44, y: 52)); p.addLine(to: CGPoint(x: 88, y: 8)) }, with: tinta, style: trazo(24))
            }
            c.fill(Path(ellipseIn: CGRect(x: 34, y: 42, width: 20, height: 20)), with: tinta)
            c.stroke(Path { p in p.move(to: CGPoint(x: 44, y: 52)); p.addLine(to: CGPoint(x: 80, y: 16)) }, with: tinta, style: trazo(11))
        case "proyectos":
            c.drawLayer { l in
                l.stroke(Path { p in p.move(to: CGPoint(x: 48, y: 26)); p.addLine(to: CGPoint(x: 48, y: 58)) }.applying(rot(45, 48, 50)), with: tinta, style: trazo(30))
                l.stroke(Path { p in p.move(to: CGPoint(x: 23, y: 58)); p.addLine(to: CGPoint(x: 23, y: 70)) }.applying(rot(45, 48, 50)), with: tinta, style: trazo(12))
                l.stroke(Path { p in p.move(to: CGPoint(x: 73, y: 58)); p.addLine(to: CGPoint(x: 73, y: 70)) }.applying(rot(45, 48, 50)), with: tinta, style: trazo(12))
                l.fill(Path(ellipseIn: CGRect(x: 42, y: 80, width: 12, height: 12)).applying(rot(45, 48, 50)), with: tinta)
                l.blendMode = .destinationOut
                l.fill(Path(ellipseIn: CGRect(x: 41, y: 31, width: 14, height: 14)).applying(rot(45, 48, 50)), with: tinta)
            }
        case "agenda-laboral":
            concavo(Path { p in p.move(to: CGPoint(x: 5.76, y: 30.72)); p.addQuadCurve(to: CGPoint(x: 32.64, y: 30.72), control: CGPoint(x: 21.5, y: 31.49)); p.addQuadCurve(to: CGPoint(x: 36.48, y: 11.52), control: CGPoint(x: 35.62, y: 22.66)); p.addQuadCurve(to: CGPoint(x: 59.52, y: 11.52), control: CGPoint(x: 48, y: 13.82)); p.addQuadCurve(to: CGPoint(x: 63.36, y: 30.72), control: CGPoint(x: 60.38, y: 22.66)); p.addQuadCurve(to: CGPoint(x: 90.24, y: 30.72), control: CGPoint(x: 74.5, y: 31.49)); p.addQuadCurve(to: CGPoint(x: 88.32, y: 86.4), control: CGPoint(x: 86.02, y: 57.02)); p.addQuadCurve(to: CGPoint(x: 7.68, y: 86.4), control: CGPoint(x: 48, y: 82.66)); p.addQuadCurve(to: CGPoint(x: 5.76, y: 30.72), control: CGPoint(x: 9.98, y: 57.02)); p.closeSubpath(); p.move(to: CGPoint(x: 40.32, y: 19.2)); p.addQuadCurve(to: CGPoint(x: 55.68, y: 19.2), control: CGPoint(x: 48, y: 19.2)); p.addQuadCurve(to: CGPoint(x: 55.68, y: 30.72), control: CGPoint(x: 55.68, y: 24.96)); p.addQuadCurve(to: CGPoint(x: 40.32, y: 30.72), control: CGPoint(x: 48, y: 30.72)); p.addQuadCurve(to: CGPoint(x: 40.32, y: 19.2), control: CGPoint(x: 40.32, y: 24.96)); p.closeSubpath() }, en: &c)
        case "agente-de-carrera":
            c.stroke(Path { p in p.move(to: CGPoint(x: 16, y: 80)); p.addLine(to: CGPoint(x: 34, y: 80)); p.addLine(to: CGPoint(x: 34, y: 61)); p.addLine(to: CGPoint(x: 53, y: 61)); p.addLine(to: CGPoint(x: 53, y: 42)); p.addLine(to: CGPoint(x: 72, y: 42)) }, with: tinta, style: trazo(16))
            c.fill(Path(ellipseIn: CGRect(x: 66, y: 8, width: 20, height: 20)), with: tinta)
        case "profesorado":
            c.drawLayer { l in
                l.stroke(Path { p in p.move(to: CGPoint(x: 53, y: 27)); p.addLine(to: CGPoint(x: 75, y: 27)) }, with: tinta, style: trazo(30))
                l.fill(Path(ellipseIn: CGRect(x: 36, y: 43, width: 10, height: 10)), with: tinta)
                l.fill(Path(ellipseIn: CGRect(x: 14, y: 45, width: 22, height: 22)), with: tinta)
                l.fill(Path { p in p.move(to: CGPoint(x: 10, y: 92)); p.addCurve(to: CGPoint(x: 26, y: 76), control1: CGPoint(x: 10, y: 83.16), control2: CGPoint(x: 17.16, y: 76)); p.addCurve(to: CGPoint(x: 42, y: 92), control1: CGPoint(x: 34.84, y: 76), control2: CGPoint(x: 42, y: 83.16)); p.closeSubpath() }, with: tinta)
                l.stroke(Path { p in p.move(to: CGPoint(x: 10, y: 92)); p.addCurve(to: CGPoint(x: 26, y: 76), control1: CGPoint(x: 10, y: 83.16), control2: CGPoint(x: 17.16, y: 76)); p.addCurve(to: CGPoint(x: 42, y: 92), control1: CGPoint(x: 34.84, y: 76), control2: CGPoint(x: 42, y: 83.16)); p.closeSubpath() }, with: tinta, style: trazo(6))
                l.blendMode = .destinationOut
                l.fill(Path(ellipseIn: CGRect(x: 49.2, y: 23.2, width: 7.6, height: 7.6)), with: tinta)
                l.fill(Path(ellipseIn: CGRect(x: 60.2, y: 23.2, width: 7.6, height: 7.6)), with: tinta)
                l.fill(Path(ellipseIn: CGRect(x: 71.2, y: 23.2, width: 7.6, height: 7.6)), with: tinta)
            }
        default: break
        }
    }
}
