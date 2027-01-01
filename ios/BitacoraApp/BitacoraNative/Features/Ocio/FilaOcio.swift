import SwiftUI

// Una fila de la biblioteca de Ocio. 3.3 (petición de Alejandro): cuatro por fila, para ver más de un vistazo.
// Solo se rehace si cambia lo que pinta (`equatable`): las acciones son siempre las mismas.
struct FilaOcio: View, Equatable {
    struct Datos: Identifiable, Equatable {
        let n: Int
        let entradas: [EntradaOcio]
        var id: String { entradas.first?.id ?? "" }

        static let porFila = 4
        static func partir(_ lista: [EntradaOcio]) -> [Datos] {
            stride(from: 0, to: lista.count, by: porFila).enumerated().map { n, i in
                Datos(n: n, entradas: Array(lista[i..<min(i + porFila, lista.count)]))
            }
        }
    }

    let datos: Datos
    let abrir: (EntradaOcio) -> Void
    let editar: (EntradaOcio) -> Void
    let eliminar: (EntradaOcio) -> Void

    static func == (a: FilaOcio, b: FilaOcio) -> Bool { a.datos == b.datos }

    var body: some View {
        HStack(alignment: .top, spacing: Medida.xs) {
            ForEach(datos.entradas) { celda($0) }
            ForEach(datos.entradas.count..<max(Datos.porFila, datos.entradas.count), id: \.self) { _ in
                Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
            }
        }
    }

    private func celda(_ e: EntradaOcio) -> some View {
        let cinco = BibliotecaOcio.cinco(e), titulo = MayusculaOcio.inicial(e.titulo), meta = OcioView.meta(e)
        let conNota = e.valoracion > 0
        return Button { abrir(e) } label: {
            VStack(alignment: .leading, spacing: 3) {
                PortadaOcio(url: e.portada, titulo: e.titulo, ancho: nil,
                            radio: Medida.concentrico(Medida.radioIcono + 2, relleno: Medida.xxs + 1))
                Text(titulo).font(Letra.pieFuerte).foregroundStyle(Lienzo.tinta)
                    .lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
                    .minimumScaleFactor(0.9)
                    .frame(maxWidth: .infinity, alignment: .leading)
                // 3.2: con chapa de 5 estrellas no se repite la nota debajo. 3.3: en cuatro columnas el dato se corta
                // antes que la nota.
                HStack(alignment: .center, spacing: Medida.xxs) {
                    Text(meta).font(Letra.pie).foregroundStyle(Lienzo.tintaSecundaria).lineLimit(1)
                    Spacer(minLength: 0)
                    if conNota, !cinco { NotaDiscretaOcio(valor: e.valoracion).layoutPriority(1) }
                }
            }
            .tarjeta(relleno: Medida.xxs + 1, radio: Medida.radioIcono + 2)
            // 3.2: la chapa de 5 estrellas en la esquina de la tarjeta, asomando por fuera.
            .overlay(alignment: .topTrailing) {
                if cinco { ChapaCincoOcio(lado: 20).offset(x: 5, y: -5) }
            }
        }
        .buttonStyle(.pulsable(0.96))
        .contextMenu {
            Button("editar.") { editar(e) }
            if let url = URL(string: e.enlace), !e.enlace.isEmpty { Link("abrir enlace.", destination: url) }
            Button("eliminar.", role: .destructive) { eliminar(e) }
        }
        // El texto puesto y no `children: .combine`, que juntaba las piezas de cada tarjeta en cada pasada.
        .accessibilityLabel([titulo, meta, conNota ? LecturaOcio.textoNota(e.valoracion) : ""].filter { !$0.isEmpty }.joined(separator: ", "))
        .accessibilityHint("abre su ficha")
    }
}
