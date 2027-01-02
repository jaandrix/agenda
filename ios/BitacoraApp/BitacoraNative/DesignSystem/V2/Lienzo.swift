import SwiftUI
import UIKit

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Bitácora 2.0 (rediseño del 23-11-2026). Un solo tema, «bitácora.». Fuente única de verdad de colores, medidas, letra y
// sombras para TODAS las pantallas nuevas.
// Reglas (ver ios/BitacoraApp/DISENO-V2.md): ninguna vista usa hex, radios, tamaños de letra o sombras sueltos; si falta
// algo, se añade aquí primero. `Paleta` (Tema.swift) sigue existiendo y, con el tema «bitácora.», da estos mismos colores,
// así que lo que aún no se ha rediseñado ya se ve con la paleta nueva.
// 3.6 (09-12-2026): grafito, blanco y un solo azul; con modo oscuro. 3.8 (12-12-2026, paleta «de cobalto a stoic»): fuera el
// cobalto eléctrico; el azul es el de STOIC (#7A94C7), con una versión más honda para texto, y casi todo es gris, blanco y negro. Cada color tiene su par claro/oscuro y se resuelve al pintar según el iPhone (o lo
// elegido en Ajustes → apariencia). Los nombres «naranja…» se conservan para no tocar cien vistas: hoy son el acento.
// En oscuro, las piezas «oscuras» (botón de apuntar, placa del día, modal) se invierten: claras con tinta oscura.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

enum Lienzo {
    /// Color con par claro/oscuro. Sin `oscuro`, el mismo en los dos modos.
    fileprivate static func c(_ v: UInt32, _ a: CGFloat = 1, oscuro o: UInt32? = nil, alfaOscuro ao: CGFloat? = nil) -> Color {
        Color(claro: v, oscuro: o ?? v, alfaClaro: a, alfaOscuro: ao ?? a)
    }
    /// Un color del modo claro (`Hex`) con su pareja del oscuro (`HexOscuro`).
    fileprivate static func par(_ v: UInt32, _ o: UInt32, _ a: CGFloat = 1, _ ao: CGFloat? = nil) -> Color {
        c(v, a, oscuro: o, alfaOscuro: ao)
    }

    // Valores crudos del modo claro: los comparten Lienzo y TemaTokens.bitacora (Tema.swift). Nadie más debe leerlos.
    enum Hex {
        static let fondo: UInt32 = 0xF0F2F5         // 3.8.3: gris frío con un punto del azul de la paleta
        static let tarjeta: UInt32 = 0xFFFFFF
        static let oscuro: UInt32 = 0x111213
        static let oscuroElevado: UInt32 = 0x2E2E31
        static let sutil: UInt32 = 0xEBEEF3
        static let negroArriba: UInt32 = 0x2A2E37, negroAbajo: UInt32 = 0x12141A  // degradado de la tarjeta destacada
        static let naranja: UInt32 = 0x7A94C7          // azul STOIC (relleno, puntos, indicadores)
        static let naranjaClaro: UInt32 = 0xA9BCE0
        static let naranjaProfundo: UInt32 = 0x4A6496  // azul texto: cifras y enlaces sobre blanco (5,9:1)
        static let naranjaSuave: UInt32 = 0xE9EEF7     // azul suave: chips elegidos, lo reconocido en apuntar
        static let sobreNaranja: UInt32 = 0x111213     // texto sobre el azul (6,2:1; en blanco no llegaba a 4,5)
        static let tinta: UInt32 = 0x111213
        static let tintaSecundaria: UInt32 = 0x5F6267
        static let tintaTerciaria: UInt32 = 0x696C71
        static let sobreOscuro: UInt32 = 0xF2F2F0
        static let verde: UInt32 = 0x4E8A68
        static let rojo: UInt32 = 0xB5483D
        static let azul: UInt32 = 0x7A94C7
        static let ambar: UInt32 = 0xBE8E3A
        static let violeta: UInt32 = 0xB8467C
        static let estudio: UInt32 = 0x0E8574
        // «pastel.»: relleno de la tarjeta de cada tipo y el tono oscuro de su texto (≥ 4,5:1 sobre su relleno).
        static let rellenoEvento: UInt32 = 0xE3E7EE, tintaEvento: UInt32 = 0x4A5568
        static let rellenoEstudio: UInt32 = 0xFBF0D6, tintaEstudio: UInt32 = 0x7A5508
        static let rellenoCumple: UInt32 = 0xF9E4E0, tintaCumple: UInt32 = 0x8F3728
        static let rellenoViaje: UInt32 = 0xF9E4E0, tintaViaje: UInt32 = 0x8F3728
        static let rellenoDinero: UInt32 = 0xE0F1E6, tintaDinero: UInt32 = 0x1F6B41
        static let pildoraActiva: UInt32 = 0xD6E1F4, tintaPildora: UInt32 = 0x35528C   // la pestaña activa, en azul (3.18: más marcado)
        static let hoySobreOscuro: UInt32 = 0xA9BCE0
        static let blanco: UInt32 = 0xFFFFFF, negro: UInt32 = 0x000000
    }

