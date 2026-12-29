// ============================================================
//  EL ANUARIO. Un año contado con lo que ya hay en Bitácora, en un PDF de cuartilla (A5). Antes se elige qué entra, grupo a
//  grupo y cosa a cosa; el dinero y las notas empiezan apagados. Se hace entero en el dispositivo: nada sale de él.
//  anuarioDatos(año) solo lee; el PDF se compone página a página para no congelar la pantalla con un año muy lleno.
// ============================================================
let anuario = null;
const ANU_APAGADOS = ['dinero', 'notas'];
const ANU_VER = 60;

function openAnuario() {
    const hoy = todayISO(), y = Number(hoy.slice(0, 4));
    anuario = { anio: Number(hoy.slice(5, 7)) <= 2 ? y - 1 : y, quitados: new Set(ANU_APAGADOS.map(c => 'grupo:' + c)), abiertos: new Set(), ver: {}, pdf: null, haciendo: '' };
    openSheet({ mode: 'detalle', onClosed: () => { anuario = null; }, content: '<div class="modal-title">el anuario.</div><div id="anuario"></div>' });
    pintarAnuario();
}

const anuDia = iso => fechaEs(iso, { day: 'numeric', month: 'short' }).replace('.', '');
const anuVeces = n => `${n} ${n === 1 ? 'vez' : 'veces'}`;
const anuCuenta = (n, uno, varios) => `${n.toLocaleString('es-ES')} ${n === 1 ? uno : varios}`;
const anuNota = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
// Sin etiquetas ni entidades, y con los saltos de línea que tenía.
function anuTextoNota(html) {
    const d = new DOMParser().parseFromString(String(html || '').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '$&\n'), 'text/html');
    return (d.body.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Los grupos del año, solo los que tienen algo: { clave, titulo, resumen, items: [{ id, texto, meta, ... }] }.
function anuarioDatos(anio) {
    const del = f => String(f || '').slice(0, 4) === String(anio), ini = `${anio}-01-01`, fin = `${anio}-12-31`, hoy = todayISO(), grupos = [];
    const poner = (clave, titulo, resumen, items, extra) => { if (items.length || extra?.cifra) grupos.push({ clave, titulo, resumen, items, ...extra }); };
    const mios = entries.filter(e => !esEjemplo(e) && !isCalendarLogEntry(e));

    const planes = [];
    mios.filter(e => e.type === 'event' && e.date && !e.linkedItemId && !e.mutedInAgenda).forEach(e => {
        if (!e.repite) { if (del(e.date) && e.date <= hoy) planes.push({ id: e.id, texto: e.title || 'sin título', dia: e.date }); return; }
        // Lo que se repite sale una vez al mes con su cuenta: un coro semanal llenaba el año entero.
        const meses = {};
        repiteEntre(e, ini > e.date ? ini : e.date, fin < hoy ? fin : hoy).filter(o => del(o.date)).forEach(o => (meses[o.date.slice(0, 7)] = meses[o.date.slice(0, 7)] || []).push(o.date));
        Object.values(meses).forEach(l => planes.push({ id: e.id, texto: e.title || 'sin título', dia: l[0], veces: l.length }));
    });
    planes.sort((a, b) => a.dia.localeCompare(b.dia));
    const total = planes.reduce((t, p) => t + (p.veces || 1), 0);
    poner('planes', 'mes a mes.', anuCuenta(total, 'plan', 'planes'), planes.map(p => ({ ...p, meta: anuDia(p.dia) + (p.veces > 1 ? `, ${anuVeces(p.veces)} en el mes` : '') })), { cifra: total });

    poner('viajes', 'los viajes.', '', mios.filter(e => e.type === 'travel' && e.startDate && e.startDate <= hoy && (del(e.startDate) || del(e.endDate))).sort((a, b) => a.startDate.localeCompare(b.startDate)).map(t => ({
        id: t.id, dia: t.startDate, texto: t.title || t.destination || 'viaje', meta: formatTravelRange(t.startDate, t.endDate),
        detalle: [t.destination && t.destination !== t.title ? t.destination : '', t.companions ? `con ${t.companions}` : '', (t.places || []).filter(p => p.visitado).map(p => p.nombre).filter(Boolean).join(', ')].filter(Boolean),
    })));

    const OCIO = { book: 'libros.', movie: 'películas.', series: 'series.', game: 'videojuegos.' };
    const fechaOcio = e => e.endDate || (e.type === 'movie' ? e.date : '');
    poner('ocio', 'lo que leíste, viste y jugaste.', '', mios.filter(e => OCIO[e.type] && del(fechaOcio(e)) && fechaOcio(e) <= hoy)
        .sort((a, b) => Object.keys(OCIO).indexOf(a.type) - Object.keys(OCIO).indexOf(b.type) || fechaOcio(a).localeCompare(fechaOcio(b)))
        .map(e => { const n = notaOcio(e); return { id: e.id, dia: fechaOcio(e), nota: n, texto: e.title || 'sin título', seccion: OCIO[e.type], meta: [anuDia(fechaOcio(e)), n ? `${String(n).replace('.', ',')} de 5` : ''].filter(Boolean).join(', '), detalle: [e.author].filter(Boolean), nota: n }; }));

    const islas = grupos.filter(g => g.clave === 'viajes' || g.clave === 'ocio').reduce((t, g) => t + g.items.length, 0);
    if (islas > 2) poner('carta', 'la carta náutica.', 'cada viaje, libro, película, serie y juego, una isla', [], { cifra: islas, soloCifra: true });

    const dias = Object.entries(dailyEffort || {}).filter(([d, v]) => del(d) && v);
    poner('esfuerzo', 'tus días, del 1 al 5.', anuCuenta(dias.length, 'día valorado', 'días valorados'), [], { cifra: dias.length, dias: Object.fromEntries(dias) });

    poner('rutinas', 'las rutinas.', '', habits.filter(h => !esEjemplo(h)).map(h => {
        const l = Object.keys(h.completadas || {}).filter(d => del(d) && h.completadas[d]);
        return { id: h.id, texto: h.texto || 'rutina', dias: l.length, meta: anuCuenta(l.length, 'día', 'días') };
    }).filter(h => h.dias).sort((a, b) => b.dias - a.dias));

    const tareas = entries.filter(e => /^(planner_done_|recurring_done_)/.test(e.id || '') && del(e.date) && !esEjemplo(e)).length;
    poner('tareas', 'tareas hechas.', '', [], { cifra: tareas, soloCifra: true });

    poner('estudios', 'los estudios.', '', (studies?.subjects || []).filter(s => !esEjemplo(s)).flatMap(s => [
        ...(s.exams || []).filter(x => del(x.date) && anuNota(x.grade) != null).map(x => ({ x, s, tipo: 'examen' })),
        ...(s.assignments || []).filter(x => del(x.date) && (x.done || anuNota(x.grade) != null)).map(x => ({ x, s, tipo: 'trabajo' })),
    ]).sort((a, b) => a.x.date.localeCompare(b.x.date)).map(({ x, s, tipo }) => ({ id: x.id, texto: `${s.name || 'asignatura'}: ${x.title || tipo}`, meta: anuDia(x.date), valor: anuNota(x.grade) == null ? '' : String(x.grade).replace('.', ',') })));

    let ingresos = 0, gastos = 0; const por = {};
    (financePro?.transactions || []).filter(t => del(t.date) && !financeProNeutro(t) && !t.transfer && !esEjemplo(t)).forEach(t => {
        const n = Number(t.amount) || 0;
        if (t.type === 'income') ingresos += n;
        else if (t.type === 'expense') { gastos += n; por[t.categoryId || ''] = (por[t.categoryId || ''] || 0) + n; }
    });
    const nombreCat = id => (financePro?.categories || []).find(c => c.id === id)?.name || 'sin categoría';
    if (ingresos || gastos) poner('dinero', 'el dinero.', '', [
        { id: 'din_ing', texto: 'ingresos', meta: financeMoney(ingresos), importe: ingresos }, { id: 'din_gas', texto: 'gastos', meta: financeMoney(gastos), importe: gastos },
        ...Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, n]) => ({ id: 'din_' + id, texto: nombreCat(id), meta: financeMoney(n), importe: n, categoria: true }))]);

    poner('notas', 'las notas.', '', notes.filter(n => del(n.date) && !cartaCerrada(n) && !esEjemplo(n)).map(n => ({ n, cuerpo: anuTextoNota(n.content) })).filter(({ n, cuerpo }) => n.title || cuerpo)
        .sort((a, b) => String(a.n.date).localeCompare(String(b.n.date))).map(({ n, cuerpo }) => ({ id: n.id, texto: n.title || cuerpo.split('\n')[0].slice(0, 70), meta: anuDia(String(n.date).slice(0, 10)), cuerpo, titulo: !!n.title })));
    return grupos;
}

