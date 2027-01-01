import Foundation
import Darwin
import MachO
import QuartzCore

// Qué estaba haciendo la app cuando se quedó parada (3.16). Un hilo aparte mira si la vuelta del hilo principal que hay en
// marcha dura demasiado y, si es así, apunta por dónde va: solo direcciones de funciones, nunca datos. Lo suyo sale como
// «b+desplazamiento», que se traduce con los símbolos de esa misma compilación (pruebas/ios_frenazos.py); lo del sistema,
// con su nombre. Se juntan por pantalla y viajan en «copiar las medidas.». Nada sale solo del iPhone.
final class VigiaFrenazos: @unchecked Sendable {
    static let compartido = VigiaFrenazos()

    struct Frenazo: Codable {
        var veces = 0
        var ms = 0.0
        var peor = 0.0
        var pilas: [String: Int] = [:]
    }

    private static let clave = "bitacora.frenazos"
    private static let maximoPila = 160
    private static let maximoMuestras = 400

    private let cerrojo = NSLock()
    private var datos: [String: Frenazo] = [:]
    private var donde = "arranque"
    private var umbral = 100.0
    private var intervalo: UInt32 = 20_000
    private var laboratorio = false
    private var enMarcha = false
    private var principal: thread_t = 0
    // Compartidas con el hilo vigilado sin cerrojo: una palabra alineada cada una, y perder una vuelta no importa.
    private let inicio = UnsafeMutablePointer<UInt64>.allocate(capacity: 1)
    private let dormido = UnsafeMutablePointer<Bool>.allocate(capacity: 1)
    private let despertar = DispatchSemaphore(value: 0)
    // Reservado de antemano: con el hilo principal parado no se puede pedir memoria (podría tener él el cerrojo).
    private let pila = UnsafeMutablePointer<UInt>.allocate(capacity: maximoPila)
    private let pareja = UnsafeMutablePointer<UInt>.allocate(capacity: 2)
    private var nombres: [UInt: String] = [:]

    private init() {
        inicio.initialize(to: 0)
        dormido.initialize(to: false)
        pila.initialize(repeating: 0, count: Self.maximoPila)
        pareja.initialize(repeating: 0, count: 2)
    }

