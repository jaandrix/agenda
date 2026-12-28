// Cómo entiende «apuntar.» lo que se escribe: pasa cada frase de pruebas/apuntar-frases.json por js/apuntar.js real
// (apuntarTrocear, interpretarApunte, apuntarTipo, apuntarValidar) con el mismo entorno que la app nativa
// (apuntar-entorno.js) y compara con lo esperado: cuántas cosas salen y, de cada una, tipo, título, fecha, hora,
// importe, si es ingreso y si avisa. Las reglas que sigue el intérprete están en el propio JSON («reglas»).
//     node --test pruebas/apuntar.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const raiz = new URL('../', import.meta.url);
const datos = JSON.parse(readFileSync(new URL('pruebas/apuntar-frases.json', raiz), 'utf8'));
const ctx = { console };
vm.createContext(ctx);
for (const f of ['ios/BitacoraApp/BitacoraNative/Features/Apuntar/apuntar-entorno.js', 'js/apuntar.js', 'ios/BitacoraApp/BitacoraNative/Features/Apuntar/apuntar-puente.js'])
    vm.runInContext(readFileSync(new URL(f, raiz), 'utf8'), ctx, { filename: f });
vm.runInContext(`__fijarAhora(${datos.ahora.join(', ')}); __contexto(${JSON.stringify(JSON.stringify(datos.contexto))});`, ctx);

const leer = frase => JSON.parse(vm.runInContext(`JSON.stringify(apuntarTrocear(${JSON.stringify(frase)}).map(t => {
    const r = interpretarApunte(t);
    const tipo = apuntarTipo(r);
    return { texto: t, tipo, titulo: apuntarTituloDe(r, tipo), fecha: r.fecha, hora: r.hora || null, horaFin: r.horaFin || null, recurrencia: r.recurrencia, describe: apuntarDescribir(r, tipo).texto, importe: r.importe, ingreso: !!r.ingreso,
        nacimiento: apuntarNacimiento(r) || null, error: apuntarValidar(t, r) || '', falta: apuntarDescribir(r, tipo).falta || '' };
}))`, ctx));

for (const caso of datos.frases) {
    test(`«${caso.frase.replace(/\n/g, ' / ')}»`, () => {
        const salida = leer(caso.frase);
        const ver = JSON.stringify(salida.map(({ texto, tipo, titulo, fecha, hora, importe, error }) => ({ texto, tipo, titulo, fecha, hora, importe, error })));
        if (caso.cosas.length === 1 && caso.cosas[0].error === true && Object.keys(caso.cosas[0]).length === 1) {
            assert.ok(salida[0].error || salida[0].falta, `debería avisar: ${ver}`);
            return;
        }
        assert.equal(salida.length, caso.cosas.length, `trozos: ${ver}`);
        caso.cosas.forEach((e, i) => {
            const s = salida[i];
            for (const k of ['tipo', 'titulo', 'fecha', 'hora', 'horaFin', 'importe', 'ingreso', 'nacimiento']) if (k in e) assert.equal(s[k] ?? null, e[k] ?? null, `${k} de la cosa ${i + 1}: ${ver}`);
            if ('recurrencia' in e) assert.deepEqual(s.recurrencia, e.recurrencia, `recurrencia: ${ver}`);
            if (e.describe) assert.ok(s.describe.includes(e.describe), `vista previa sin «${e.describe}»: ${s.describe}`);
            if (typeof e.error === 'string') assert.ok(s.error.includes(e.error), `aviso «${e.error}»: ${ver}`);
            else assert.equal(s.error, '', `no debería avisar: ${ver}`);
        });
    });
}
