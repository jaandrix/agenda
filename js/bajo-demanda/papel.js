// ============================================================
//  HOY EN PAPEL. El día o la semana en una hoja A4 para imprimir (o guardar en PDF desde el propio navegador).
//  Va en el mismo grupo que dia.js. El estilo de impresión solo existe mientras la hoja está abierta, para no tocar
//  cómo se imprime el resto de la app.
// ============================================================
let papelModo = 'hoy';

const PAPEL_CSS = `
.papel-marco { margin:16px 0; overflow:hidden; border:1px solid var(--border); border-radius:10px; background:#fff; }
.papel-hoja { box-sizing:border-box; color:#111; background:#fff; font-family:Poppins, sans-serif; font-size:10.5pt; line-height:1.4; text-align:left; }
.papel-marco .papel-hoja { width:210mm; min-height:297mm; padding:14mm; transform-origin:0 0; }
.papel-dia, .papel-semana { display:flex; flex-direction:column; min-height:267mm; }
.papel-hoja h1 { margin:0 0 6mm; font-size:22pt; font-weight:800; letter-spacing:-.03em; line-height:1.1; color:#111; }
.papel-hoja h2 { margin:5mm 0 1.5mm; font-size:10.5pt; font-weight:700; color:#111; }
.papel-hoja ul { list-style:none; margin:0; padding:0; }
.papel-hoja li { display:grid; grid-template-columns:27mm 4.5mm 1fr; gap:2mm; align-items:baseline; padding:1.5mm 0; border-bottom:.2mm solid #ccc; break-inside:avoid; }
.papel-hoja li.sin-hora { grid-template-columns:4.5mm 1fr; }
.papel-hoja time { font-variant-numeric:tabular-nums; }
.papel-hoja i { box-sizing:border-box; width:3.6mm; height:3.6mm; align-self:center; border:.35mm solid #111; border-radius:.8mm; }
.papel-hoja i.no { border-color:transparent; }
.papel-hoja small { font-size:9pt; color:#444; }
.papel-cols { display:grid; grid-template-columns:1fr 1fr; gap:0 9mm; }
.papel-lineas { flex:1 1 0px; min-height:24mm; overflow:hidden; contain:size; break-inside:avoid; }
.papel-lineas div { box-sizing:border-box; height:9mm; border-bottom:.2mm solid #bbb; }
.papel-banda { display:grid; grid-template-columns:27mm 1fr; gap:5mm; flex:1 0 auto; min-height:32mm; padding:2.5mm 0; border-top:.35mm solid #111; break-inside:avoid; }
.papel-banda > b { font-size:11pt; line-height:1.25; }
.papel-banda ul { columns:2; column-gap:7mm; }
.papel-banda li { grid-template-columns:12mm 4.5mm 1fr; padding:.8mm 0; border:0; font-size:9.5pt; }
.papel-banda li.sin-hora { grid-template-columns:4.5mm 1fr; }
#papel-impresion { display:none; }
@page { size:A4 portrait; margin:14mm; }
@media print {
    html, body { height:auto !important; min-height:0 !important; overflow:visible !important; background:#fff !important; }
    body > *:not(#papel-impresion) { display:none !important; }
    #papel-impresion { display:block !important; }
}`;

// Todo lo de un día: { hora, fin, titulo, casilla }. Sin hora, `hora` vacía.
function papelCosas(fecha) {
    const hoy = currentPlannerDayKey(), offset = Math.round((servDia(fecha) - servDia(hoy)) / 864e5);
    const tareas = (dayPlanner.days?.[fecha] || []).filter(t => !tareaApartada(t, fecha));
    const cosas = [
        ...plannerEventosDia(offset, tareas).map(e => ({ hora: e.time, fin: entries.find(x => x.id === e.id)?.endTime || '', titulo: e.title })),
        ...diaClases(fecha).map(c => ({ hora: c.ini || '', fin: c.fin || '', titulo: c.titulo })),
        ...tareas.map(t => ({ hora: t.time || '', titulo: t.title, casilla: true, hecha: t.done, dura: duracionDe(t) })),
        ...(fecha >= hoy ? recurringTasks.filter(t => isRecurringTaskDueToday(t, fecha)).map(t => ({ hora: '', titulo: t.texto, casilla: true, hecha: !!t.completadas?.[fecha] })) : []),
    ].filter(c => !c.hecha);
    return cosas.sort((a, b) => (a.hora || '').padStart(5, '0').localeCompare((b.hora || '').padStart(5, '0')));
}

