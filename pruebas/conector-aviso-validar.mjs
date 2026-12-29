// Validar un cambio que sale bien no puede avisar en rojo; solo si alguno no se ha podido aplicar.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const leer = f => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const fuente = leer('conector.js').match(/async function validarBandeja[\s\S]*?\n        }\n/)?.[0] || leer('conector.js').match(/async function validarBandeja[\s\S]*?\r\n        }\r\n/)[0];
async function validar(fallan) {
    const avisos = [];
    await new Function('avisos', 'fallan', `let bandejaPendiente = [{ id: 'a', op: {} }, { id: 'b', op: {} }]; const bandejaResueltas = new Set(), GRUPO_DE_OP = {}; let n = 0;
        const aplicarOpSegura = () => ({ origen: n++ < fallan ? 'fallido' : '' }), registrarLineaConector = () => {}, invalidarCachesDerivadas = () => {}, renderAllNavs = () => {}, render = () => {}, saveData = async () => {};
        const sb = { from: () => ({ delete: () => ({ in: async () => ({}) }) }) }, showToast = (t, error = false) => avisos.push([t, error]);
        ${fuente}; return validarBandeja(['a', 'b']);`)(avisos, fallan);
    return avisos;
}
test('todo bien: aviso normal', async () => assert.deepEqual(await validar(0), [['2 cambios validados', false]]));
test('uno falla: aviso de error', async () => assert.equal((await validar(1))[0][1], true));
test('qué es verde y qué solo informa', () => {
    const re = new Function('return ' + leer('datos.js').match(/AVISO_NEUTRO = (\/.*\/i);/)[1])();
    for (const t of ['2 cambios validados', 'Tarea añadida', 'Nota guardada', 'Borrado: cena.', 'Decidido. Ya está en tu calendario']) assert.ok(!re.test(t), t);
    for (const t of ['Ya está en el plan de hoy', 'No hay nada pendiente en el plan', 'Sin conexión: guardado en este dispositivo.', 'Nada que repasar ahora']) assert.ok(re.test(t), t);
});
