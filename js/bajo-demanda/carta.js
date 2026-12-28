// ============================================================
//  CARTA CON LLAVE. Una nota suelta que se cierra hasta una fecha o hasta que pase algo.
//  No es un cifrado, y la app lo dice: `content` se queda vacío y el texto pasa a `carta.texto`, para que no salga en la
//  lista, el buscador, el iPhone ni el conector, pero sigue legible en los datos y en la copia de seguridad.
//  Leer su estado (cartaCerrada, cartaLista, cartaTexto) está en notas-objetivos.js, que se carga siempre.
// ============================================================
function cartaMotivos() {
    const hoy = todayISO();
    return [
        ...(studies.subjects || []).flatMap(s => (s.exams || []).filter(x => !(parseFloat(String(x.grade ?? '').replace(',', '.')) >= 5)).map(x => ({ tipo: 'examen', id: x.id, nombre: `${x.title || 'examen'} de ${s.name}` }))),
        ...entries.filter(e => e.type === 'travel' && (e.endDate || e.startDate || '') >= hoy).map(e => ({ tipo: 'viaje', id: e.id, nombre: e.title || e.destination || 'viaje' })),
        ...entries.filter(e => e.type === 'goal' && e.status !== 'Completado').map(e => ({ tipo: 'objetivo', id: e.id, nombre: e.title })),
    ];
}

function openCartaLlave(id) {
    const n = notes.find(x => x.id === id && x.suelta);
    if (!n || !String(n.content || '').trim()) { showToast('Escribe algo antes de cerrarla.', true); return; }
    const motivos = cartaMotivos(), verbo = { examen: 'cuando apruebe', viaje: 'cuando acabe', objetivo: 'cuando complete' };
    openSheet({ mode: 'compacta', content: `
        <div class="modal-title">cerrar con llave.</div>
        <p class="cabe-linea">No podrás leerla ni cambiarla hasta entonces, salvo que decidas abrirla antes.</p>
        <label class="modal-label" for="carta-cuando">Se abre</label>
        <select id="carta-cuando" class="modal-input" onchange="document.getElementById('carta-dia').hidden=this.value!=='fecha'">
            <option value="fecha">un día concreto.</option>
            ${motivos.map((m, i) => `<option value="${i}">${verbo[m.tipo]}: ${escapeHtml(m.nombre)}</option>`).join('')}
        </select>
        <div id="carta-dia"><label class="modal-label" for="carta-fecha">Día</label><input type="date" id="carta-fecha" class="modal-input" min="${servMasDias(todayISO(), 1)}"></div>
        <p class="cabe-linea"><b>No es un cifrado ni lleva contraseña.</b> Solo la aparta de tu vista: el texto sigue en tus datos y sale en tu copia de seguridad.</p>
        <button class="btn-modal-primary" onclick="cartaGuardar('${jsAttr(id)}')">cerrar.</button>` });
    window._cartaMotivos = motivos;
}

function cartaCerrar(n, condicion) {
    n.carta = { texto: n.content, cerrada: new Date().toISOString(), ...condicion };
    n.content = '';
    n.updatedAt = new Date().toISOString();
}

async function cartaGuardar(id) {
    const n = notes.find(x => x.id === id), v = document.getElementById('carta-cuando').value, hasta = document.getElementById('carta-fecha').value;
    if (!n) { closeModal(); return; }
    if (v === 'fecha' && !(hasta > todayISO())) { showToast('Elige un día a partir de mañana.', true); return; }
    cartaCerrar(n, v === 'fecha' ? { hasta } : { cuando: window._cartaMotivos[v] });
    closeModal();
    closeNoteDetail();
    showToast('Carta cerrada.');
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}