    // Pareja de cada valor en el modo oscuro.
    enum HexOscuro {
        static let fondo: UInt32 = 0x000000          // 3.7 (STOIC): negro puro y tarjetas grafito
        static let tarjeta: UInt32 = 0x1B1D22
        static let oscuro: UInt32 = 0xF2F2F0            // invertido: botón de apuntar, placa del día, modal
        static let oscuroElevado: UInt32 = 0xDEDEDB
        static let sutil: UInt32 = 0x282B32
        static let negroArriba: UInt32 = 0xF2F2F0, negroAbajo: UInt32 = 0xE2E2DF   // invertido, como `oscuro`
        static let naranja: UInt32 = 0x8CA3D1
        static let naranjaClaro: UInt32 = 0xA9BCE0
        static let naranjaProfundo: UInt32 = 0xA9BCE0
        static let naranjaSuave: UInt32 = 0x1E2533
        static let sobreNaranja: UInt32 = 0x0E0E0F
        static let tinta: UInt32 = 0xF2F2F0
        static let tintaSecundaria: UInt32 = 0xA9A9A4
        static let tintaTerciaria: UInt32 = 0x949490
        static let sobreOscuro: UInt32 = 0x0E0E0F
        static let verde: UInt32 = 0x7CBF98
        static let rojo: UInt32 = 0xE58C80
        static let azul: UInt32 = 0x8CA3D1
        static let ambar: UInt32 = 0xDDB466
        static let violeta: UInt32 = 0xE07AAA
        static let estudio: UInt32 = 0x3CC2AE
        static let rellenoEvento: UInt32 = 0x23262C, tintaEvento: UInt32 = 0xB9C0CC
        static let rellenoEstudio: UInt32 = 0x2A2414, tintaEstudio: UInt32 = 0xF0CB78
        static let rellenoCumple: UInt32 = 0x2E1C19, tintaCumple: UInt32 = 0xF0A79A
        static let rellenoViaje: UInt32 = 0x2E1C19, tintaViaje: UInt32 = 0xF0A79A
        static let rellenoDinero: UInt32 = 0x142619, tintaDinero: UInt32 = 0x8FDBAE
        static let pildoraActiva: UInt32 = 0x2A3650, tintaPildora: UInt32 = 0xA9BCE0
        static let hoySobreOscuro: UInt32 = 0x4A6496    // número de hoy sobre la placa clara
        static let blanco: UInt32 = 0x000000, negro: UInt32 = 0x000000
    }

