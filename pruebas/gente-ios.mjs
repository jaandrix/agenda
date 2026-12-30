// «Tu gente» del iPhone (MotorGente.swift): js/bajo-demanda/gente.js con gente-puente.js, sin nada más de la web. Las
// funciones copiadas en el puente tienen que ser iguales que las de la app, y cada cambio vuelve campo a campo.
//     node --test pruebas/gente-ios.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const raiz = new URL('..', import.meta.url), leer = f => readFileSync(new URL(f, raiz), 'utf8').replace(/\r\n/g, '\n');
const puente = leer('ios/BitacoraApp/BitacoraNative/Features/Social/gente-puente.js');
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function motor({ entries = [], notes = [], perfil = null, grupos = [], yo = 'u1' } = {}) {
    const ctx = vm.createContext({});
    [leer('js/bajo-demanda/gente.js'), puente].forEach(s => vm.runInContext(s, ctx));
    const f = (n, ...a) => { const t = ctx.__gente[n](...a); return typeof t === 'string' ? JSON.parse(t) : t; };
    f('cargar', JSON.stringify(entries), JSON.stringify(notes), JSON.stringify(perfil), false);
    f('grupos', JSON.stringify(grupos), yo);
    return { lista: () => f('lista'), ficha: c => f('ficha', c), cambiar: d => f('cambiar', JSON.stringify(d)) };
}
// Lo mismo que PersonaOp.aplicar en Swift.
export function aplicar(personas, r) {
    const l = structuredClone(personas);
    for (const c of r.cambios) {
        const n = l.findIndex(p => p.id === c.id), o = n >= 0 ? l[n] : { id: c.id };
        Object.assign(o, c.poner); c.quitar.forEach(k => delete o[k]);
        if (o.nombre && n < 0) l.push(o);
    }
    return l.filter(p => !r.borrar.includes(p.id));
}
const ENTRIES = [
    { id: 'c1', type: 'birthday', title: 'Marta Gil', birthDate: '1998-03-04' },
    { id: 'v1', type: 'travel', title: 'Lisboa', startDate: dia(-40), endDate: dia(-36), companions: 'Marta Gil, Hugo' },
    { id: 'e1', type: 'event', title: 'Cena con Marta Gil', date: dia(5) },
    { id: 'e2', type: 'event', title: 'Cine con Hugo Sanz', date: dia(-3) },
];
const GRUPOS = [{ id: 'g1', nombre: 'Piso', miembros: [{ id: 'm1', user_id: 'u1', nombre: 'Yo' }, { id: 'm2', user_id: null, nombre: 'Hugo' }],
    gastos: [{ tipo: 'gasto', importe: 20, pagado_por: 'm1', reparto: [{ miembro: 'm1', importe: 10 }, { miembro: 'm2', importe: 10 }] }] }];

test('las funciones copiadas son las de la web', () => {
    const copia = puente.slice(puente.indexOf('// copiadas-inicio'), puente.indexOf('// copiadas-fin')).split(/^\/\/ (js\/[\w-]+\.js)$/m).slice(1);
    let n = 0;
    for (let i = 0; i < copia.length; i += 2) {
        const web = leer(copia[i]).split('\n').map(l => l.trim()).join('\n');
        for (const f of copia[i + 1].trim().split(/\n(?=function |const )/)) { n++; assert.ok(web.includes(f.split('\n').map(l => l.trim()).join('\n')), `${copia[i]}: ${f.split('\n')[0]}`); }
    }
    assert.ok(n >= 16, String(n));
});

test('la lista y la ficha salen de cumpleaños, viajes, planes y grupos', () => {
    const m = motor({ entries: ENTRIES, grupos: GRUPOS }), { personas } = m.lista();
    assert.deepEqual(personas.map(p => p.nombre), ['Hugo', 'Marta Gil']);
    const marta = m.ficha(personas[1].clave), hugo = m.ficha(personas[0].clave);
    assert.deepEqual([marta.futuros.map(x => x.id), marta.pasados.map(x => x.id)], [['e1'], ['v1']]);
    assert.match(marta.cumple, /^4 de marzo, en \d+ días?/);
    assert.deepEqual(hugo.cuentas, [{ id: 'g1', titulo: 'Piso', centimos: 1000 }]);
    assert.deepEqual(hugo.posibles.map(x => x.id), ['e2'], '«Hugo Sanz» puede ser otro');
});

test('un cambio devuelve solo lo suyo, y repetirlo no cambia nada', () => {
    const m = motor({ entries: ENTRIES }), clave = m.lista().personas[0].clave;
    const r = m.cambiar({ que: 'marcar', clave, id: 'e2', es: true });
    assert.deepEqual(r.cambios, [{ id: 'per_hugo', poner: { nombre: 'Hugo', entradas: ['e2'], fuera: [] }, quitar: [] }]);
    const una = aplicar([], r);
    assert.deepEqual(aplicar(una, r), una);
    const otra = motor({ entries: ENTRIES, perfil: { cumple: '2000-01-01', personas: una } });
    assert.deepEqual(otra.ficha(r.clave).pasados.map(x => x.id), ['e2', 'v1']);
    const g = otra.cambiar({ que: 'regaloNuevo', clave: r.clave, texto: 'un libro' });
    assert.deepEqual(Object.keys(g.cambios[0].poner), ['regalos']);
});

test('crear, editar, unir, separar y ocultar', () => {
    let personas = [];
    const con = () => motor({ entries: ENTRIES, perfil: { personas } });
    const hacer = d => { const r = con().cambiar(d); if (!r.error) personas = aplicar(personas, r); return r; };
    assert.equal(hacer({ que: 'guardar', nombre: 'x' }).error, 'Escribe su nombre');
    assert.equal(hacer({ que: 'guardar', nombre: 'marta gil' }).error, 'Ya tienes a esa persona');
    const ana = hacer({ que: 'guardar', nombre: 'Ana', gustos: 'el té' }).clave;
    assert.equal(con().ficha(ana).gustos, 'el té');
    hacer({ que: 'guardar', clave: ana, nombre: 'Ana López', gustos: '' });
    assert.deepEqual(personas, [{ id: 'per_ana', nombre: 'Ana López', alias: ['Ana'] }]);
    hacer({ que: 'guardar', nombre: 'Hugo Sanz' });
    assert.deepEqual(con().lista().parecidas.map(x => [x.nombreA, x.nombreB]), [['Hugo', 'Hugo Sanz']]);
    const { a, b } = con().lista().parecidas[0], suelto = structuredClone(personas);
    hacer({ que: 'distintas', clave: a, otra: b });
    assert.equal(con().lista().parecidas.length, 0);
    personas = suelto;
    hacer({ que: 'unir', clave: a, otra: b });
    assert.ok(!con().lista().personas.some(p => p.nombre === 'Hugo'));
    hacer({ que: 'ocultar', clave: ana });
    assert.equal(con().lista().personas.find(p => p.nombre === 'Ana López').oculta, true);
});
