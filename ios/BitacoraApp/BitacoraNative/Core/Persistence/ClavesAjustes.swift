import Foundation

// 3.16: las claves de @AppStorage van sin puntos. Con ellos SwiftUI no puede vigilar solo esa clave (un punto es «una
// propiedad dentro de otra») y vuelve a calcular la pantalla con cualquier cosa que la app guarde en el iPhone.
enum ClavesAjustes {
    static let nuevas = [
        "bitacora.apariencia": "bitacora-apariencia",
        "bitacora.iconoApp": "bitacora-iconoApp",
        "bitacora.pistaMasUsadosVista": "bitacora-pistaMasUsadosVista",
        "bitacora.toquesMenu": "bitacora-toquesMenu",
        "bitacora.calendario.modo": "bitacora-calendario-modo",
        "bitacora.calendario.plegado": "bitacora-calendario-plegado",
        "bitacora.conexiones.relacionados": "bitacora-conexiones-relacionados",
        "bitacora.objetivos.filtro": "bitacora-objetivos-filtro",
        "ocio.escanerVisto": "ocio-escanerVisto",
        "ocio.escanerJuegosVisto": "ocio-escanerJuegosVisto"
    ]

    /// Lo que ya estaba elegido con la clave de antes pasa a la nueva, una vez.
    static func pasarAGuiones(_ u: UserDefaults = .standard) {
        for (vieja, nueva) in nuevas {
            guard let v = u.object(forKey: vieja) else { continue }
            if u.object(forKey: nueva) == nil { u.set(v, forKey: nueva) }
            u.removeObject(forKey: vieja)
        }
    }
}