    // Superficies
    static let fondo = par(Hex.fondo, HexOscuro.fondo)                         // lienzo general (bgCanvas)
    static let tarjeta = par(Hex.tarjeta, HexOscuro.tarjeta)                   // tarjetas, semana, píldora activa (surfaceCard)
    static let oscuro = par(Hex.oscuro, HexOscuro.oscuro)                      // modal flotante, botón apuntar, botones primarios
    static let oscuroElevado = par(Hex.oscuroElevado, HexOscuro.oscuroElevado) // campos y filas dentro de lo oscuro
    static let sutil = par(Hex.sutil, HexOscuro.sutil)                         // chips inactivos, buscador sobre blanco, día elegido
    static let sutilSuave = par(Hex.sutil, HexOscuro.sutil, 0.55, 0.7)         // pulsado sobre blanco, fondos de iconos claros
    static let velo = c(0x000000, 0.28, alfaOscuro: 0.55)            // detrás de un modal flotante

    // Acento (azul STOIC desde la 3.8, antes cobalto; los nombres vienen del naranja de la 2.0)
    static let naranja = par(Hex.naranja, HexOscuro.naranja)                   // relleno: banda del modal, indicadores, puntos
    static let naranjaProfundo = par(Hex.naranjaProfundo, HexOscuro.naranjaProfundo) // texto o icono de acento sobre la tarjeta
    static let naranjaSuave = par(Hex.naranjaSuave, HexOscuro.naranjaSuave)   // azul suave (seleccionado, chip de acento)
    static let naranjaBrillo = par(Hex.naranja, HexOscuro.naranja, 0.45, 0.45)  // filo de lo recién añadido (ya no es sombra)
    /// Negro de la tarjeta destacada y del modal de apuntar: degradado suave, sin sombra (3.8).
    static let degradadoOscuro = LinearGradient(colors: [par(Hex.negroArriba, HexOscuro.negroArriba), par(Hex.negroAbajo, HexOscuro.negroAbajo)],
                                                startPoint: .top, endPoint: .bottom)

    // 3.8 (STOIC): el modal de apuntar es grafito en los dos modos y no lleva acento; su botón, negro. Colores fijos: en
    // oscuro no se invierte (antes el modal pasaba a claro).
    static let modal = c(0x2B2E35)                                              // 3.8.3: grafito con un punto de azul
    static let modalElevado = c(0x393D46)                                       // filas, ejemplos y chips dentro del modal
    static let sobreModal = c(0xF2F2F0)
    static let sobreModalSuave = c(0xF2F2F0, 0.62)
    static let sobreModalTenue = c(0xF2F2F0, 0.36)
    static let filoModal = c(0xFFFFFF, 0.1)
    static let botonModalArriba = c(0x1C1C1E), botonModalAbajo = c(0x0B0B0C)    // el negro del botón «apuntar» del modal
    static let rojoModal = c(0xF07A6A)                                           // error dentro del modal (5,4:1 sobre el grafito)

    // El + de la barra, azul de STOIC con el + blanco. En oscuro, un punto más hondo: con #8CA3D1 el blanco no llegaba a 3:1.
    static let azulApuntar = c(0x7A94C7, oscuro: 0x6F89BD)
    static let azulApuntarArriba = c(0x869FCF, oscuro: 0x7A94C7)

    // El día elegido va en una placa carbón (en oscuro, clara); la pestaña activa de la barra, en gris sutil (3.8).
    static let placaElegido = oscuro
    static let hoySobreOscuro = par(Hex.hoySobreOscuro, HexOscuro.hoySobreOscuro) // número de hoy sobre la placa
    static let pildoraActiva = par(Hex.pildoraActiva, HexOscuro.pildoraActiva)
    static let tintaPildora = par(Hex.tintaPildora, HexOscuro.tintaPildora)    // texto e icono de la pestaña activa
    static let sobreRelleno = c(0xFFFFFF, 0.72, oscuro: 0x000000, alfaOscuro: 0.28) // bloque de hora en una tarjeta pastel