    /// Desde el hilo principal. En el laboratorio (el recorrido del simulador) mira más fino y no guarda nada en el iPhone.
    @MainActor func empezar(laboratorio lab: Bool) {
        #if arch(arm64)
        guard !enMarcha else { return }
        enMarcha = true
        laboratorio = lab
        if lab { umbral = 25; intervalo = 4_000 } else { cargar() }
        principal = pthread_mach_thread_np(pthread_self())
        let inicio = self.inicio, dormido = self.dormido, despertar = self.despertar
        // Una vuelta va de despertar a volver a dormirse, con lo que Core Animation pinta justo antes (por eso los órdenes).
        let empieza = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.afterWaiting.rawValue, true, CFIndex.min) { _, _ in
            inicio.pointee = DispatchTime.now().uptimeNanoseconds
            if dormido.pointee { dormido.pointee = false; despertar.signal() }
        }
        let acaba = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.beforeWaiting.rawValue, true, CFIndex.max) { _, _ in
            inicio.pointee = 0
        }
        CFRunLoopAddObserver(CFRunLoopGetMain(), empieza, .commonModes)
        CFRunLoopAddObserver(CFRunLoopGetMain(), acaba, .commonModes)
        let hilo = Thread { [self] in vigilar() }
        hilo.name = "vigia"
        hilo.qualityOfService = .userInitiated
        hilo.start()
        #endif
    }

    /// Dónde está la persona: la pantalla o lo que acaba de tocar.
    func estoyEn(_ s: String) {
        cerrojo.lock(); donde = s; cerrojo.unlock()
    }

    func borrar() {
        cerrojo.lock(); datos = [:]; cerrojo.unlock()
        UserDefaults.standard.removeObject(forKey: Self.clave)
    }

    /// Una línea por sitio y pila, la que más tiempo se lleva primero: FRENAZO|sitio|veces|peor ms|total ms|muestras|pila.
    func texto(pilasPorSitio n: Int = 3) -> String {
        cerrojo.lock(); let d = datos; cerrojo.unlock()
        var r: [String] = []
        for (sitio, f) in d.sorted(by: { $0.value.ms > $1.value.ms }) {
            for (p, veces) in f.pilas.sorted(by: { $0.value > $1.value }).prefix(n) {
                r.append(String(format: "FRENAZO|%@|%d|%.0f|%.0f|%d|", sitio, f.veces, f.peor, f.ms, veces) + p)
            }
        }
        return r.joined(separator: "\n")
    }

    // MARK: - El hilo que mira

    #if arch(arm64)
    private func vigilar() {
        var vuelta: UInt64 = 0
        var ultimo = 0.0
        var muestras: [String: Int] = [:]
        var sitio = ""
        var ocioso = 0

        while true {
            usleep(intervalo)
            let t0 = inicio.pointee
            if vuelta != 0, t0 != vuelta {
                cerrar(sitio, ultimo, muestras)
                vuelta = 0
                muestras = [:]
            }
            guard t0 != 0 else {
                // Sin nada que mirar un par de segundos: se duerme del todo hasta la próxima vuelta.
                ocioso += 1
                if ocioso > 2_000_000 / Int(intervalo) {
                    ocioso = 0
                    dormido.pointee = true
                    if inicio.pointee == 0 { despertar.wait() } else { dormido.pointee = false }
                }
                continue
            }
            ocioso = 0
            let ahora = DispatchTime.now().uptimeNanoseconds
            guard ahora > t0 else { continue }
            let ms = Double(ahora - t0) / 1_000_000
            guard ms >= umbral else { continue }
            // Muchísimo rato es que la app estaba suspendida, no trabajando.
            guard ms < 10_000 else { continue }
            if vuelta == 0 {
                vuelta = t0
                cerrojo.lock(); sitio = donde; cerrojo.unlock()
            }
            ultimo = ms
            if muestras.count < Self.maximoMuestras, let p = muestra() { muestras[p, default: 0] += 1 }
        }
    }

    private func cerrar(_ sitio: String, _ ms: Double, _ muestras: [String: Int]) {
        cerrojo.lock()
        var f = datos[sitio] ?? Frenazo()
        f.veces += 1
        f.ms += ms
        f.peor = max(f.peor, ms)
        for (p, n) in muestras { f.pilas[p, default: 0] += n }
        // En el iPhone, solo lo que más se repite: ocupa poco y es lo que interesa.
        if !laboratorio, f.pilas.count > 12 {
            f.pilas = Dictionary(uniqueKeysWithValues: f.pilas.sorted { $0.value > $1.value }.prefix(8).map { ($0.key, $0.value) })
        }
        datos[sitio] = f
        if !laboratorio, datos.count > 40, let menor = datos.min(by: { $0.value.ms < $1.value.ms })?.key { datos[menor] = nil }
        let copia = datos
        cerrojo.unlock()
        if !laboratorio, let d = try? JSONEncoder().encode(copia) { UserDefaults.standard.set(d, forKey: Self.clave) }
    }

    // Para el hilo principal, copia sus direcciones de retorno y lo suelta: unos microsegundos. Entre parar y soltar, nada
    // que pida memoria ni cerrojos.
    private func muestra() -> String? {
        var estado = arm_thread_state64_t()
        var n = mach_msg_type_number_t(MemoryLayout<arm_thread_state64_t>.size / MemoryLayout<natural_t>.size)
        guard thread_suspend(principal) == KERN_SUCCESS else { return nil }
        let kr = withUnsafeMutablePointer(to: &estado) { p in
            p.withMemoryRebound(to: natural_t.self, capacity: Int(n)) { thread_get_state(principal, thread_state_flavor_t(ARM_THREAD_STATE64), $0, &n) }
        }
        var cuantas = 0
        if kr == KERN_SUCCESS {
            pila[0] = UInt(estado.__pc)
            cuantas = 1
            var marco = UInt(estado.__fp)
            while cuantas < Self.maximoPila, marco != 0, marco & 7 == 0 {
                var leidos: vm_size_t = 0
                let r = vm_read_overwrite(mach_task_self_, vm_address_t(marco), 16, vm_address_t(UInt(bitPattern: pareja)), &leidos)
                guard r == KERN_SUCCESS, leidos == 16, pareja[1] != 0 else { break }
                pila[cuantas] = pareja[1]
                cuantas += 1
                guard pareja[0] > marco else { break }
                marco = pareja[0]
            }
        }
        thread_resume(principal)
        return cuantas > 0 ? describir(cuantas) : nil
    }

    // De la pila, las tres de arriba (qué se está haciendo) y todas las de Bitácora (quién lo ha pedido).
    private func describir(_ cuantas: Int) -> String {
        var partes: [String] = []
        for i in 0..<cuantas {
            // Las direcciones de retorno de las librerías del sistema van firmadas en los bits altos.
            let d = pila[i] & 0x7F_FFFF_FFFF
            let n = nombre(d)
            // En el laboratorio, la pila entera: es donde se ve qué hace SwiftUI por dentro.
            if laboratorio || i < 3 || n.hasPrefix("b+") { partes.append(n) }
            if !laboratorio, partes.count >= 24 { break }
        }
        return partes.joined(separator: ";")
    }

    private func nombre(_ d: UInt) -> String {
        if let n = nombres[d] { return n }
        var info = Dl_info()
        var r = "?"
        if dladdr(UnsafeRawPointer(bitPattern: d), &info) != 0, let base = info.dli_fbase {
            if base == UnsafeMutableRawPointer(mutating: #dsohandle) {
                r = "b+" + String(d - UInt(bitPattern: base), radix: 16)
            } else {
                let imagen = info.dli_fname.map { URL(fileURLWithPath: String(cString: $0)).lastPathComponent } ?? "?"
                r = imagen + "`" + (info.dli_sname.map { String(String(cString: $0).prefix(90)) } ?? "?")
                r = r.replacingOccurrences(of: ";", with: ",").replacingOccurrences(of: "|", with: "/")
            }
        }
        if nombres.count < 20_000 { nombres[d] = r }
        return r
    }
    #endif

    // Como «medidas.»: cada compilación empieza de cero (las direcciones de otra no valen).
    private func cargar() {
        let u = UserDefaults.standard
        let version = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""
        guard u.string(forKey: Self.clave + ".version") == version else {
            u.set(version, forKey: Self.clave + ".version")
            u.removeObject(forKey: Self.clave)
            return
        }
        if let d = u.data(forKey: Self.clave), let v = try? JSONDecoder().decode([String: Frenazo].self, from: d) { datos = v }
    }
}

