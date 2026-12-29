import SwiftUI

// 0.23 (auditoría, franja blanca de los modales): todas las hojas pintan el contenedor de presentación del sistema con
// el fondo del tema, el mismo radio y la tinta del tema; antes solo lo hacía la hoja central y las de cada apartado
// enseñaban el blanco o gris del sistema en la esquina, el asa y la zona segura.
struct HojaBitacora: ViewModifier {
    func body(content: Content) -> some View {
        content
            .presentationBackground(Paleta.fondo)
            .presentationCornerRadius(Radio.barra)
            .tint(Paleta.acento)
    }
}

extension View {
    func hojaBitacora() -> some View { modifier(HojaBitacora()) }

    // `.sheet` con la piel de Bitácora: usar siempre estas en vez de `.sheet`.
    func hoja<I: Identifiable, C: View>(item: Binding<I?>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping (I) -> C) -> some View {
        sheet(item: item, onDismiss: onDismiss) { content($0).hojaBitacora().environment(\.paginaDelMenu, false) }
    }

    func hoja<C: View>(isPresented: Binding<Bool>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping () -> C) -> some View {
        sheet(isPresented: isPresented, onDismiss: onDismiss) { content().hojaBitacora().environment(\.paginaDelMenu, false) }
    }
}
