// Las cuentas de /herramientas/nota-necesaria/: node --test pruebas/nota-necesaria.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const contexto = vm.createContext({});
vm.runInContext(readFileSync(new URL('../herramientas/nota-necesaria/nota.js', import.meta.url), 'utf8'), contexto);
const { calcularNota, numeroNota } = contexto;
const p = (peso, nota = null, minimo = null) => ({ peso, nota, minimo });
// La nota final que sale sacando justo lo que dice la calculadora.
const final = (partes, r) => {
    const puntos = partes.reduce((t, x, i) => t + x.peso * (x.nota ?? r.necesita.find(n => n.i === i).nota), 0) + (r.falta ? r.falta * r.necesita.find(n => n.i === -1).nota : 0);
    return puntos / (r.suma + r.falta);
};

test('el ejemplo de la página: parcial 25 %, trabajo 15 %, final 60 %', () => {
    const r = calcularNota([p(25, 4.5), p(15, 7), p(60, null, 4)], 5);
    assert.equal(r.estado, 'necesita');
    assert.equal(r.nota, 4.71);
});

test('sin redondeos que dejen a las puertas, y sin pedir de más', () => {
    let vistos = 0;
    for (const pesos of [[30, 30, 40], [33.33, 33.33, 33.34], [10, 20, 70], [25, 35, 40]]) for (let a = 0; a <= 10; a += .7) for (let b = 0; b <= 10; b += 1.3) for (const meta of [5, 7, 9]) {
        const partes = [p(pesos[0], a), p(pesos[1], b), p(pesos[2])], r = calcularNota(partes, meta);
        if (r.estado !== 'necesita') continue;
        vistos++;
        assert.ok(final(partes, r) >= meta - 1e-9 && r.nota <= 10, JSON.stringify([pesos, a, b, meta, r]));
        const menos = partes.reduce((t, x) => t + x.peso * (x.nota ?? r.nota - .011), 0) / 100;
        assert.ok(menos < meta, 'pide de más');
    }
    assert.ok(vistos > 300);
    assert.equal(calcularNota([p(50, 4), p(50)], 5).nota, 6);
    assert.equal(calcularNota([p(70, 5), p(30)], 5).nota, 5);
    assert.equal(calcularNota([p(50, 0), p(50)], 5).nota, 10);
});

test('imposible: dice hasta dónde se puede llegar', () => {
    const r = calcularNota([p(60, 1), p(40)], 5);
    assert.equal(r.estado, 'imposible');
    assert.equal(r.maxima, 4.6);
});

test('ya aprobado: con un 0 en lo que queda', () => {
    const r = calcularNota([p(60, 9), p(40)], 5);
    assert.equal(r.estado, 'hecho');
    assert.equal(Math.round(r.asegurada * 100), 540);
    assert.equal(calcularNota([p(50, 10), p(50)], 5).estado, 'hecho');
    assert.equal(calcularNota([p(60, 9), p(40)], 0).estado, 'hecho');
});

test('mínimos: el del final manda aunque la media pida menos', () => {
    const uno = calcularNota([p(60, 7), p(40, null, 4)], 5);
    assert.equal(uno.nota, 4);
    assert.equal(uno.estado, 'necesita');
    assert.ok(uno.necesita[0].porMinimo);
    assert.equal(calcularNota([p(60, 9), p(40, null, 4)], 5).estado, 'minimos');
    // Dos partes: en una se pide un 6, y eso baja lo que hace falta en la otra.
    const partes = [p(50, 4), p(25, null, 6), p(25)], dos = calcularNota(partes, 5);
    assert.deepEqual([...dos.necesita.map(x => x.nota)], [6, 6]);
    const tres = calcularNota([p(50, 5), p(25, null, 6), p(25)], 5);
    assert.deepEqual([...tres.necesita.map(x => x.nota)], [6, 4]);
    assert.deepEqual([...calcularNota([p(50, 3, 4), p(50)], 5).sinMinimo], [0]);
    // El mínimo no vuelve posible lo imposible, ni al revés.
    assert.equal(calcularNota([p(60, 1), p(40, null, 5)], 5).estado, 'imposible');
});

test('varios parciales pendientes: la misma nota en todos', () => {
    const partes = [p(20, 6), p(30), p(50)], r = calcularNota(partes, 7);
    assert.deepEqual([...r.necesita.map(x => x.nota)], [7.25, 7.25]);
    assert.ok(final(partes, r) >= 7);
});

test('pesos que no suman 100', () => {
    const menos = calcularNota([p(30, 4), p(50)], 5);
    assert.equal(menos.falta, 20);
    assert.deepEqual([...menos.necesita.map(x => x.i)], [1, -1]);
    assert.equal(menos.nota, 5.43);
    const mas = calcularNota([p(60, 5), p(60)], 5);
    assert.equal(mas.suma, 120);
    assert.equal(mas.nota, 5);
    // 33,33 × 3 es 99,99: no falta nada.
    assert.equal(calcularNota([p(33.33, 5), p(33.33, 5), p(33.33)], 5).falta, 0);
    assert.equal(calcularNota([], 5).estado, 'vacio');
    assert.equal(calcularNota([p(0, 5)], 5).estado, 'vacio');
});

test('todo con nota: la final', () => {
    assert.equal(calcularNota([p(50, 5), p(50, 5)], 5).llega, true);
    const r = calcularNota([p(40, 4), p(60, 5)], 5);
    assert.equal(r.llega, false);
    assert.equal(Math.round(r.final * 100), 460);
});

test('lo que se escribe: coma, punto, % y lo que no es un número', () => {
    assert.deepEqual(['4,5', '4.5', ' 30 % ', '10', '7,', ',5'].map(numeroNota), [4.5, 4.5, 30, 10, 7, .5]);
    assert.equal(numeroNota('  '), null);
    for (const t of ['-3', 'ocho', '4,5,6', '1e3', '.']) assert.ok(Number.isNaN(numeroNota(t)), t);
});
