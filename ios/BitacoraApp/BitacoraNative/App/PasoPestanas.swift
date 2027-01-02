import SwiftUI
import UIKit

// 3.18 (petición de Alejandro): pasar de inicio a plan, calendario y menú deslizando el dedo por la página. Las cuatro ya
// están montadas: solo se mueven dos capas pintadas. Finanzas no entra (es una página del menú, con su propio gesto).
@MainActor
@Observable
final class PasoPestanas {
    static let orden: [Pestana] = [.inicio, .plan, .calendario, .mas]

    /// La otra pantalla que se ve mientras se pasa, y a qué lado está (1, a la derecha).
    private(set) var otra: Pestana?
    private(set) var lado: CGFloat = 1
    /// Cuánto se ha corrido la actual, en anchos de pantalla.
    private(set) var x: CGFloat = 0
    @ObservationIgnored private(set) var cambiando = false
    @ObservationIgnored private var turno = 0

    static func vecina(_ p: Pestana, lado: CGFloat) -> Pestana? {
        guard let i = orden.firstIndex(of: p) else { return nil }
        let j = i + Int(lado)
        return orden.indices.contains(j) ? orden[j] : nil
    }

    func empezar(hacia p: Pestana, lado l: CGFloat) {
        turno += 1
        otra = p; lado = l; x = 0
    }

    func mover(_ parte: CGFloat) {
        guard otra != nil else { return }
        x = lado > 0 ? min(0, max(-1, parte)) : max(0, min(1, parte))
    }

    /// Al soltar: se queda, o la otra pasa a ser la actual desde donde va el dedo (sin salto) y termina de entrar.
    func soltar(pasa: Bool, c: AppCoordinator) {
        guard let nueva = otra else { return }
        if pasa {
            let vieja = c.pestana
            x += lado; lado = -lado; otra = vieja
            cambiando = true
            c.pestana = nueva
            cambiando = false
        }
        turno += 1
        let mio = turno
        if UIAccessibility.isReduceMotionEnabled { parar(); return }
        withAnimation(Muelle.suave) { x = 0 } completion: { [weak self] in
            guard let self, self.turno == mio else { return }
            self.parar()
        }
    }

    /// Se ha cambiado por otro lado (la barra, un enlace): sin movimiento.
    func parar() { turno += 1; if otra != nil { otra = nil }; if x != 0 { x = 0 } }

    /// 1 con Inicio a la vista, 0 con otra, y lo que toque mientras se pasa: lo sigue la marea.
    func inicio(_ actual: Pestana) -> CGFloat {
        if actual == .inicio { return otra == nil ? 1 : 1 - abs(x) }
        return otra == .inicio ? abs(x) : 0
    }
}

// El gesto es de UIKit para convivir con lo demás: no empieza en vertical, ni sobre algo que ya se desplaza de lado (la
// semana, los meses, las filas de filtros), ni con una página abierta encima, ni en la barra.
struct GestoPestanas: UIViewRepresentable {
    let c: AppCoordinator

    func makeCoordinator() -> Control { Control(c) }
    func makeUIView(context: Context) -> Ancla {
        let v = Ancla()
        v.control = context.coordinator
        v.isUserInteractionEnabled = false
        return v
    }
    func updateUIView(_ v: Ancla, context: Context) {}
    static func dismantleUIView(_ v: Ancla, coordinator: Control) { coordinator.quitar() }

    final class Ancla: UIView {
        weak var control: Control?
        override func didMoveToWindow() {
            super.didMoveToWindow()
            if let raiz = window?.rootViewController?.view { control?.poner(en: raiz) }
        }
    }

    final class Arrastre: UIPanGestureRecognizer {
        // Un botón de SwiftUI bajo el dedo no lo frena; un desplazamiento en marcha, sí.
        override func canBePrevented(by otro: UIGestureRecognizer) -> Bool { otro.view is UIScrollView || otro is UIScreenEdgePanGestureRecognizer }
    }

    @MainActor
    final class Control: NSObject, UIGestureRecognizerDelegate {
        private let c: AppCoordinator
        private var gesto: Arrastre?

        init(_ c: AppCoordinator) { self.c = c }

        func poner(en v: UIView) {
            guard gesto?.view !== v else { return }
            quitar()
            let g = Arrastre(target: self, action: #selector(mover(_:)))
            g.delegate = self
            g.maximumNumberOfTouches = 1
            v.addGestureRecognizer(g)
            gesto = g
        }

        func quitar() { if let g = gesto { g.view?.removeGestureRecognizer(g) }; gesto = nil }

        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
            guard let g = g as? UIPanGestureRecognizer, let v = g.view, c.modal == nil, c.web == nil else { return false }
            let vel = g.velocity(in: v), p = g.location(in: v)
            guard abs(vel.x) > abs(vel.y) * 1.5, p.y < v.bounds.height - 100,
                  PasoPestanas.vecina(c.pestana, lado: vel.x < 0 ? 1 : -1) != nil else { return false }
            var s = v.hitTest(p, with: nil)
            while let x = s {
                if let r = x as? UIScrollView, r.isScrollEnabled, r.contentSize.width > r.bounds.width + 1 { return false }
                if let n = x.next as? UINavigationController, n.viewControllers.count > 1 { return false }
                s = x.superview
            }
            return true
        }

        // El desplazamiento vertical espera a que este diga que no (lo dice en el mismo movimiento en que empezaría él).
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldBeRequiredToFailBy otro: UIGestureRecognizer) -> Bool {
            otro is UIPanGestureRecognizer && otro.view is UIScrollView
        }

        @objc private func mover(_ g: UIPanGestureRecognizer) {
            guard let v = g.view else { return }
            let ancho = max(v.bounds.width, 1), x = g.translation(in: v).x / ancho, vel = g.velocity(in: v).x / ancho
            switch g.state {
            case .began:
                let lado: CGFloat = (vel == 0 ? x : vel) < 0 ? 1 : -1
                if let p = PasoPestanas.vecina(c.pestana, lado: lado) { c.paso.empezar(hacia: p, lado: lado); c.paso.mover(x) }
            case .changed: c.paso.mover(x)
            case .ended: c.paso.soltar(pasa: -c.paso.lado * (x + vel * 0.16) > 0.4, c: c)
            case .cancelled, .failed: c.paso.soltar(pasa: false, c: c)
            default: break
            }
        }
    }
}
