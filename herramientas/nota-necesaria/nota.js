// Qué nota hace falta en lo que queda. calcularNota es solo cuentas (la prueba pruebas/nota-necesaria.mjs); debajo, la página.
//   partes: [{ peso, nota, minimo }], con nota null si aún no se tiene y minimo null si no se pide. objetivo: la nota final.
// Si los pesos no llegan a 100, lo que falta cuenta como una parte más sin nota. Si se pasan, se reparte en proporción.
function calcularNota(partes, objetivo) {
    const util = partes.map((p, i) => ({ ...p, i, minimo: p.minimo || 0 })).filter(p => p.peso > 0);
    const suma = util.reduce((t, p) => t + p.peso, 0);
    if (!suma) return { estado: 'vacio', suma: 0 };
    const falta = 100 - suma > .5 ? 100 - suma : 0;
    const total = suma + falta;
    const hechas = util.filter(p => p.nota !== null), quedan = util.filter(p => p.nota === null);
    if (falta) quedan.push({ i: -1, peso: falta, nota: null, minimo: 0 });
    const puntos = hechas.reduce((t, p) => t + p.peso * p.nota, 0);
    const pesoQueda = quedan.reduce((t, p) => t + p.peso, 0);
    const sinMinimo = hechas.filter(p => p.nota < p.minimo).map(p => p.i);
    const r = { suma, falta, pesoQueda: pesoQueda / total * 100, sinMinimo, asegurada: puntos / total, maxima: (puntos + 10 * pesoQueda) / total };
    if (!quedan.length) return { ...r, estado: 'final', final: puntos / total, llega: puntos / total >= objetivo - 1e-9 };
    const hacen = objetivo * total - puntos;
    if (hacen > 10 * pesoQueda + 1e-7) return { ...r, estado: 'imposible' };
    // La misma nota en todo lo que queda. Donde el mínimo pide más, esa parte se queda en su mínimo y baja lo del resto.
    let enMinimo = new Set(), x = 0;
    for (; ;) {
        const libres = quedan.filter(p => !enMinimo.has(p));
        const pesoLibre = libres.reduce((t, p) => t + p.peso, 0);
        const resto = hacen - [...enMinimo].reduce((t, p) => t + p.peso * p.minimo, 0);
        x = pesoLibre ? Math.max(0, resto / pesoLibre) : 0;
        const nuevos = libres.filter(p => p.minimo > x + 1e-9);
        if (!nuevos.length) break;
        nuevos.forEach(p => enMinimo.add(p));
    }
    // Hacia arriba: con 4,166 hace falta un 4,17, no un 4,16.
    const arriba = n => Math.max(0, Math.ceil(n * 100 - 1e-6) / 100);
    const necesita = quedan.map(p => ({ i: p.i, peso: p.peso, nota: arriba(Math.max(x, p.minimo)), porMinimo: enMinimo.has(p) }));
    const estado = hacen <= 1e-9 ? (enMinimo.size ? 'minimos' : 'hecho') : 'necesita';
    return { ...r, estado, nota: Math.max(...necesita.map(p => p.nota)), necesita };
}

function numeroNota(texto) {
    const t = String(texto).trim().replace(',', '.').replace(/\s*%$/, '');
    if (!t) return null;
    return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
}

