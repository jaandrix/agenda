import XCTest
@testable import BitacoraNative

// 0.21: fichas de Documentos creadas y editadas en el iPhone.
final class DocumentosFichasTests: XCTestCase {
    func testFichaDeDocumentoCreaYEditaConservandoLoDemas() throws {
        let d = try DocumentoBitacora(datos: Data(#"{"entries":[{"id":"d1","type":"document","title":"DNI","date":"2027-01-01","url":"https://x","tags":["a"]}]}"#.utf8))
        let ops = [FichaDocumentoOp.op(id: "d1", titulo: "DNI", tipoDoc: "DNI", caduca: "2031-05-02", notas: "renovado"),
                   FichaDocumentoOp.op(id: "d2", titulo: "Seguro del coche", tipoDoc: "", caduca: "", notas: "")]
        let (r, _) = AplicarOperaciones.sobre(d, ops)
        XCTAssertTrue(AplicarOperaciones.sobre(r, ops).1.isEmpty)
        let fichas = LecturaDocumentos.fichas(r)
        XCTAssertEqual(fichas.map(\.id), ["d1", "d2"])
        XCTAssertEqual(fichas.first?.caduca, "2031-05-02")
        XCTAssertEqual(fichas.first?.url, "https://x")
        let d2 = (((try r.valor(de: "entries")) ?? nil)?.lista ?? []).first { $0["id"]?.texto == "d2" }
        XCTAssertEqual(d2?["type"], .string("document"))
        XCTAssertNil(d2?["docTipo"])
    }

    // documentoCambiado (js/documentos.js): la ficha y el recibo siguen a su archivo.
    private let conArchivos = #"""
    {"raro":{"x":1},
     "entries":[{"id":"d1","type":"document","title":"factura luz","archivo":"1700000000000_factura_luz.pdf","carpeta":"casa","campoAjeno":7},
                {"id":"d2","type":"document","title":"Contrato","archivo":"1700000000000_factura_luz.pdf","date":"2027-01-01"},
                {"id":"d3","type":"document","title":"otro","archivo":"otro.pdf"},
                {"id":"e1","type":"event","title":"cine","archivo":"1700000000000_factura_luz.pdf"}],
     "financePro":{"accounts":[{"id":"c1"}],"transactions":[{"id":"t1","amount":12.50,"recibo":"1700000000000_factura_luz.pdf"},{"id":"t2","amount":3,"recibo":"otro.pdf"}]}}
    """#

    func testRenombrarUnArchivoActualizaFichasYRecibos() throws {
        let viejo = "1700000000000_factura_luz.pdf"
        let d = try DocumentoBitacora(datos: Data(conArchivos.utf8))
        let ops = [ArchivoDocumentoOp.op(viejo: viejo, nuevo: "luz_enero.pdf")]
        let (r, _) = AplicarOperaciones.sobre(d, ops)
        XCTAssertTrue(AplicarOperaciones.sobre(r, ops).1.isEmpty)
        let e = try XCTUnwrap(try r.valor(de: "entries")?.lista)
        XCTAssertEqual(e.map { $0["archivo"]?.texto }, ["luz_enero.pdf", "luz_enero.pdf", "otro.pdf", viejo])
        // El título solo cambia si era el del archivo.
        XCTAssertEqual(e.map { $0["title"]?.texto }, ["luz enero", "Contrato", "otro", "cine"])
        XCTAssertEqual(e[0]["campoAjeno"], .number("7"))
        let fin = try XCTUnwrap(try r.valor(de: "financePro"))
        XCTAssertEqual(fin["transactions"]?.lista?.map { $0["recibo"]?.texto }, ["luz_enero.pdf", "otro.pdf"])
        XCTAssertEqual(fin["transactions"]?.lista?.first?["amount"], .number("12.50"))
        XCTAssertEqual(fin["accounts"]?.lista?.count, 1)
        XCTAssertEqual(try r.valor(de: "raro"), try d.valor(de: "raro"))
    }

    func testBorrarUnArchivoQuitaReciboYFichasQueSoloHablabanDeEl() throws {
        let d = try DocumentoBitacora(datos: Data(conArchivos.utf8))
        let ops = [ArchivoDocumentoOp.op(viejo: "1700000000000_factura_luz.pdf", nuevo: "")]
        let (r, _) = AplicarOperaciones.sobre(d, ops)
        XCTAssertTrue(AplicarOperaciones.sobre(r, ops).1.isEmpty)
        let e = try XCTUnwrap(try r.valor(de: "entries")?.lista)
        XCTAssertEqual(e.map { $0["id"]?.texto }, ["d2", "d3", "e1"])
        XCTAssertNil(e[0]["archivo"])
        XCTAssertEqual(e[0]["date"], .string("2027-01-01"))
        let txs = try XCTUnwrap(try r.valor(de: "financePro")?["transactions"]?.lista)
        XCTAssertNil(txs[0]["recibo"])
        XCTAssertEqual(txs[1]["recibo"], .string("otro.pdf"))
        // Un archivo del que no habla nadie no cambia nada.
        XCTAssertTrue(AplicarOperaciones.sobre(d, [ArchivoDocumentoOp.op(viejo: "nadie.pdf", nuevo: "")]).1.isEmpty)
    }
}
