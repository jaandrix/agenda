import SwiftUI

// Entrar y salir de Finanzas (3.14.2). Es una pestaña ya montada y no una página apilada (así se abre al momento), pero se
// llega a ella como a cualquier apartado: entra por la derecha sobre lo que había y sale por donde vino, también
// siguiendo el dedo desde el borde. Solo se mueven capas ya pintadas; en cada fotograma no se construye nada.
@MainActor
@Observable
final class DeslizFinanzas {
    /// Hay movimiento, o un dedo a medias: se ven las dos pantallas.
    private(set) var activo = false
    /// La que asoma por debajo mientras tanto.
    private(set) var debajo: Pestana?
    /// 0, Finanzas en su sitio; 1, fuera por la derecha (y así descansa mientras no se ve).
    private(set) var fuera: CGFloat = 1
    @ObservationIgnored private(set) var saliendo = false
    @ObservationIgnored private var turno = 0

    private var animado: Bool { !UIAccessibility.isReduceMotionEnabled }

    func entrar(desde: Pestana) {
        turno += 1
        saliendo = false
        guard animado else { colocar(0); return }
        debajo = desde
        activo = true
        trasUnFotograma { [self] in mover(a: 0) }
    }

    func salir(a destino: Pestana, cambiar: @escaping () -> Void) {
        guard !saliendo else { return }
        turno += 1
        guard animado else { cambiar(); return }
        debajo = destino
        activo = true
        saliendo = true
        trasUnFotograma { [self] in
            cambiar()
            mover(a: 1)
        }
    }

    /// Se ha ido a otra pestaña por la barra: sin movimiento, como entre las demás.
    func reiniciar() { turno += 1; saliendo = false; colocar(1) }

    func arrastrar(_ parte: CGFloat, sobre destino: Pestana) {
        guard !saliendo else { return }
        turno += 1
        if debajo != destino { debajo = destino }
        if !activo { activo = true }
        fuera = min(max(parte, 0), 1)
    }

    func quedarse() {
        guard activo, !saliendo else { return }
        turno += 1
        mover(a: 0)
    }

    private func colocar(_ x: CGFloat) { activo = false; debajo = nil; fuera = x }

    // La pantalla que aparece tiene que estar puesta antes de empezar a moverse: si no, el primer tramo no se ve.
    private func trasUnFotograma(_ hacer: @escaping () -> Void) {
        let mio = turno
        TrasFotograma.esperar { [weak self] in
            guard let self, self.turno == mio else { return }
            hacer()
        }
    }

    private func mover(a x: CGFloat) {
        let mio = turno
        withAnimation(Muelle.suave) { fuera = x } completion: { [weak self] in
            guard let self, self.turno == mio else { return }
            self.saliendo = false
            self.colocar(x)
        }
    }
}

/// Lo que se ve de cada pantalla del armazón. Aparte para que mover el dedo no vuelva a evaluar las cinco pilas.
struct CapaPantalla: ViewModifier {
    @Environment(AppCoordinator.self) private var c
    let pestana: Pestana
    let ancho: CGFloat

    func body(content: Content) -> some View {
        let on = c.pestana == pestana
        let d = c.desliz
        let esFinanzas = pestana == .finanzas
        let debajo = d.debajo == pestana
        let acompana = d.activo && (esFinanzas || debajo)
        // 3.18: al pasar de pestaña con el dedo se ven dos, una al lado de la otra.
        let paso = c.paso, pasa = paso.otra == pestana
        let lateral = paso.otra == nil ? 0 : on ? paso.x : pasa ? paso.x + paso.lado : 0
        content
            .opacity(on || acompana || pasa ? 1 : 0)
            .animation(nil, value: on)
            .allowsHitTesting(on)
            .accessibilityHidden(!on)
            .overlay { Color.black.opacity(debajo ? 0.08 * (1 - d.fuera) : 0).ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true) }
            .offset(x: esFinanzas ? d.fuera * ancho : debajo ? -0.25 * ancho * (1 - d.fuera) : lateral * ancho)
            .zIndex(esFinanzas && d.activo ? 2 : on ? 1 : 0)
    }
}