const papelFila = c => `<li class="${c.hora ? '' : 'sin-hora'}">${c.hora ? `<time>${escapeHtml(c.hora)}${c.fin ? ` a ${escapeHtml(c.fin)}` : ''}</time>` : ''}<i class="${c.casilla ? '' : 'no'}"></i><span>${escapeHtml(c.titulo)}${c.dura ? ` <small>${duracionTexto(c.dura)}</small>` : ''}</span></li>`;

function papelDia(fecha) {
    const cosas = papelCosas(fecha), con = cosas.filter(c => c.hora), sin = cosas.filter(c => !c.hora);
    const rutinas = habits.filter(h => h.activo !== false && rutinaToca(h, fecha) && !h.completadas?.[fecha]).map(h => ({ titulo: h.texto, casilla: true }));
    const bloque = (titulo, l) => l.length ? `<section><h2>${titulo}</h2><ul>${l.map(papelFila).join('')}</ul></section>` : '';
    return `<div class="papel-hoja papel-dia"><h1>${fechaEs(fecha, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}.</h1>
        ${bloque('con hora.', con)}
        <div class="${sin.length && rutinas.length ? 'papel-cols' : ''}">${bloque('sin hora.', sin)}${bloque('rutinas.', rutinas)}</div>
        <h2>notas.</h2><div class="papel-lineas">${'<div></div>'.repeat(26)}</div></div>`;
}

function papelSemana(lunes) {
    const dias = Array.from({ length: 7 }, (_, i) => servMasDias(lunes, i)), corta = iso => fechaEs(iso, { day: 'numeric', month: 'long' });
    return `<div class="papel-hoja papel-semana"><h1>del ${corta(dias[0])} al ${corta(dias[6])}.</h1>
        ${dias.map(d => `<section class="papel-banda"><b>${fechaEs(d, { weekday: 'long' })}<br>${Number(d.slice(8))}</b><ul>${papelCosas(d).map(c => papelFila({ ...c, fin: '', dura: 0 })).join('')}</ul></section>`).join('')}</div>`;
}

function papelHtml() {
    const hoy = currentPlannerDayKey();
    if (papelModo === 'hoy' || papelModo === 'manana') return papelDia(servMasDias(hoy, papelModo === 'hoy' ? 0 : 1));
    return papelSemana(servMasDias(rutinaLunes(hoy), papelModo === 'semana' ? 0 : 7));
}

function pintarPapel() {
    const marco = document.getElementById('papel-marco');
    if (!marco) return;
    marco.innerHTML = papelHtml();
    document.getElementById('papel-impresion').innerHTML = marco.innerHTML;
    document.querySelectorAll('#papel-modos button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.modo === papelModo); b.classList.toggle('activa', b.dataset.modo === papelModo); });
    // La vista previa es la hoja de verdad, encogida al ancho que haya.
    const hoja = marco.firstElementChild, escala = marco.clientWidth / hoja.offsetWidth;
    hoja.style.transform = `scale(${escala})`;
    marco.style.height = hoja.offsetHeight * escala + 'px';
}

function openPapel() {
    papelLimpiar();
    document.head.insertAdjacentHTML('beforeend', `<style id="papel-css">${PAPEL_CSS}</style>`);
    document.body.insertAdjacentHTML('beforeend', '<div id="papel-impresion" aria-hidden="true"></div>');
    papelModo = 'hoy';
    const enApp = appEntorno.modo === 'ios-wrapper';
    openSheet({ mode: 'detalle', onClosed: papelLimpiar, content: `
        <div class="modal-title">hoy en papel.</div>
        <div class="profe-dias-elegir" id="papel-modos" role="group" aria-label="qué imprimir">${[['hoy', 'hoy.'], ['manana', 'mañana.'], ['semana', 'esta semana.'], ['siguiente', 'la que viene.']].map(([m, t]) => `<button type="button" class="profe-chip" data-modo="${m}" onclick="papelModo='${m}';pintarPapel()">${t}</button>`).join('')}</div>
        <div class="papel-marco" id="papel-marco" role="img" aria-label="vista previa de la hoja"></div>
        ${enApp ? '<p class="cabe-linea">Desde la app del iPhone no se puede imprimir: ábrelo en appbitacora.es con el navegador.</p>' : `<p class="cabe-linea">Sale en A4 y en blanco y negro. Para guardarlo, elige «guardar como PDF» al imprimir.</p>
        <button class="btn-modal-primary" onclick="window.print()">imprimir.</button>`}` });
    pintarPapel();
    enfocarSiTeclado(() => document.querySelector('#modal-container .btn-modal-primary'));
}
function papelLimpiar() { document.getElementById('papel-css')?.remove(); document.getElementById('papel-impresion')?.remove(); }
