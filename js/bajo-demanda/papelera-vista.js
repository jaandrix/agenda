// La hoja de la papelera (js/papelera.js guarda y recupera).
function openPapelera() {
    papeleraLimpiar();
    openSheet({ mode: 'detalle', content: `<div class="modal-title">papelera.<button class="modal-close" onclick="closeModal()" aria-label="Cerrar"><i class="ico ico-x" aria-hidden="true"></i></button></div><div id="papelera-cuerpo"></div>` });
    papeleraPintar();
}
function papeleraPintar() {
    const caja = document.getElementById('papelera-cuerpo');
    if (!caja) return;
    const lista = papelera.filter(it => papeleraMirar(it).queda);
    const dias = it => Math.max(1, Math.ceil(PAPELERA_DIAS - (Date.now() - Date.parse(it.cuando)) / 864e5));
    const oculto = it => blurFinances && Object.keys(it.parche).some(k => PAPELERA_FINANZAS.has(k));
    caja.innerHTML = `<p class="finance-modal-note" style="margin-top:0">Lo que borras se queda aquí ${PAPELERA_DIAS} días y luego se va solo. Al recuperarlo vuelve a su sitio, con lo que tenía enlazado.</p>
        ${lista.length ? lista.map(it => `<div class="papelera-fila"><span><b>${escapeHtml(oculto(it) ? it.tipo : it.nombre)}</b><small>${escapeHtml(it.tipo)}, ${apuntarFechaTexto(isoLocal(new Date(it.cuando)))}. ${dias(it) === 1 ? 'Queda 1 día' : `Quedan ${dias(it)} días`}.</small></span>
            <button class="btn-secondary" aria-label="recuperar ${escapeHtml(oculto(it) ? it.tipo : it.nombre)}" onclick="papeleraRecuperar('${jsAttr(it.id)}',this)">recuperar.</button></div>`).join('')
            + '<button class="btn-secondary btn-danger-pill" style="width:100%;margin-top:18px" onclick="papeleraVaciar()">vaciar la papelera.</button>'
            : '<div class="buscar-vacio">No hay nada borrado.</div>'}`;
}
async function papeleraRecuperar(id, boton) {
    boton.disabled = true;
    await papeleraRestaurar(id);
    papeleraPintar();
}
async function papeleraVaciar() {
    if (!confirm('¿Vaciar la papelera? Lo que hay dentro se borra para siempre.')) return;
    papelera = [];
    papeleraPintar();
    try { await saveData(); showToast('Papelera vacía'); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}
