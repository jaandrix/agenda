// Documentos de prueba para CalculoFinanzasTests (ios/BitacoraApp): los extractos anonimizados de pruebas/extractos
// importados con el motor de la app (finanzas-puente.js), con y sin prepararFinanzas. En el iPhone, el cálculo en Swift
// y el motor JS tienen que dar lo mismo sobre ellos.
//     node pruebas/finanzas-swift-casos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { cargarMotor, aplicar } from './finanzas-ios.mjs';

const raiz = new URL('..', import.meta.url);
const extracto = f => readFileSync(new URL(`pruebas/extractos/${f}`, raiz), 'utf8');
const REVOLUT = ['revolut-1.csv', 'revolut-2.csv', 'revolut-3.csv'].map(extracto);
const IBERCAJA = JSON.parse(extracto('ibercaja-1.json'));
const numero = t => +String(t).replace(',', '.');
const aperturaRevolut = () => { const c = REVOLUT[0].trim().split('\n')[1].split(','); return +(+c[9] - +c[5]).toFixed(2); };
const aperturaIbercaja = () => { const u = IBERCAJA[IBERCAJA.length - 1]; return +(numero(u[7]) - numero(u[6])).toFixed(2); };

const run = cargarMotor();
const cargar = e => run(`__fin.cargar(${JSON.stringify(JSON.stringify(e.financePro))}, ${JSON.stringify(JSON.stringify(e.entries))}, ${JSON.stringify(JSON.stringify(e.financeProfile))}, null)`);
const estado = {
    financePro: { enabled: true, accounts: { efectivo: { name: 'Efectivo', balance0: 0 }, bancos: { name: 'Ibercaja', balance0: aperturaIbercaja() }, online: { name: 'Revolut', balance0: aperturaRevolut() } }, categories: [], transactions: [], categoryBudgets: {}, rules: [], programados: [] },
    financeProfile: {},
    entries: [{ id: 'sub_1', type: 'subscription', title: 'Netflix', amount: 12.99, renewalDay: 3, active: true }, { id: 'fijo_1', type: 'fixed_expense', title: 'Alquiler', amount: 550, renewalDay: 1 }],
};
const importar = (datos, cuenta) => {
    cargar(estado);
    const texto = typeof datos === 'string' ? datos : JSON.stringify(datos);
    run(`__fin.importarPreparar(${JSON.stringify(texto)}, ${JSON.stringify(cuenta)})`);
    const r = JSON.parse(run('__fin.importarEjecutar()'));
    if (r.cambios) aplicar(estado, r.cambios);
};
REVOLUT.forEach(e => importar(e, 'online'));
importar(IBERCAJA, 'bancos');
const casos = { extractos: JSON.parse(JSON.stringify(estado)) };
cargar(estado);
const p = JSON.parse(run('__fin.preparar()'));
if (p.cambios) aplicar(estado, p.cambios);
casos['extractos preparados'] = estado;
writeFileSync(new URL('ios/BitacoraApp/BitacoraNativeTests/CasosFinanzas.json', raiz), JSON.stringify(casos));
console.log(Object.entries(casos).map(([k, v]) => `${k}: ${v.financePro.transactions.length} movimientos`).join('\n'));
