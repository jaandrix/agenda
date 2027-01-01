import os
import SwiftUI

// 3.17: los iconos de la web (js/iconos.js, lienzo 100 × 100), macizos y redondeados. Heredan el color de primer plano.
// Sus trazos se generan en IconosTrazos.swift.
struct IconoSolido: View {
    let nombre: String

    // id del catálogo de `Icono` → icono de la web. Los que no están aquí siguen con el dibujo de trazo.
    static let delCatalogo: [String: String] = [
        "inicio": "inicio", "menu": "menu", "apuntar": "mas", "panorama": "panorama", "calendario": "calendario", "plan": "plan",
        "finanzas": "finanzas", "estudios": "estudios", "rutinas": "rutinas", "notas": "notas", "eventos": "eventos",
        "viajes": "viajes", "coleccionables": "coleccionables", "ocio": "ocio", "objetivos": "objetivos", "proyectos": "proyectos",
        "empleo": "empleo", "profesorado": "profesorado", "documentos": "documentos", "despensa": "despensa", "enlaces": "enlaces",
        "social": "social", "envios": "envios", "transporte": "transporte", "etiquetas": "etiquetas", "conexiones": "conexiones",
        "propuestas": "bandeja", "sugerencias": "sugerencias", "ajustes": "ajustes", "avisos": "avisos", "listas": "listas",
        "perfil": "persona", "estado": "sincronizar", "tema": "apariencia", "candado": "vault", "ayuda": "info", "invitar": "invitar",
    ]

    var body: some View {
        FormaIcono(nombre: nombre).fill(style: FillStyle(eoFill: true)).accessibilityHidden(true)
    }
}

struct FormaIcono: Shape {
    let nombre: String
    private static let leidos = OSAllocatedUnfairLock<[String: Path]>(initialState: [:])

    func path(in r: CGRect) -> Path {
        let s = min(r.width, r.height) / 100
        return Self.trazo(nombre).applying(CGAffineTransform(a: s, b: 0, c: 0, d: s, tx: r.midX - 50 * s, ty: r.midY - 50 * s))
    }

    static func trazo(_ nombre: String) -> Path {
        leidos.withLock { l in
            if let p = l[nombre] { return p }
            let p = leer(IconosTrazos.todos[nombre] ?? "")
            l[nombre] = p
            return p
        }
    }

    // Solo lo que escribe scripts/iconos.mjs: M, C y Z en absoluto.
    private static func leer(_ d: String) -> Path {
        var p = Path(), n: [CGFloat] = []
        var valor: CGFloat = 0, decimal: CGFloat = 0, signo: CGFloat = 1, dentro = false, orden: UInt8 = 0
        func cerrarNumero() {
            guard dentro else { return }
            n.append(signo * valor)
            valor = 0; decimal = 0; signo = 1; dentro = false
            if orden == UInt8(ascii: "M"), n.count == 2 {
                p.move(to: CGPoint(x: n[0], y: n[1])); n = []
            } else if orden == UInt8(ascii: "C"), n.count == 6 {
                p.addCurve(to: CGPoint(x: n[4], y: n[5]), control1: CGPoint(x: n[0], y: n[1]), control2: CGPoint(x: n[2], y: n[3])); n = []
            }
        }
        for b in d.utf8 {
            switch b {
            case UInt8(ascii: "0")...UInt8(ascii: "9"):
                dentro = true
                let c = CGFloat(b - UInt8(ascii: "0"))
                if decimal > 0 { valor += c * decimal; decimal /= 10 } else { valor = valor * 10 + c }
            case UInt8(ascii: "."): decimal = 0.1
            case UInt8(ascii: "-"): cerrarNumero(); signo = -1
            case UInt8(ascii: "Z"): cerrarNumero(); p.closeSubpath()
            case UInt8(ascii: "M"), UInt8(ascii: "C"): cerrarNumero(); orden = b
            default: cerrarNumero()
            }
        }
        cerrarNumero()
        return p
    }
}
