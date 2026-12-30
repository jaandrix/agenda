import Foundation

// Lo que cuesta un plan (planCoste y planCampoFicha en js/asistente.js): lo previsto y los gastos unidos a él. nil si no
// hay nada apuntado. Con las cifras de Finanzas tapadas no se enseña el importe.
enum CostePlan {
    static func texto(_ doc: DocumentoBitacora, id: String, tapar: Bool = UserDefaults.standard.bool(forKey: "bitacora-fin-tapar")) -> String? {
        let entradas = ((try? doc.valor(de: "entries")) ?? nil)?.lista ?? []
        guard let c = entradas.first(where: { $0["id"]?.comoId == id })?["coste"]?.objeto else { return nil }
        let previsto = max(0, Dinero.decimal(c["previsto"]) ?? 0)
        let ids = Set((c["gastos"]?.lista ?? []).compactMap(\.comoId))
        var total: Decimal = 0
        if !ids.isEmpty {
            for t in ((try? doc.valor(de: "financePro")) ?? nil)?["transactions"]?.lista ?? [] where t["type"]?.texto == "expense" {
                if let i = t["id"]?.comoId, ids.contains(i) { total += Dinero.decimal(t["amount"]) ?? 0 }
            }
        }
        guard previsto > 0 || total > 0 else { return nil }
        if tapar || ((try? doc.valor(de: "blurFinances")) ?? nil)?.booleano == true { return "apuntado, con las cifras ocultas." }
        if previsto > 0 && total > 0 { return "\(Dinero.formato(total)) de \(Dinero.formato(previsto)) previstos." }
        return total > 0 ? Dinero.formato(total) + "." : Dinero.formato(previsto) + " previstos."
    }
}