function anuElegidos(grupos) {
    const q = anuario.quitados;
    return grupos.filter(g => !q.has('grupo:' + g.clave)).map(g => {
        const items = g.items.filter(i => !q.has('item:' + i.id));
        return { ...g, items, cifra: g.clave === 'planes' ? items.reduce((t, i) => t + (i.veces || 1), 0) : g.cifra };
    }).filter(g => g.items.length || (g.cifra && !g.items.length && g.clave !== 'planes'));
}

// ---------- la carta náutica ----------
// La forma de cada isla sale de su título: el mismo libro dibuja siempre la misma, en este año y en cualquier otro.
function anuAzar(semilla) {
    let h = 2166136261;
    for (const c of String(semilla).trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function anuIsla(titulo, radio) {
    const r = anuAzar(titulo), ondas = [2, 3, 4, 5, 7, 11].map(k => ({ k, a: r() * .42 / Math.sqrt(k), f: r() * Math.PI * 2 })), chata = .62 + r() * .3, giro = r() * Math.PI, n = 64;
    const crudo = Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2, d = 1 + ondas.reduce((s, o) => s + o.a * Math.sin(o.k * t + o.f), 0), x = Math.cos(t) * d, y = Math.sin(t) * d * chata; return [x * Math.cos(giro) - y * Math.sin(giro), x * Math.sin(giro) + y * Math.cos(giro)]; });
    const lejos = Math.max(...crudo.map(([x, y]) => Math.hypot(x, y)));
    return crudo.map(([x, y]) => [x / lejos * radio, y / lejos * radio]);
}
const ANU_ISLAS = 15;
function anuCarta(grupos) {
    return grupos.filter(g => g.clave === 'viajes' || g.clave === 'ocio').flatMap(g => g.items.map(i => ({ texto: i.texto, dia: i.dia, tipo: g.clave === 'viajes' ? 'viaje' : i.seccion.replace('.', '').replace(/s$/, ''), radio: g.clave === 'viajes' ? 10 : i.nota ? 5 + i.nota * .8 : 7 }))).sort((a, b) => a.dia.localeCompare(b.dia));
}
// Tres por fila, de ida y vuelta, para que la ruta del año se siga con el dedo.
function anuSitios(islas, x, y, ancho, alto) {
    const filas = Math.ceil(islas.length / 3), paso = Math.min(alto / Math.max(filas, 1), 40);
    return islas.map((s, i) => { const f = Math.floor(i / 3), c = f % 2 ? 2 - i % 3 : i % 3, r = anuAzar(s.texto + s.dia); return { ...s, x: x + ancho / 6 * (c * 2 + 1) + (r() - .5) * 7, y: y + paso * f + 12 + r() * 4 }; });
}

