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

test('carpetas: mover crea la ficha del archivo, no repite la carpeta y no ensucia las fichas', async () => {
    run(`entries = [{ id: 'd1', type: 'document', title: 'Seguro', date: '2030-01-01', carpeta: 'Seguros' }]; documents = [{ name: '1700000000000_Contrato_de_la_fibra.pdf', id: 'x' }, { name: '1700000000001_luz.pdf', id: 'y' }]; viewerFiles = []; docsCarpeta = '';`);
    await run(`docsPonerCarpeta(['1700000000000_Contrato_de_la_fibra.pdf', '1700000000001_luz.pdf'], 'seguros')`);
    assert.deepEqual(j('docsCarpetas()'), ['Seguros']);
    assert.equal(j(`docsFichaDe('1700000000000_Contrato_de_la_fibra.pdf')`).title, 'Contrato de la fibra');
    assert.doesNotMatch(run('renderFichasDocumentos()'), /Contrato de la fibra/, 'el archivo ya se ve en archivos');
    assert.match(run('renderDocsCarpetas()'), /Seguros\.<span>3</);
    await run(`docsPonerCarpeta('1700000000001_luz.pdf', '')`);
    run(`docsCarpeta = '-'`); assert.equal(j(`documents.filter(d => docsEnCarpeta(docsFichaDe(d.name))).length`), 1);
});
test('la ficha sigue a su archivo al renombrar y se va con él si solo era suya', async () => {
    run(`entries = [{ id: 'a', type: 'document', title: 'luz', archivo: '1_luz.pdf', carpeta: 'casa' }, { id: 'b', type: 'document', title: 'Contrato', archivo: '1_luz.pdf', date: '2030-01-01' }]; financePro.transactions = [];`);
    await run(`documentoCambiado('1_luz.pdf', '2_luz.pdf')`);
    assert.deepEqual(j('entries.map(e => e.archivo)'), ['2_luz.pdf', '2_luz.pdf']);
    await run(`documentoCambiado('2_luz.pdf', '')`);
    assert.deepEqual(j('entries.map(e => [e.id, e.archivo ?? null])'), [['b', null]]);
});
test('dos veces la misma ficha desde la IA completa la que hay, y se deshace', () => {
    run(`entries = [{ id: 'a', type: 'document', title: 'luz', archivo: '1_luz.pdf', carpeta: 'casa', date: '2030-01-01' }];`);
    run(`globalThis.__l = aplicarOpConector({ tipo: 'entrada_crear', entryType: 'document', datos: { title: 'Contrato de la luz', archivo: '1_luz.pdf', date: '', notes: '', tags: [], resumen: 'La luz de casa.' } }, 'ref9')`);
    assert.equal(j('entries.length'), 1); assert.equal(j('entries[0].date'), '2030-01-01'); assert.equal(j('entries[0].resumen'), 'La luz de casa.'); assert.equal(j('entries[0].carpeta'), 'casa');
    assert.equal(j('__l.deshacer.antes.title'), 'luz');
});