    // Tinta
    static let tinta = par(Hex.tinta, HexOscuro.tinta)                         // títulos y texto principal
    static let tintaSecundaria = par(Hex.tintaSecundaria, HexOscuro.tintaSecundaria) // texto que informa (4,5:1 sobre fondo y tarjeta)
    static let tintaTerciaria = par(Hex.tintaTerciaria, HexOscuro.tintaTerciaria)    // placeholders, metadatos, iconos inactivos; 4,5:1 sobre fondo, tarjeta y sutil
    static let sobreOscuro = par(Hex.sobreOscuro, HexOscuro.sobreOscuro)       // texto sobre lo «oscuro»
    static let sobreOscuroSuave = par(Hex.sobreOscuro, HexOscuro.sobreOscuro, 0.56, 0.62)
    static let sobreOscuroTenue = par(Hex.sobreOscuro, HexOscuro.sobreOscuro, 0.32, 0.38)
    static let sobreNaranja = par(Hex.sobreNaranja, HexOscuro.sobreNaranja)    // texto sobre el acento

    // Filetes
    static let filo = c(Hex.oscuro, 0.06, oscuro: 0xFFFFFF, alfaOscuro: 0.07)       // borde de tarjeta y separadores
    static let filoFuerte = c(Hex.oscuro, 0.13, oscuro: 0xFFFFFF, alfaOscuro: 0.14)
    static let filoOscuro = par(Hex.sobreOscuro, HexOscuro.sobreOscuro, 0.08, 0.1)            // separadores dentro de lo oscuro

    // Estados de dinero y avisos
    static let positivo = par(Hex.verde, HexOscuro.verde)
    static let negativo = par(Hex.rojo, HexOscuro.rojo)
    static let aviso = par(Hex.ambar, HexOscuro.ambar)

    // Los puntitos de la semana y las marcas de tipo. Siempre por significado, nunca por gusto.
    enum Punto {
        // 3.17: el color de su ámbito (Ambito).
        static let evento = Ambito.gente.punto
        static let tarea = Ambito.dia.punto
        static let estudio = Ambito.obra.punto
        static let rutina = Ambito.dia.punto
        static let cumple = Ambito.gente.punto
        static let viaje = Ambito.gente.punto
        static let dinero = Ambito.dia.punto
        static let otro = Lienzo.tintaTerciaria
    }
}

// 3.2, «pastel.»: cada tipo de evento lleva su tarjeta rellena; las tareas y lo demás siguen blancas.
extension TipoPunto {
    /// Relleno pastel de la tarjeta de este tipo; nil, tarjeta blanca (tarea, otro).
    var relleno: Color? {
        switch self {
        case .evento: Lienzo.par(Lienzo.Hex.rellenoEvento, Lienzo.HexOscuro.rellenoEvento)
        case .estudio: Lienzo.par(Lienzo.Hex.rellenoEstudio, Lienzo.HexOscuro.rellenoEstudio)
        case .cumple: Lienzo.par(Lienzo.Hex.rellenoCumple, Lienzo.HexOscuro.rellenoCumple)
        case .viaje: Lienzo.par(Lienzo.Hex.rellenoViaje, Lienzo.HexOscuro.rellenoViaje)
        case .dinero: Lienzo.par(Lienzo.Hex.rellenoDinero, Lienzo.HexOscuro.rellenoDinero)
        case .tarea, .otro: nil
        }
    }

    /// Texto secundario (detalle, hora) sobre el relleno; sin relleno, la tinta secundaria de siempre.
    var tintaRelleno: Color {
        switch self {
        case .evento: Lienzo.par(Lienzo.Hex.tintaEvento, Lienzo.HexOscuro.tintaEvento)
        case .estudio: Lienzo.par(Lienzo.Hex.tintaEstudio, Lienzo.HexOscuro.tintaEstudio)
        case .cumple: Lienzo.par(Lienzo.Hex.tintaCumple, Lienzo.HexOscuro.tintaCumple)
        case .viaje: Lienzo.par(Lienzo.Hex.tintaViaje, Lienzo.HexOscuro.tintaViaje)
        case .dinero: Lienzo.par(Lienzo.Hex.tintaDinero, Lienzo.HexOscuro.tintaDinero)
        case .tarea, .otro: Lienzo.tintaSecundaria
        }
    }