// ---------- elegir ----------
function pintarAnuario() {
    const c = document.getElementById('anuario');
    if (!c || !anuario) return;
    const grupos = anuario.grupos = anuarioDatos(anuario.anio), q = anuario.quitados, este = Number(todayISO().slice(0, 4));
    const puesto = document.activeElement?.closest?.('#anuario') && document.activeElement.dataset.foco;
    const lista = g => {
        const vistos = new Set(), unicos = g.items.filter(i => !vistos.has(i.id) && vistos.add(i.id)), ver = unicos.slice(0, anuario.ver[g.clave] || ANU_VER);
        return `<div class="anu-items">${ver.map(i => `<label class="minimos-fila"><input type="checkbox" class="planner-item-check" data-foco="i${escapeHtml(i.id)}" ${q.has('item:' + i.id) ? '' : 'checked'} onchange="anuAlternar('item:${jsAttr(i.id)}')"><span>${escapeHtml(i.texto)} <small>${escapeHtml(i.meta || '')}</small></span></label>`).join('')}
            ${ver.length < unicos.length ? `<button type="button" class="pl-enlace irte-mas" onclick="anuario.ver['${g.clave}']=${ver.length + 200};pintarAnuario()">ver más, quedan ${unicos.length - ver.length}.</button>` : ''}</div>`;
    };
    c.innerHTML = `
        <div class="tumes-mes">
            <button class="m-mini" data-foco="antes" onclick="anuMover(-1)" aria-label="Año anterior"><i class='ico ico-izq' aria-hidden="true"></i></button><b aria-live="polite">${anuario.anio}.</b>
            <button class="m-mini" data-foco="despues" onclick="anuMover(1)" ${anuario.anio >= este ? 'disabled' : ''} aria-label="Año siguiente"><i class='ico ico-der' aria-hidden="true"></i></button>
        </div>
        ${grupos.length ? `<p class="cabe-linea">Tu año en un PDF, con lo que ya tienes apuntado. Elige qué entra; se hace en tu dispositivo.</p>
        ${grupos.map(g => { const fuera = q.has('grupo:' + g.clave), abierto = anuario.abiertos.has(g.clave); return `<div class="anu-grupo">
            <label class="minimos-fila"><input type="checkbox" class="planner-item-check" data-foco="g${g.clave}" ${fuera ? '' : 'checked'} onchange="anuAlternar('grupo:${g.clave}')"><span><b>${g.titulo}</b> <small>${g.resumen || (g.soloCifra ? g.cifra.toLocaleString('es-ES') : g.clave === 'dinero' ? 'por categorías' : g.items.length)}</small></span></label>
            ${!fuera && g.items.length ? `<button type="button" class="pl-enlace" data-foco="a${g.clave}" aria-expanded="${abierto}" aria-label="${abierto ? 'Cerrar' : 'Elegir'}: ${g.titulo}" onclick="anuAbrir('${g.clave}')">${abierto ? 'cerrar.' : 'elegir.'}</button>` : ''}
            ${!fuera && abierto ? lista(g) : ''}</div>`; }).join('')}
        <div class="anu-pie" id="anu-pie">${renderAnuPie()}</div>` : `<div class="vista-vacio"><b>${anuario.anio} está en blanco.</b>No hay nada apuntado de ese año, así que no hay anuario que hacer.</div>`}`;
    if (puesto) [...c.querySelectorAll('[data-foco]')].find(x => x.dataset.foco === puesto)?.focus({ preventScroll: true });
}
function renderAnuPie() {
    if (anuario.haciendo) return `<p class="cabe-linea" role="status">${anuario.haciendo}</p>`;
    if (!anuario.pdf) return `<button class="btn-modal-primary" onclick="hacerAnuario()" ${anuElegidos(anuario.grupos).length ? '' : 'disabled'}>hacer el pdf.</button>`;
    const comparte = anuario.puede;
    return `<p class="cabe-linea" role="status">Hecho: ${anuCuenta(anuario.paginas, 'página', 'páginas')}, ${(anuario.pdf.size / 1048576).toFixed(1).replace('.', ',')} MB.</p>
        <button class="btn-modal-primary" onclick="${comparte ? 'compartirAnuario()' : 'guardarAnuario()'}">${comparte ? 'compartir.' : 'guardar.'}</button>${comparte ? '<button class="btn-secondary" style="margin-top:8px" onclick="guardarAnuario()">guardar.</button>' : ''}`;
}
const anuPintarPie = () => { const p = document.getElementById('anu-pie'); if (p && anuario) p.innerHTML = renderAnuPie(); };
// Un cambio deja viejo el PDF hecho, y corta el que se esté haciendo.
function anuCambio() { anuario.pdf = null; anuario.haciendo = ''; anuario.turno = (anuario.turno || 0) + 1; pintarAnuario(); }
function anuAlternar(k) { const q = anuario.quitados; if (!q.delete(k)) q.add(k); anuCambio(); }
function anuMover(n) { anuario.anio += n; anuario.ver = {}; anuCambio(); }
function anuAbrir(k) { if (!anuario.abiertos.delete(k)) anuario.abiertos.add(k); pintarAnuario(); }

