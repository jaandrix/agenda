// Las claves que la app nativa conoce (ContratoDatos.swift) tienen que ser las de DATOS_SINCRONIZADOS (js/datos.js).
// Si la web añade un bloque, la nativa lo conserva igual (no lo pisa), pero hay que apuntarlo en el contrato.
// node --test pruebas/contrato-ios.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const leer = r => readFileSync(new URL(r, raiz), 'utf8');

test('el contrato de iOS lleva las mismas claves que la web', () => {
    const datos = leer('js/datos.js');
    const bloque = datos.slice(datos.indexOf('const DATOS_SINCRONIZADOS = {'), datos.indexOf('let datosBase = null;'));
    const web = [...bloque.matchAll(/^\s{12}(\w+):\s*\[/gm)].map(m => m[1]);
    assert.ok(web.length > 30, 'no se encontró DATOS_SINCRONIZADOS');

    const swift = leer('ios/BitacoraApp/BitacoraNative/DataContract/ContratoDatos.swift');
    const lista = swift.slice(swift.indexOf('// claves-inicio'), swift.indexOf('// claves-fin'));
    const ios = [...lista.matchAll(/"(\w+)"/g)].map(m => m[1]);

    assert.deepEqual([...ios].sort(), [...web].sort());
});

test('el CI de iOS salta con todos los JS que la app lleva dentro', () => {
    const dentro = [...leer('ios/BitacoraApp/project.yml').matchAll(/path: \.\.\/\.\.\/(js\/[\w\/-]+\.js)/g)].map(m => m[1]);
    assert.ok(dentro.length > 5, 'no se encontraron los JS en project.yml');
    const paths = leer('.github/workflows/ios-nativa.yml');
    assert.deepEqual(dentro.filter(f => !paths.includes(`'${f}'`)), []);
});

test('los enlaces a la web de iOS van a /app/, donde está la app', () => {
    const config = leer('ios/BitacoraApp/BitacoraNative/App/Config.swift');
    assert.match(config, /webURL = URL\(string: "https:\/\/appbitacora\.es\/app\/"\)/);
    assert.match(config, /altaURL = URL\(string: "https:\/\/appbitacora\.es\/app\/\?alta"\)/);
    // Lo que esos enlaces esperan encontrar en la web.
    assert.match(leer('js/nucleo.js'), /has\('alta'\)[^\n]*goToSignup|\balta\b[\s\S]{0,120}goToSignup\(/);
    assert.match(leer('js/inicio.js'), /location\.hash/);
});

test('los iconos del iPhone son los de js/iconos.js (node scripts/iconos-ios.mjs)', async () => {
    const { iconosSwift, enSwift } = await import('../scripts/iconos-ios.mjs');
    assert.equal(enSwift().replace(/\r/g, ''), iconosSwift());
    const swift = leer('ios/BitacoraApp/BitacoraNative/DesignSystem/IconosSolidos.swift'), todos = leer('js/iconos.js');
    for (const [, , n] of swift.slice(0, swift.indexOf('var body')).matchAll(/"(\w+)": "(\w+)"/g)) assert.ok(todos.includes(`    ${n}: '`), n);
});