if (typeof document !== 'undefined') (() => {
    const CLAVE = 'bitacora-nota-necesaria';
    const EJEMPLO = { objetivo: '5', partes: [['primer parcial', '25', '4,5', ''], ['trabajo', '15', '7', ''], ['examen final', '60', '', '4']] };
    const $ = id => document.getElementById(id);
    const lista = $('partes'), molde = $('molde');
    const es = n => (Math.round(n * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 });
    const nodo = (tag, texto, clase) => { const e = document.createElement(tag); if (texto) e.textContent = texto; if (clase) e.className = clase; return e; };
    let cuenta = 0;

    function anadir(valores = ['', '', '', ''], enfocar) {
        const li = molde.content.firstElementChild.cloneNode(true), n = ++cuenta;
        li.querySelectorAll('input').forEach((c, i) => { c.id = `p${n}-${c.name}`; c.value = valores[i] || ''; c.previousElementSibling.htmlFor = c.id; });
        li.querySelector('button').onclick = () => {
            const otro = li.nextElementSibling || li.previousElementSibling;
            li.remove();
            pintar();
            (otro?.querySelector('input') || $('anadir')).focus();
        };
        lista.append(li);
        if (enfocar) li.querySelector('input').focus();
    }
    const leer = () => ({ objetivo: $('objetivo').value, partes: [...lista.children].map(li => [...li.querySelectorAll('input')].map(c => c.value)) });
    function cargar(d) {
        $('objetivo').value = d.objetivo;
        lista.replaceChildren();
        d.partes.forEach(p => anadir(p));
        pintar();
    }

    function pintar() {
        const datos = leer();
        let mal = '';
        const revisa = (campo, max) => {
            const v = numeroNota(campo.value), ok = v === null || (v >= 0 && v <= max);
            campo.toggleAttribute('aria-invalid', !ok);
            if (!ok) { campo.setAttribute('aria-invalid', 'true'); mal ||= max === 100 ? 'Los pesos van de 0 a 100.' : 'Las notas van de 0 a 10.'; }
            return ok ? v : null;
        };
        const objetivo = revisa($('objetivo'), 10);
        const partes = [...lista.children].map((li, i) => {
            const [nombre, peso, nota, minimo] = li.querySelectorAll('input');
            const nom = nombre.value.trim() || `parte ${i + 1}`;
            li.querySelector('button').setAttribute('aria-label', `quitar ${nom}.`);
            return { nombre: nom, peso: revisa(peso, 100) || 0, nota: revisa(nota, 10), minimo: revisa(minimo, 10) };
        });
        const nombre = i => i < 0 ? 'lo que no has puesto' : partes[i].nombre;
        const meta = objetivo === null ? 5 : objetivo;
        const r = calcularNota(partes, meta);
        const lineas = [];
        let cifra = '', frase = '';
        if (mal) frase = mal;
        else if (r.estado === 'vacio') frase = 'Pon cuánto pesa cada parte y sale aquí.';
        else if (r.estado === 'final') {
            cifra = es(r.final);
            frase = r.llega ? `Es tu nota final. Llegas al ${es(meta)}.` : `Es tu nota final. No llega al ${es(meta)}.`;
        } else if (r.estado === 'imposible') {
            cifra = 'ya no llega.';
            frase = `Con un 10 en todo lo que queda, acabarías con un ${es(Math.floor(r.maxima * 100 + 1e-6) / 100)}. Para el ${es(meta)} haría falta otra convocatoria o subir algo de lo ya hecho.`;
        } else if (r.estado === 'hecho') {
            cifra = 'ya lo tienes.';
            frase = `Aunque saques un 0 en lo que queda, acabas con un ${es(Math.floor(r.asegurada * 100 + 1e-6) / 100)}.`;
        } else {
            const una = r.necesita.length === 1, p = r.necesita[0];
            cifra = es(r.nota);
            if (r.estado === 'minimos') frase = una ? `Por media ya llegas al ${es(meta)}: solo te hace falta el mínimo en ${nombre(p.i)}.` : `Por media ya llegas al ${es(meta)}: solo te hacen falta los mínimos.`;
            else if (una) frase = `Es lo que necesitas en ${nombre(p.i)} (${es(p.peso)} %) para acabar con un ${es(meta)}${p.porMinimo ? ', porque se pide ese mínimo' : ''}.`;
            else frase = r.necesita.some(x => x.nota !== r.nota) ? `Es lo más que necesitas sacar en lo que queda para acabar con un ${es(meta)}. Por partes:` : `Es lo que necesitas en cada parte que queda para acabar con un ${es(meta)}. Si en una sacas más, en otra te vale con menos.`;
            if (!una) r.necesita.forEach(x => lineas.push([`${nombre(x.i)}, ${es(x.peso)} %`, es(x.nota) + (x.porMinimo ? ', el mínimo' : '')]));
        }
        $('cifra').textContent = cifra;
        $('cifra').hidden = !cifra;
        $('frase').textContent = frase;
        $('por-partes').replaceChildren(...lineas.map(([a, b]) => { const li = nodo('li'); li.append(nodo('span', a), nodo('b', b)); return li; }));

        const avisos = [];
        if (!mal && r.suma) {
            if (r.sinMinimo.length) avisos.push(`En ${r.sinMinimo.map(nombre).join(' y ')} no llegas al mínimo: aunque la media dé, normalmente hay que recuperarlo.`);
            if (r.falta) avisos.push(`Los pesos suman ${es(r.suma)} %. El ${es(r.falta)} % que falta cuenta como algo que aún no tiene nota.`);
            else if (r.suma > 100.5) avisos.push(`Los pesos suman ${es(r.suma)} %, más de 100: se reparten en proporción. Revísalos con la guía docente.`);
        }
        $('avisos').replaceChildren(...avisos.map(a => nodo('p', a)));

        const metas = !mal && r.suma && r.estado !== 'final' ? [5, 6, 7, 8, 9, 10] : [];
        $('tabla').hidden = !metas.length;
        $('metas').replaceChildren(...metas.map(m => {
            const q = calcularNota(partes, m), tr = nodo('tr');
            tr.append(nodo('td', `un ${m}`), nodo('td', q.estado === 'imposible' ? 'no llega' : q.estado === 'hecho' ? 'ya lo tienes' : q.estado === 'minimos' ? 'solo los mínimos' : es(q.nota)));
            return tr;
        }));
        try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch (e) { /* sin almacenamiento */ }
    }

    $('calculadora').addEventListener('input', pintar);
    $('calculadora').addEventListener('submit', e => e.preventDefault());
    $('anadir').onclick = () => { anadir(undefined, true); pintar(); };
    $('vaciar').onclick = () => { cargar({ objetivo: '5', partes: [['', '', '', ''], ['', '', '', '']] }); $('ejemplo').hidden = true; lista.querySelector('input').focus(); };
    let guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { /* sin almacenamiento */ }
    const vale = Array.isArray(guardado?.partes) && guardado.partes.every(Array.isArray);
    $('ejemplo').hidden = vale && JSON.stringify(guardado) !== JSON.stringify(EJEMPLO);
    cargar(vale ? guardado : EJEMPLO);
})();