// ---------- el PDF ----------
const ANU = { ancho: 148, alto: 210, x: 17, arriba: 20, abajo: 188, tinta: [22, 21, 20], suave: [105, 101, 95], raya: [214, 210, 203], acento: [62, 92, 148] };

async function anuFuente(doc) {
    try {
        for (const [archivo, estilo] of [['Regular', 'normal'], ['SemiBold', 'bold'], ['ExtraBold', 'black']]) {
            const r = await fetch(`css/fuentes/Poppins-${archivo}.ttf?v=${VERSION_JS}`);
            if (!r.ok) throw new Error('sin fuente');
            const b = new Uint8Array(await r.arrayBuffer());
            let s = '';
            for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
            doc.addFileToVFS(`Poppins-${archivo}.ttf`, btoa(s));
            doc.addFont(`Poppins-${archivo}.ttf`, 'Poppins', estilo);
        }
        return 'Poppins';
    } catch (e) { return 'helvetica'; } // sin red y sin haberla bajado nunca: sale igual, con la letra de serie del PDF
}

// Escribe con la fuente del PDF y, lo que la fuente no tiene (emojis, otros alfabetos), como imagen dibujada con las del
// sistema. Sin esto, un emoji salía como un hueco o como símbolos sin sentido.
function anuPluma(doc, fuente) {
    const partir = new Intl.Segmenter('es', { granularity: 'grapheme' }), anchos = new Map(), dibujos = new Map(), WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
    let peso = 'normal', cuerpo = 10, color = ANU.tinta, meta = null;
    const letra = (p, c, col = ANU.tinta) => { peso = p; cuerpo = c; color = col; doc.setFont(fuente, fuente === 'helvetica' && p === 'black' ? 'bold' : p); doc.setFontSize(c); doc.setTextColor(...col); meta = doc.getFont().metadata; };
    const tiene = g => [...g].every(ch => { const n = ch.codePointAt(0); return fuente === 'helvetica' ? (n >= 32 && n < 127) || (n >= 160 && n < 256) || WIN.includes(ch) : n < 65536 && meta.characterToGlyph(n) > 0; });
    const trozos = t => { const r = []; for (const { segment } of partir.segment(t)) { const ok = tiene(segment), u = r.at(-1); if (u && u.ok && ok) u.t += segment; else r.push({ t: segment, ok }); } return r; };
    const dibujo = g => {
        const k = `${g}|${color}|${peso}`;
        if (dibujos.has(k)) return dibujos.get(k);
        const px = 72, c = document.createElement('canvas'), x = c.getContext('2d'), f = `${peso === 'normal' ? 400 : 700} ${px}px Poppins, system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        x.font = f;
        const w = Math.max(1, Math.ceil(x.measureText(g).width));
        c.width = w; c.height = Math.ceil(px * 1.4);
        x.font = f; x.fillStyle = `rgb(${color})`; x.textBaseline = 'alphabetic'; x.fillText(g, 0, px * 1.05);
        const d = { url: c.toDataURL('image/png'), w: w / px, alias: 'g' + dibujos.size };
        dibujos.set(k, d);
        return d;
    };
    const mm = 25.4 / 72;
    const ancho = t => {
        const k = `${peso}${cuerpo}|${t}`;
        if (anchos.has(k)) return anchos.get(k);
        const w = trozos(t).reduce((s, p) => s + (p.ok ? doc.getTextWidth(p.t) : dibujo(p.t).w * cuerpo * mm), 0);
        if (anchos.size > 20000) anchos.clear();
        anchos.set(k, w);
        return w;
    };
    const texto = (t, x, y) => trozos(t).forEach(p => {
        if (p.ok) { doc.text(p.t, x, y); x += doc.getTextWidth(p.t); return; }
        const d = dibujo(p.t), h = cuerpo * mm;
        doc.addImage(d.url, 'PNG', x, y - h * 1.05, d.w * h, h * 1.4, d.alias, 'FAST');
        x += d.w * h;
    });
    // Renglones que caben en `max`; una palabra más larga que el renglón (una dirección web) se parte.
    const lineas = (t, max) => {
        const r = [];
        String(t).replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u200b\u2028\u2029\ufeff]/g, ' ').split('\n').forEach(parrafo => {
            let l = '';
            const espacio = ancho('a a') - ancho('aa'); let largo = 0;
            parrafo.split(/ +/).forEach(pal => {
                let w = ancho(pal);
                if (l && largo + espacio + w <= max) { l += ' ' + pal; largo += espacio + w; return; }
                if (l) { r.push(l); l = ''; largo = 0; }
                if (w > max) for (const { segment } of partir.segment(pal)) { const s = ancho(segment); if (l && largo + s > max) { r.push(l); l = ''; largo = 0; } l += segment; largo += s; }
                else { l = pal; largo = w; }
            });
            r.push(l);
        });
        return r;
    };
    return { letra, ancho, texto, lineas };
}

async function componerAnuario(anio, grupos, nombre, avance) {
    await cargarJsPDF();
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a5', compress: true }), A = ANU, W = A.ancho - A.x * 2;
    const p = anuPluma(doc, await anuFuente(doc)), hoy = todayISO();
    doc.setProperties({ title: `${anio}, el anuario`, creator: 'Bitácora' });
    doc.setLanguage('es-ES');
    let y = A.arriba, pagina = 1;
    const nueva = async () => { doc.addPage(); pagina++; y = A.arriba; await avance(pagina); };
    const cabe = async h => { if (y + h > A.abajo) await nueva(); };
    const raya = (yy, c = A.raya) => { doc.setDrawColor(...c); doc.setLineWidth(.2); doc.line(A.x, yy, A.x + W, yy); };
    let trasTitular = false;
    const titular = async t => { await nueva(); p.letra('black', 24); for (const l of p.lineas(t, W)) { p.texto(l, A.x, y + 7); y += 10; } y += 9; trasTitular = true; };
    const seccion = async t => { await cabe(24); if (y > A.arriba + 1 && !trasTitular) y += 6; trasTitular = false; p.letra('bold', 12); p.texto(t, A.x, y + 4); y += 7; raya(y); y += 3; };
    // Un renglón con su dato a la derecha y, si hay, detalles debajo. No se separa de su primera línea al cambiar de página.
    const fila = async (texto, dato, detalles = []) => {
        p.letra('normal', 8.5, A.suave); const wd = dato ? p.ancho(dato) : 0, aparte = wd > W * .45;
        p.letra('normal', 10); const ls = p.lineas(texto, W - (wd && !aparte ? wd + 5 : 0));
        await cabe(Math.min(ls.length, 3) * 5 + (detalles.length ? 4.5 : 0));
        for (const [i, l] of ls.entries()) {
            await cabe(5);
            p.letra('normal', 10); p.texto(l, A.x, y + 3.6);
            if (!i && wd && !aparte) { p.letra('normal', 8.5, A.suave); p.texto(dato, A.x + W - wd, y + 3.6); }
            y += 5;
        }
        for (const d of aparte ? [dato, ...detalles] : detalles) { p.letra('normal', 8.5, A.suave); for (const l of p.lineas(d, W)) { await cabe(4.4); p.letra('normal', 8.5, A.suave); p.texto(l, A.x, y + 3); y += 4.4; } }
        y += 1.6;
    };

    // Portada.
    doc.setFillColor(...A.tinta); doc.rect(0, 0, A.ancho, A.alto, 'F');
    p.letra('bold', 12, [255, 255, 255]); p.texto('bitácora.', A.x, 26);
    p.letra('black', 86, [255, 255, 255]); p.texto(String(anio), A.x - 2, 122);
    p.letra('normal', 13, [205, 202, 196]);
    let yp = 136;
    p.lineas(nombre ? `el año de ${nombre}.` : 'un año, en una libreta.', W).slice(0, 3).forEach(l => { p.texto(l, A.x, yp); yp += 7; });
    if (hoy < `${anio}-12-31`) { p.letra('normal', 9, [160, 157, 151]); p.texto(`hasta el ${fechaEs(hoy, { day: 'numeric', month: 'long' })}.`, A.x, 192); }

    // El año en cifras.
    const de = c => grupos.find(g => g.clave === c), n = c => de(c)?.items.length || 0, cifras = [];
    if (de('planes')) cifras.push([de('planes').cifra, 'plan.', 'planes.']);
    if (n('viajes')) cifras.push([n('viajes'), 'viaje.', 'viajes.']);
    [['libros.', 'libro.'], ['películas.', 'película.'], ['series.', 'serie.'], ['videojuegos.', 'videojuego.']].forEach(([v, u]) => { const k = (de('ocio')?.items || []).filter(i => i.seccion === v).length; if (k) cifras.push([k, u, v]); });
    if (de('tareas')) cifras.push([de('tareas').cifra, 'tarea hecha.', 'tareas hechas.']);
    if (n('estudios')) cifras.push([n('estudios'), 'examen o trabajo.', 'exámenes y trabajos.']);
    if (n('notas')) cifras.push([n('notas'), 'nota.', 'notas.']);
    if (cifras.length) {
        await titular('el año en cifras.');
        for (const [k, u, v] of cifras) {
            await cabe(16);
            p.letra('black', 26, A.acento); const t = k.toLocaleString('es-ES'); p.texto(t, A.x, y + 9); const wt = p.ancho(t);
            p.letra('bold', 12); p.texto(k === 1 ? u : v, A.x + wt + 4, y + 9);
            y += 14.5;
        }
    }

    const planes = de('planes');
    if (planes) {
        await titular(planes.titulo);
        let mes = '';
        for (const i of planes.items) {
            if (i.dia.slice(0, 7) !== mes) {
                mes = i.dia.slice(0, 7);
                const m = planes.items.filter(x => x.dia.startsWith(mes)).reduce((t, x) => t + (x.veces || 1), 0);
                await seccion(`${fechaEs(i.dia, { month: 'long' })}, ${m}.`);
            }
            await fila(i.texto, i.veces > 1 ? anuVeces(i.veces) : fechaEs(i.dia, { weekday: 'short', day: 'numeric' }).replace(/[,.]/g, ''));
        }
    }
    const dias = de('esfuerzo');
    if (dias) {
        await titular(dias.titulo);
        const x0 = A.x + 12, paso = (W - 12) / 31;
        for (let m = 1; m <= 12; m++) {
            const mm = String(m).padStart(2, '0'), cuantos = new Date(anio, m, 0).getDate();
            p.letra('normal', 8, A.suave); p.texto(fechaEs(`${anio}-${mm}-15`, { month: 'short' }).replace('.', ''), A.x, y + 1);
            for (let d = 1; d <= cuantos; d++) {
                const v = Math.min(5, dias.dias[`${anio}-${mm}-${String(d).padStart(2, '0')}`] || 0), r = v ? .35 + v * .2 : .18;
                doc.setFillColor(...(v ? A.acento : A.raya)); doc.circle(x0 + paso * (d - .5), y, r, 'F');
            }
            y += 8;
        }
        p.letra('normal', 8.5, A.suave);
        for (const l of p.lineas(`Cada punto es un día; cuanto más grande, más alto lo valoraste. ${dias.resumen[0].toUpperCase()}${dias.resumen.slice(1)}.`, W)) { y += 4.6; p.texto(l, A.x, y); }
    }
    const islas = de('carta') ? anuCarta(grupos) : [];
    const porHoja = Math.ceil(islas.length / Math.ceil(islas.length / ANU_ISLAS));
    for (let i = 0; i < islas.length; i += porHoja) {
        if (i) await nueva(); else await titular(de('carta').titulo);
        const sitios = anuSitios(islas.slice(i, i + porHoja), A.x, y, W, A.abajo - y);
        const costa = (s, escala, modo) => { const f = anuIsla(s.texto, s.radio * escala); doc.lines(f.map((q, k) => { const z = f[(k + 1) % f.length]; return [z[0] - q[0], z[1] - q[1]]; }), s.x + f[0][0], s.y + f[0][1], [1, 1], modo, true); };
        doc.setDrawColor(203, 214, 226); doc.setLineWidth(.15);
        for (const s of sitios) for (const k of [1.42, 1.2]) costa(s, k, 'S');
        doc.setDrawColor(...A.acento); doc.setLineWidth(.25); doc.setLineDashPattern([1.2, 1.2], 0);
        sitios.slice(1).forEach((s, k) => doc.line(sitios[k].x, sitios[k].y, s.x, s.y));
        doc.setLineDashPattern([], 0);
        for (const s of sitios) {
            doc.setDrawColor(...A.tinta); doc.setLineWidth(.3); doc.setFillColor(236, 229, 213); costa(s, 1, 'FD');
            doc.setDrawColor(190, 178, 150); doc.setLineWidth(.15); costa(s, .62, 'S'); costa(s, .3, 'S');
        }
        for (const s of sitios) {
            p.letra('bold', 7); const ls = p.lineas(s.texto, 33), dos = ls.slice(0, 2); if (ls.length > 2) dos[1] = dos[1].replace(/[\s,.]*$/, '') + '...';
            const dato = `${s.tipo}, ${anuDia(s.dia)}`; p.letra('normal', 6.5, A.suave); const wd = p.ancho(dato); p.letra('bold', 7);
            const wt = Math.max(wd, ...dos.map(p.ancho)), y0 = s.y + s.radio + 1;
            doc.setFillColor(255, 255, 255); doc.rect(s.x - wt / 2 - 1, y0, wt + 2, dos.length * 3 + 3.6, 'F');
            dos.forEach((l, k) => p.texto(l, s.x - p.ancho(l) / 2, y0 + 2.6 + k * 3));
            p.letra('normal', 6.5, A.suave); p.texto(dato, s.x - wd / 2, y0 + 2.6 + dos.length * 3);
        }
        y = A.abajo;
    }
    const viajes = de('viajes');
    if (viajes) { await titular(viajes.titulo); for (const v of viajes.items) { await cabe(16); p.letra('bold', 13); for (const l of p.lineas(v.texto, W)) { await cabe(6.5); p.letra('bold', 13); p.texto(l, A.x, y + 4.5); y += 6.5; } for (const d of [v.meta, ...v.detalle]) { p.letra('normal', 9.5, A.suave); for (const l of p.lineas(d, W)) { await cabe(5); p.letra('normal', 9.5, A.suave); p.texto(l, A.x, y + 3.2); y += 5; } } y += 3; raya(y); y += 5; } }
    const ocio = de('ocio');
    if (ocio) { await titular(ocio.titulo); let s = ''; for (const i of ocio.items) { if (i.seccion !== s) await seccion(s = i.seccion); await fila(i.texto, i.meta, i.detalle); } }
    const rutinas = de('rutinas');
    if (rutinas) {
        await titular(rutinas.titulo);
        const tope = Math.max(...rutinas.items.map(r => r.dias));
        for (const r of rutinas.items) { await cabe(12); await fila(r.texto, r.meta); doc.setFillColor(...A.raya); doc.rect(A.x, y - .6, W, .9, 'F'); doc.setFillColor(...A.acento); doc.rect(A.x, y - .6, Math.max(.9, W * r.dias / tope), .9, 'F'); y += 4.5; }
    }
    const estudios = de('estudios');
    if (estudios) { await titular(estudios.titulo); for (const i of estudios.items) await fila(i.texto, [i.meta, i.valor].filter(Boolean).join(', ')); }
    const dinero = de('dinero');
    if (dinero) {
        await titular(dinero.titulo);
        for (const i of dinero.items.filter(x => !x.categoria)) await fila(i.texto, i.meta);
        const cats = dinero.items.filter(x => x.categoria);
        if (cats.length) await seccion('en qué se fue.');
        for (const i of cats) await fila(i.texto, i.meta);
    }
    const notas = de('notas');
    if (notas) { await titular(notas.titulo); for (const i of notas.items) { await cabe(20); p.letra('normal', 8.5, A.suave); p.texto(i.meta, A.x, y + 3); y += 4.6; p.letra('bold', 11.5); for (const l of i.titulo ? p.lineas(i.texto, W) : []) { await cabe(5.6); p.letra('bold', 11.5); p.texto(l, A.x, y + 4); y += 5.6; } y += 1; if (i.cuerpo) for (const l of (p.letra('normal', 9.5), p.lineas(i.cuerpo, W))) { await cabe(5); p.letra('normal', 9.5); if (l) p.texto(l, A.x, y + 3.4); y += l ? 5 : 2.6; } y += 7; } }

    for (let i = 2; i <= pagina; i++) { doc.setPage(i); p.letra('normal', 8, A.suave); p.texto(String(anio), A.x, 199); const t = String(i); p.texto(t, A.x + W - p.ancho(t), 199); }
    return { blob: doc.output('blob'), paginas: pagina };
}

async function hacerAnuario() {
    const a = anuario, turno = a.turno = (a.turno || 0) + 1, sigue = () => anuario === a && a.turno === turno;
    const decir = t => { a.haciendo = t; anuPintarPie(); };
    decir('preparando el año.');
    try {
        let ultimo = performance.now();
        const { blob, paginas } = await componerAnuario(a.anio, anuElegidos(a.grupos), (nombrePublico || userName || '').trim(), async n => {
            if (!sigue()) throw new Error('cortado');
            // Se cede el paso cada poco, no en cada página: un año lleno son cientos.
            if (performance.now() - ultimo > 60) { decir(`haciendo la página ${n}.`); await new Promise(r => setTimeout(r)); ultimo = performance.now(); }
        });
        if (!sigue()) return;
        Object.assign(a, { pdf: blob, paginas, haciendo: '' });
        try { a.puede = !!navigator.canShare?.({ files: [anuArchivo()] }); } catch (e) { a.puede = false; }
        anuPintarPie();
        document.querySelector('#anu-pie .btn-modal-primary')?.focus({ preventScroll: true });
    } catch (e) {
        if (!sigue()) return;
        console.error(e);
        decir('');
        showToast(navigator.onLine === false ? 'Sin conexión: la primera vez hace falta internet para hacer el PDF.' : 'No se pudo hacer el PDF. Inténtalo otra vez.', true);
    }
}
const anuArchivo = () => new File([anuario.pdf], `anuario-${anuario.anio}.pdf`, { type: 'application/pdf' });
function guardarAnuario() {
    const enlace = document.createElement('a'), f = anuArchivo();
    enlace.href = URL.createObjectURL(f);
    enlace.download = f.name;
    document.body.appendChild(enlace); enlace.click(); enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
}
async function compartirAnuario() {
    try { await navigator.share({ files: [anuArchivo()] }); } catch (e) { if (e?.name !== 'AbortError') guardarAnuario(); }
}