    /// 3.8: un evento con categoría (`eventType`: social, cine, futbol...) toma el pastel de esa categoría, como en el
    /// calendario semanal del escritorio; sin ella, el de su tipo.
    func rellenoDe(evento: String?) -> Color? {
        if self == .evento, let r = TonoEventos.relleno(TonoEventos.categoria(evento)) { return r }
        return relleno
    }
    func tintaDe(evento: String?) -> Color {
        let cat = TonoEventos.categoria(evento)
        if self == .evento, TonoEventos.relleno(cat) != nil { return TonoEventos.tinta(cat) }
        return tintaRelleno
    }
}
// Medidas: radios, márgenes y alturas. Radios concéntricos: interior = max(exterior - relleno, 8).
enum Medida {
    // Radios (siempre con style: .continuous)
    static let radioTarjeta: CGFloat = 24        // 3.7 (STOIC)
    static let radioModal: CGFloat = 28
    static let radioControl: CGFloat = 14
    static let radioFila: CGFloat = 16
    static let radioTesela: CGFloat = 20         // teselas de acceso (3.7, STOIC)
    static let radioPastilla: CGFloat = 8         // pastillas de atajo («más usados.»): casi cuadradas
    static let radioIcono: CGFloat = 10          // para un IconoCuadrado de 34; el componente lo escala solo
    static func concentrico(_ exterior: CGFloat, relleno: CGFloat) -> CGFloat { max(exterior - relleno, 8) }

    // Espacios (escala de 4)
    static let xxs: CGFloat = 4
    static let xs: CGFloat = 8
    static let s: CGFloat = 12
    static let m: CGFloat = 16
    static let l: CGFloat = 20
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 32

    // Márgenes de página
    static let margen: CGFloat = 16              // lateral de toda pantalla
    static let rellenoTarjeta: CGFloat = 16
    static let entreTarjetas: CGFloat = 12
    static let entreSecciones: CGFloat = 24

    // Controles
    static let toque: CGFloat = 44               // área táctil mínima
    static let alturaControl: CGFloat = 44
    static let alturaBuscador: CGFloat = 42
    static let alturaPastilla: CGFloat = 36
    static let icono: CGFloat = 34               // IconoCuadrado por defecto
    static let iconoGrande: CGFloat = 44
    static let iconoPequeno: CGFloat = 26

    // Barra flotante y botón de apuntar
    static let alturaBarra: CGFloat = 60
    static let anchoApuntar: CGFloat = 70
    static let separacionInferior: CGFloat = 8  // de la barra al borde de abajo, además del indicador de inicio
    static let sobreTirar: CGFloat = 900          // tramo de color por encima de la portada (tirar para actualizar)
    // Lo que las pantallas reservan abajo para que su último elemento suba por encima de la barra.
    static let reservaBarra: CGFloat = 74

    // Piezas comunes (3.0)
    static let bloqueFecha: CGFloat = 48         // BloqueFecha
    static let bloqueFechaGrande: CGFloat = 64
    static let portada: CGFloat = 360            // alto del degradado de portada (Inicio)
    static let portadaCorta: CGFloat = 280       // portada de un apartado (Notas)
    static let sobrePortada: CGFloat = 140       // lo que el degradado sube tras la barra de estado al tirar hacia abajo
    static let barraFina: CGFloat = 4            // BarraFina
    static let barra: CGFloat = 6
}

