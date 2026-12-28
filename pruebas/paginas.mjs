// La guía y las novedades publicadas son las de la app: node --test pruebas/paginas.mjs
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { paginas, sobran } from '../scripts/paginas.mjs';

const REHACER = 'desfasada: node scripts/paginas.mjs';

test('cada página está al día con GUIA y NOVEDADES', () => {
    const lista = paginas();
    assert.ok(lista.length > 30);
    for (const [f, texto] of lista) {
        const url = new URL('../' + f, import.meta.url);
        assert.ok(existsSync(url), `falta ${f}: node scripts/paginas.mjs`);
        assert.ok(readFileSync(url, 'utf8').replace(/\r\n/g, '\n') === texto, `${f} ${REHACER}`);
    }
    assert.deepEqual(sobran(), [], REHACER);
});

test('títulos y descripciones distintos y de un largo que Google enseña entero', () => {
    const vistos = new Set();
    for (const [f, t] of paginas()) if (f.endsWith('.html')) {
        const titulo = t.match(/<title>(.*?)</)[1], desc = t.match(/name="description" content="([^"]*)"/)[1];
        assert.ok(titulo.length <= 70 && desc.length >= 40 && desc.length <= 160, `${f}: ${titulo.length} y ${desc.length}`);
        for (const x of [titulo, desc]) { assert.ok(!vistos.has(x), `${f}: repetido ${x}`); vistos.add(x); }
    }
});
