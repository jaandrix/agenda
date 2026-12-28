import Foundation

// Cada cuánto se cobra una suscripción o un gasto fijo: cobroDe, cobroToca, cobroFecha y cobroProximo de la web
// (js/suscripciones.js). Lo que no es mensual va en `cobro` y deja `amount` y `renewalDay` a cero, para que una app que no
// lo entienda no lo cobre todos los meses: aquí nunca se leen esos campos sueltos. pruebas/reglas-ios.mjs lo compara.
struct Cobro: Equatable {
    let cada: Int
    let importe: Double
    let dia: Int
    /// AAAA-MM: uno de los meses en que toca. Nil si es mensual.
    let mes: String?

    init(_ e: ObjJS) {
        if let c = e["cobro"] as? ObjJS {
            let cada = JS.redondo(JS.numero(c["cada"]))
            if cada > 1, cada <= 120, let mes = c["mes"] as? String, FechaJS.esMes(mes), let m = Int(mes.suffix(2)), (1...12).contains(m) {
                self.cada = Int(cada)
                let i = abs(JS.numero(c["importe"]))
                importe = i.isFinite ? i : 0
                let d = JS.redondo(JS.numero(c["dia"]))
                dia = d.isFinite && d != 0 ? Int(min(31, max(1, d))) : 1
                self.mes = mes
                return
            }
        }
        cada = 1
        importe = JS.n(e["amount"])
        let d = JS.numero(e["renewalDay"])
        dia = d.isFinite && d != 0 && abs(d) < 1000 ? Int(d) : 1
        mes = nil
    }

    init(_ e: [String: JSONValue]) {
        var o: ObjJS = [:]
        for k in ["cobro", "amount", "renewalDay"] { if let v = e[k] { o[k] = Self.js(v) } }
        self.init(o)
    }

    private static func js(_ v: JSONValue) -> Any {
        switch v {
        case .null: return NSNull()
        case .bool(let b): return NSNumber(value: b)
        case .number(let n): return NSNumber(value: Double(n) ?? .nan)
        case .string(let s): return s
        case .array(let a): return a.map(js)
        case .object(let o): return o.mapValues(js)
        }
    }

    static func indice(_ iso: String) -> Int { (Int(iso.prefix(4)) ?? 0) * 12 + (Int(iso.dropFirst(5).prefix(2)) ?? 1) - 1 }
    static func mesDe(_ i: Int) -> String { FechaJS.mesClave(i / 12, i % 12 + 1) }

    var alMes: Double { importe / Double(cada) }

    func toca(_ mes: String) -> Bool {
        guard cada > 1, let base = self.mes else { return true }
        return (Self.indice(mes) - Self.indice(base)) % cada == 0
    }

    /// El día del cargo en ese mes; en un mes corto, el último.
    func fecha(_ mes: String) -> String {
        let i = Self.indice(mes)
        return "\(mes)-" + FechaJS.dos(min(dia, FechaJS.diasMes(i / 12, i % 12 + 1)))
    }

    func proximo(desde: String, vigente: (String) -> Bool) -> String? {
        let ini = Self.indice(desde)
        for i in ini...(ini + cada * 2) {
            let mes = Self.mesDe(i), f = fecha(mes)
            if f >= desde, toca(mes), vigente(f) { return f }
        }
        return nil
    }

    static func dias(_ a: String, _ b: String) -> Int {
        guard let x = LocalDay(iso: a), let y = LocalDay(iso: b) else { return 0 }
        return x.dias(hasta: y)
    }

    var cadaTexto: String {
        [1: "cada mes", 2: "cada dos meses", 3: "cada trimestre", 4: "cada cuatro meses", 6: "cada seis meses", 12: "cada año", 24: "cada dos años"][cada]
            ?? "cada \(cada) meses"
    }

    /// «cada año, el 15 mar 2027»; vacío si es mensual, que se enseña por su día.
    func cuando(_ hoy: String, _ proximo: String?) -> String {
        guard cada > 1 else { return "" }
        guard let f = proximo.flatMap(LocalDay.init(iso:)) else { return cadaTexto }
        return cadaTexto + ", el \(f.day) " + String(CalculoFinanzas.meses[f.month - 1].prefix(3)) + (f.iso.prefix(4) != hoy.prefix(4) ? " \(f.year)" : "")
    }
}
