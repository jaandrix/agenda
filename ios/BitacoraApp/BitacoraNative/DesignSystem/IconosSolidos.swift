import SwiftUI

// 3.8: los iconos de los apartados que dibujó Alejandro (hoja «Bitácora, iconos», lienzo 96 × 96). Macizos, de trazo
// redondo; los huecos se recortan con .destinationOut. Pintan con el color de primer plano, así que valen en claro y en
// oscuro. Generados desde su definición (generar_iconos.py): si cambia un icono, se vuelve a generar, no se retoca a mano.
struct IconoSolido: View {
    let nombre: String

    // id del catálogo de `Icono` → icono nuevo. Esfuerzo diario y agente de carrera no tienen apartado propio en iOS.
    static let delCatalogo: [String: String] = [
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

    // swiftlint:disable:next function_body_length cyclomatic_complexity
    private static func dibujar(_ nombre: String, en c: inout GraphicsContext) {
        switch nombre {
        case "calendario":
            c.fill(Path(ellipseIn: CGRect(x: 12, y: 14, width: 20, height: 20)), with: tinta)
            c.fill(Path(ellipseIn: CGRect(x: 38, y: 14, width: 20, height: 20)), with: tinta)
            c.fill(Path(ellipseIn: CGRect(x: 64, y: 14, width: 20, height: 20)), with: tinta)
            c.stroke(Path { p in p.move(to: CGPoint(x: 22, y: 50)); p.addLine(to: CGPoint(x: 48, y: 50)) }, with: tinta, style: trazo(20))
            c.fill(Path(ellipseIn: CGRect(x: 64, y: 40, width: 20, height: 20)), with: tinta)
            c.fill(Path(ellipseIn: CGRect(x: 12, y: 66, width: 20, height: 20)), with: tinta)
            c.fill(Path(ellipseIn: CGRect(x: 38, y: 66, width: 20, height: 20)), with: tinta)
        case "planificador":
            c.fill(Path(ellipseIn: CGRect(x: 57, y: 10, width: 28, height: 28)), with: tinta)
            c.stroke(Path { p in p.move(to: CGPoint(x: 19, y: 24)); p.addLine(to: CGPoint(x: 41, y: 24)) }, with: tinta, style: trazo(18))
            c.stroke(Path { p in p.move(to: CGPoint(x: 19, y: 49)); p.addLine(to: CGPoint(x: 77, y: 49)) }, with: tinta, style: trazo(18))
            c.stroke(Path { p in p.move(to: CGPoint(x: 19, y: 74)); p.addLine(to: CGPoint(x: 55, y: 74)) }, with: tinta, style: trazo(18))
        case "finanzas":
            c.stroke(Path { p in p.move(to: CGPoint(x: 22, y: 64)); p.addLine(to: CGPoint(x: 22, y: 79)) }, with: tinta, style: trazo(18))
            c.stroke(Path { p in p.move(to: CGPoint(x: 48, y: 45)); p.addLine(to: CGPoint(x: 48, y: 79)) }, with: tinta, style: trazo(18))
            c.stroke(Path { p in p.move(to: CGPoint(x: 74, y: 24)); p.addLine(to: CGPoint(x: 74, y: 79)) }, with: tinta, style: trazo(18))
        case "estudios":
            c.stroke(Path { p in p.move(to: CGPoint(x: 12, y: 52)); p.addLine(to: CGPoint(x: 36, y: 72)) }, with: tinta, style: trazo(19))
            c.stroke(Path { p in p.move(to: CGPoint(x: 60, y: 72)); p.addLine(to: CGPoint(x: 84, y: 52)) }, with: tinta, style: trazo(19))
            c.fill(Path(ellipseIn: CGRect(x: 33, y: 17, width: 30, height: 30)), with: tinta)
        case "habitos":
            c.drawLayer { l in
                l.stroke(Path(roundedRect: CGRect(x: 8, y: 34, width: 50, height: 28), cornerRadius: 14).applying(rot(-30, 48, 48)), with: tinta, style: trazo(11))
                l.blendMode = .destinationOut
                l.fill(Path(ellipseIn: CGRect(x: 38, y: 51.4, width: 20, height: 20)).applying(rot(-30, 48, 48)), with: tinta)
            }
            c.drawLayer { l in
                l.stroke(Path(roundedRect: CGRect(x: 38, y: 34, width: 50, height: 28), cornerRadius: 14).applying(rot(-30, 48, 48)), with: tinta, style: trazo(11))
                l.blendMode = .destinationOut
                l.fill(Path(ellipseIn: CGRect(x: 38, y: 24.6, width: 20, height: 20)).applying(rot(-30, 48, 48)), with: tinta)
            }
        case "esfuerzo-diario":
            c.stroke(Path { p in p.move(to: CGPoint(x: 60, y: 14)); p.addLine(to: CGPoint(x: 34, y: 46)); p.addLine(to: CGPoint(x: 62, y: 50)); p.addLine(to: CGPoint(x: 36, y: 82)) }, with: tinta, style: trazo(18))
        case "notas":
            c.stroke(Path { p in p.move(to: CGPoint(x: 14, y: 64)); p.addCurve(to: CGPoint(x: 40, y: 54), control1: CGPoint(x: 22, y: 34), control2: CGPoint(x: 40, y: 32)); p.addCurve(to: CGPoint(x: 62, y: 52), control1: CGPoint(x: 40, y: 76), control2: CGPoint(x: 56, y: 76)); p.addCurve(to: CGPoint(x: 84, y: 46), control1: CGPoint(x: 68, y: 28), control2: CGPoint(x: 76, y: 30)) }, with: tinta, style: trazo(15))
            c.fill(Path(ellipseIn: CGRect(x: 65, y: 13, width: 14, height: 14)), with: tinta)
        case "viajes":
            c.drawLayer { l in
                l.fill(Path { p in p.move(to: CGPoint(x: 13, y: 22)); p.addLine(to: CGPoint(x: 28, y: 14)); p.addLine(to: CGPoint(x: 28, y: 74)); p.addLine(to: CGPoint(x: 13, y: 82)); p.closeSubpath() }, with: tinta)
                l.stroke(Path { p in p.move(to: CGPoint(x: 13, y: 22)); p.addLine(to: CGPoint(x: 28, y: 14)); p.addLine(to: CGPoint(x: 28, y: 74)); p.addLine(to: CGPoint(x: 13, y: 82)); p.closeSubpath() }, with: tinta, style: trazo(6))
                l.fill(Path { p in p.move(to: CGPoint(x: 40, y: 14)); p.addLine(to: CGPoint(x: 56, y: 22)); p.addLine(to: CGPoint(x: 56, y: 82)); p.addLine(to: CGPoint(x: 40, y: 74)); p.closeSubpath() }, with: tinta)
                l.stroke(Path { p in p.move(to: CGPoint(x: 40, y: 14)); p.addLine(to: CGPoint(x: 56, y: 22)); p.addLine(to: CGPoint(x: 56, y: 82)); p.addLine(to: CGPoint(x: 40, y: 74)); p.closeSubpath() }, with: tinta, style: trazo(6))
                l.fill(Path { p in p.move(to: CGPoint(x: 68, y: 22)); p.addLine(to: CGPoint(x: 83, y: 14)); p.addLine(to: CGPoint(x: 83, y: 74)); p.addLine(to: CGPoint(x: 68, y: 82)); p.closeSubpath() }, with: tinta)
                l.stroke(Path { p in p.move(to: CGPoint(x: 68, y: 22)); p.addLine(to: CGPoint(x: 83, y: 14)); p.addLine(to: CGPoint(x: 83, y: 74)); p.addLine(to: CGPoint(x: 68, y: 82)); p.closeSubpath() }, with: tinta, style: trazo(6))
                l.blendMode = .destinationOut
                l.fill(Path(ellipseIn: CGRect(x: 42, y: 40, width: 12, height: 12)), with: tinta)
            }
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
            c.drawLayer { l in
                l.fill(Path(roundedRect: CGRect(x: 10, y: 38, width: 76, height: 48), cornerRadius: 20), with: tinta)
                l.stroke(Path { p in p.move(to: CGPoint(x: 34, y: 29)); p.addLine(to: CGPoint(x: 34, y: 18)); p.addLine(to: CGPoint(x: 62, y: 18)); p.addLine(to: CGPoint(x: 62, y: 29)) }, with: tinta, style: trazo(11))
                l.blendMode = .destinationOut
                l.stroke(Path { p in p.move(to: CGPoint(x: 0, y: 58)); p.addLine(to: CGPoint(x: 96, y: 58)) }, with: tinta, style: trazo(6))
            }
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