// Letra: Poppins (la de la marca), esencialmente pequeña. Pasa por Tipo.poppins: respeta el tamaño de letra de Ajustes
// y Dynamic Type.
enum Letra {
    static var portada: Font { Tipo.poppins(26, .bold, estilo: .title) }           // «hola, alejandro.»
    static var saludo: Font { Tipo.poppins(38, .bold, estilo: .largeTitle) }       // «buenas tardes.» (3.17)
    static var titulo: Font { Tipo.poppins(30, .bold, estilo: .largeTitle) }       // título de página, centrado (3.7, STOIC)
    static var marca: Font { Tipo.poppins(17, .bold, estilo: .headline) }          // «bitácora» junto a la b.
    static var seccion: Font { Tipo.poppins(15, .semibold, estilo: .headline) }    // cabecera de sección
    static var tituloTarjeta: Font { Tipo.poppins(15, .semibold, estilo: .headline) }
    static var cuerpo: Font { Tipo.poppins(14, .regular, estilo: .body) }
    static var cuerpoFuerte: Font { Tipo.poppins(14, .medium, estilo: .body) }
    static var detalle: Font { Tipo.poppins(13, .regular, estilo: .subheadline) }  // extractos, segunda línea
    static var pie: Font { Tipo.poppins(12, .regular, estilo: .footnote) }         // metadatos, fechas
    static var pieFuerte: Font { Tipo.poppins(12, .semibold, estilo: .footnote) }
    static var etiqueta: Font { Tipo.poppins(11, .semibold, estilo: .caption) }    // chips y marcas mínimas; no para títulos de sección
    static var mini: Font { Tipo.poppins(11, .medium, estilo: .caption) }         // nombres bajo un icono (barra, menú)
    static var rotulo: Font { Tipo.poppins(13, .semibold, estilo: .subheadline) }  // título de sección (EtiquetaSeccion): «Este mes.»
    static var boton: Font { Tipo.poppins(14, .semibold, estilo: .body) }
    static var pestana: Font { Tipo.poppins(13, .semibold, estilo: .footnote) }
    static var cifraCentro: Font { Tipo.poppins(36, .semibold, estilo: .largeTitle).monospacedDigit() } // cifra de una gráfica (3.7)
    static var cifraCasilla: Font { Tipo.poppins(20, .semibold, estilo: .title3).monospacedDigit() }   // saldo en el mosaico de cuentas
    static var numeroGrande: Font { Tipo.poppins(28, .semibold, estilo: .title).monospacedDigit() }
    static var numero: Font { Tipo.poppins(15, .semibold, estilo: .headline).monospacedDigit() }
    static var hora: Font { Tipo.poppins(12, .medium, estilo: .footnote).monospacedDigit() }
    static var horaFuerte: Font { Tipo.poppins(12, .bold, estilo: .footnote).monospacedDigit() }
    static var dia: Font { Tipo.poppins(15, .regular, estilo: .headline).monospacedDigit() }  // día sin elegir: mismo cuerpo que .numero, sin negrita
    static var diaBloque: Font { Tipo.poppins(19, .bold, estilo: .title3).monospacedDigit() }    // BloqueFecha
    static var diaBloqueGrande: Font { Tipo.poppins(26, .bold, estilo: .title).monospacedDigit() }
    static var mesBloque: Font { Tipo.poppins(9, .semibold, estilo: .caption2) }                 // «NOV» del BloqueFecha
    static var cuentaAtras: Font { Tipo.poppins(20, .semibold, estilo: .title3).monospacedDigit() } // «en 3 días.»
    static var mono: Font { Tipo.mono }                                                          // códigos, claves, tokens
    static let espaciado: CGFloat = 1.4
}

// Sombras: difusas, casi imperceptibles. Solo estas tres.
enum Sombra {
    case suave       // tarjetas sobre el lienzo; 3.7 (STOIC): sin sombra, la tarjeta blanca se separa sola del gris
    case flotante    // barra, semana, buscador flotante
    case oscura      // botón de apuntar y modal oscuro

    var color: Color {
        switch self {
        case .suave: return .clear
        case .flotante: return .black.opacity(0.09)
        case .oscura: return .black.opacity(0.26)
        }
    }
    var radio: CGFloat { switch self { case .suave: 0; case .flotante: 22; case .oscura: 18 } }
    var y: CGFloat { switch self { case .suave: 0; case .flotante: 10; case .oscura: 10 } }
}

extension View {
    @ViewBuilder func sombra(_ s: Sombra) -> some View {
        if s == .suave { self } else { shadow(color: s.color, radius: s.radio, x: 0, y: s.y) }
    }