// Tirones al desplazar: mientras un dedo (o su inercia) mueve algo, el bucle principal está en el modo de seguimiento. Un
// reloj de fotogramas que solo corre ese rato suma lo que cada fotograma llega tarde; se apunta como milisegundos de retraso
// por segundo de desplazamiento, que es como lo mide Apple: hasta 5 no se nota, por encima de 10 sí.
@MainActor
final class MedidorDesplazar: NSObject {
    static let compartido = MedidorDesplazar()
    /// En qué pantalla se está. Lo pone el coordinador.
    var pantalla = "inicio"
    private var enlace: CADisplayLink?
    private var previo: (sello: Double, duracion: Double)?
    private var total = 0.0
    private var retraso = 0.0
    private var peor = 0.0
    private var fin: DispatchWorkItem?

    func empezar() {
        guard enlace == nil else { return }
        let e = CADisplayLink(target: self, selector: #selector(tic(_:)))
        e.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
        e.isPaused = true
        e.add(to: .main, forMode: .common)
        enlace = e
        let actividades = CFRunLoopActivity.entry.rawValue | CFRunLoopActivity.exit.rawValue
        let o = CFRunLoopObserverCreateWithHandler(nil, actividades, true, 0) { [weak self] _, a in
            MainActor.assumeIsolated { if a == .entry { self?.entra() } else { self?.sale() } }
        }
        CFRunLoopAddObserver(CFRunLoopGetMain(), o, CFRunLoopMode(RunLoop.Mode.tracking.rawValue as CFString))
    }

    private func entra() {
        fin?.cancel()
        fin = nil
        if enlace?.isPaused == true { previo = nil; enlace?.isPaused = false }
    }

    // El modo entra y sale varias veces en un mismo gesto: se cierra cuando lleva un rato fuera.
    private func sale() {
        fin?.cancel()
        let w = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { self?.cerrar() } }
        fin = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12, execute: w)
    }

    @objc private func tic(_ e: CADisplayLink) {
        // Fuera del seguimiento no hay nada moviéndose que pueda llegar tarde.
        guard fin == nil else { previo = nil; return }
        if let p = previo {
            let dt = e.timestamp - p.sello
            total += dt
            let tarde = dt - p.duracion
            if tarde > p.duracion * 0.5 { retraso += tarde; peor = max(peor, dt) }
        }
        previo = (e.timestamp, max(e.targetTimestamp - e.timestamp, 1.0 / 120))
    }

    private func cerrar() {
        fin = nil
        enlace?.isPaused = true
        previo = nil
        defer { total = 0; retraso = 0; peor = 0 }
        guard total > 0.25 else { return }
        Medidas.anotar("desplazar \(pantalla): tirones por segundo", ms: retraso / total * 1000)
        if peor > 0 { Medidas.anotar("desplazar \(pantalla): peor fotograma", ms: peor * 1000) }
    }
}

// Cuántas veces se vuelve a mirar cada pantalla. Solo cuenta en el recorrido del simulador.
@MainActor
enum Repintes {
    static var activo = false
    private static var veces: [String: Int] = [:]

    static func nota(_ pantalla: String) { if activo { veces[pantalla, default: 0] += 1 } }

    static func volcar(_ momento: String) -> String {
        defer { veces = [:] }
        return veces.sorted { $0.value > $1.value }.map { "REPINTE|\(momento)|\($0.key)|\($0.value)" }.joined(separator: "\n")
    }
}
