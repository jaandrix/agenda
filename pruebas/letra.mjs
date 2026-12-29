// La letra pequeña de un documento: nada llega al calendario sin comprobarlo. Con la app real en Node.
//     node --test pruebas/letra.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './finanzas.mjs';

const { run } = cargarApp();
run(`saveData = async () => {}; showToast = () => {}; repintarTrasModal = () => {}; showModal = h => { globalThis.__hoja = h; };`);
const j = c => JSON.parse(run(`JSON.stringify(${c})`));
const preparar = () => run(`entries = [{ id: 'd1', type: 'document', title: 'Alquiler', archivo: '1700000000000_a.pdf', plazos: [{ id: 'p1', que: 'Avisar <b>antes</b>', fecha: '2027-06-01', cita: 'con treinta "días"', pagina: 3 }, { id: 'p2', que: 'Permanencia', fecha: '', cita: 'doce meses' }] }]; filteredEntries = [...entries]; `);

test('se ve con su frase, escapada, y la ficha cuenta lo que falta', () => {
    preparar(); run(`openLetraPequena('d1')`);
    assert.match(run('__hoja'), /Avisar &lt;b&gt;antes/); assert.match(run('__hoja'), /página 3/);
    assert.match(run('renderFichasDocumentos()'), /letra pequeña, 2 por comprobar\./);
    assert.equal(j('entries').length, 1, 'nada en el calendario');
});
test('al calendario, una vez, con la frase en las notas; quitar lo quita', async () => {
    preparar();
    run(`letraPoner('d1', 'p1', '2027-05-30'); letraPoner('d1', 'p1', '2027-05-30'); letraPoner('d1', 'p2', '');`);
    const evs = j(`entries.filter(e => e.type === 'event')`);
    assert.equal(evs.length, 1); assert.equal(evs[0].date, '2027-05-30'); assert.match(evs[0].notes, /Alquiler, página 3: «con treinta/);
    run(`letraNo('d1', 'p2')`);
    assert.match(run('renderFichasDocumentos()'), />letra pequeña\.</);
    run(`letraVolver('d1', 'p1')`);
    assert.equal(j(`entries.filter(e => e.type === 'event')`).length, 0);
    assert.equal(j('entries[0].plazos[0].estado'), '');
});