    // Tarjeta blanca estándar: relleno, radio 22 continuo, filete casi invisible y sombra suave.
    // 3.2 (rendimiento): la sombra va en la forma del fondo, no en la tarjeta entera. Puesta sobre todo el contenido,
    // SwiftUI la calculaba con la silueta de cada texto e icono de dentro (un pase aparte por tarjeta al desplazarse);
    // como el fondo es opaco, se ve exactamente igual.
    func tarjeta(relleno: CGFloat = Medida.rellenoTarjeta, radio: CGFloat = Medida.radioTarjeta) -> some View {
        padding(relleno)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background { FondoTarjeta(radio: radio) }
    }

    /// Fondo con sombra en la forma, para piezas opacas: igual que `.background(color, in: forma).sombra(s)` pero sin
    /// sombrear el contenido.
    func fondoConSombra<S: InsettableShape>(_ color: Color, en forma: S, sombra s: Sombra, filo: Color? = nil) -> some View {
        background {
            forma.fill(color)
                .overlay { if let filo { forma.strokeBorder(filo) } }
                .sombra(s)
        }
    }

    // Tarjeta de un tipo (3.2): rellena de su pastel, sin filete ni sombra; sin pastel, la tarjeta blanca de siempre.
    @ViewBuilder func tarjetaTipo(_ tipo: TipoPunto, evento: String? = nil, relleno: CGFloat = Medida.rellenoTarjeta, radio: CGFloat = Medida.radioTarjeta) -> some View {
        if let color = tipo.rellenoDe(evento: evento) {
            padding(relleno)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(color, in: RoundedRectangle(cornerRadius: radio, style: .continuous))
        } else {
            tarjeta(relleno: relleno, radio: radio)
        }
    }

    // Fondo de página: el lienzo hasta los bordes.
    func fondoLienzo() -> some View { background(Lienzo.fondo.ignoresSafeArea()) }

    // Para pantallas con scroll: deja subir el último elemento por encima de la barra flotante. El armazón ya añade la
    // reserva a cada NavigationStack; usar esto solo en scrolls que viven fuera de él (hojas a pantalla completa).
    func huecoBarra() -> some View { contentMargins(.bottom, Medida.reservaBarra, for: .scrollContent) }

    /// Cabecera de portada. 3.6 (paleta cobalto): sin degradado; la portada es el propio lienzo, sin adornos. Se conserva
    /// la firma para no tocar las pantallas que la llaman.
    func cabeceraPortada(alto: CGFloat = Medida.portada, sobreBorde: CGFloat = 0, aSangre: Bool = false) -> some View {
        self
    }
}

/// El fondo blanco de `.tarjeta()`: radio continuo.
struct FondoTarjeta: View {
    var radio: CGFloat = Medida.radioTarjeta

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: radio, style: .continuous)
        // 3.7 (STOIC): blanca sobre el gris, sin filete ni sombra.
        forma.fill(Lienzo.tarjeta)
            .accessibilityHidden(true)
    }
}

extension String {
    /// «este mes.» → «Este mes.»: solo la primera letra en mayúscula (lo que va antes, como «¿» o cifras, se respeta).
    var conMayusculaInicial: String {
        guard let i = firstIndex(where: { $0.isLetter }) else { return self }
        return String(self[..<i]) + String(self[i]).uppercased() + String(self[index(after: i)...])
    }

    /// Las etiquetas acaban en punto, salvo que ya lleven otro signo.
    var conPuntoFinal: String {
        guard let u = last, !".…?!:".contains(u) else { return self }
        return self + "."
    }
}

extension View {
    /// Una acción de texto («cambiar.», «ver todas.», «+ añadir.»): tinta con subrayado suave, sobre claro u oscuro.
    func estiloEnlace(sobreOscuro: Bool = false) -> some View {
        let color = sobreOscuro ? Lienzo.sobreOscuro : Lienzo.tinta
        return foregroundStyle(color).underline(color: color.opacity(0.35))
    }
}
