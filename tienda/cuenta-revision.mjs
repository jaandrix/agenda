// Cuenta de prueba para los revisores de Apple y Google: una semana normal de alguien que estudia y trabaja.
//
//   SB_SERVICE=<clave service_role> node tienda/cuenta-revision.mjs crear <correo>
//   SB_SERVICE=<clave service_role> node tienda/cuenta-revision.mjs datos <correo>
//
// «crear» da de alta la cuenta sin contraseña (la pone Alejandro desde el correo de recuperar contraseña que se manda
// al final) y carga los datos. «datos» vuelve a cargarlos con las fechas alrededor de hoy: hay que ejecutarlo justo
// antes de enviar a revisión, o el revisor verá una semana de hace un mes. Solo toca la cuenta del correo indicado.
// Los datos no llevan la marca `ejemplo` (sin la franja de «semana de ejemplo»).

const URL_SB = 'https://avdqtnukgbejorieuunj.supabase.co';
const CLAVE = process.env.SB_SERVICE;
const [, , modo, correo] = process.argv;
if (!CLAVE || !['crear', 'datos'].includes(modo) || !correo?.includes('@')) {
    console.error('Uso: SB_SERVICE=... node tienda/cuenta-revision.mjs crear|datos <correo>');
    process.exit(1);
}
const cab = { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE, 'Content-Type': 'application/json' };

async function pedir(ruta, opciones = {}) {
    const r = await fetch(URL_SB + ruta, { ...opciones, headers: { ...cab, ...(opciones.headers || {}) } });
    const texto = await r.text();
    if (!r.ok) throw new Error(`${ruta}: ${r.status} ${texto.slice(0, 300)}`);
    return texto ? JSON.parse(texto) : null;
}

async function buscarUsuario() {
    for (let pagina = 1; pagina < 50; pagina++) {
        const r = await pedir(`/auth/v1/admin/users?page=${pagina}&per_page=200`);
        const u = r.users.find(x => x.email?.toLowerCase() === correo.toLowerCase());
        if (u) return u;
        if (r.users.length < 200) return null;
    }
    return null;
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoy = new Date();
const dia = n => { const d = new Date(hoy); d.setDate(d.getDate() + n); return iso(d); };

function documento() {
    const ev = (id, title, date, time, eventType, extra = {}) => ({ id: 'rev_' + id, type: 'event', categoryId: 'cat_evento', tags: [], title, date, time, eventType, place: '', notes: '', ...extra });
    const tarea = (id, title, time, done = false) => ({ id: 'rev_' + id, time, title, notes: '', done });
    const mov = (id, date, amount, category, note, type = 'expense', account = 'bancos') => ({ id: 'rev_' + id, date, account, type, amount, category, note, manual: true });
    const examen = { id: 'rev_examen', title: 'Parcial, temas 1 a 4', date: dia(6), time: '09:00', grade: '', weight: '40', done: false };
    const trabajo = { id: 'rev_trabajo', title: 'Ensayo sobre la Ilustración', date: dia(4), time: '23:59', grade: '', weight: '20', done: false };
    return {
        userName: 'Lucía',
        bienvenida: new Date().toISOString(),
        apartadosConfig: { perfil: 'ambos' },
        ciudadTiempo: 'Madrid',
        entries: [
            ev('cena', 'Cena con Marta', dia(-2), '21:00', 'social', { place: 'La Tasca' }),
            ev('dentista', 'Dentista', dia(1), '10:30', 'salud'),
            ev('padel', 'Pádel con Dani', dia(3), '19:00', 'deportes'),
            ev('reunion', 'Reunión de equipo', dia(2), '09:30', 'trabajo'),
            ev('concierto', 'Concierto en el Price', dia(9), '21:30', 'musica', { place: 'Teatro Circo Price' }),
            { id: 'rev_cumple', type: 'birthday', categoryId: 'cat_general', tags: [], title: 'Cumpleaños de Ana', firstName: 'Ana', birthDate: '1998-' + dia(5).slice(5), date: dia(5), notes: 'Le gustan los libros de viajes.' },
            { id: 'rev_lisboa', type: 'travel', categoryId: 'cat_viaje', tags: [], title: 'Lisboa', destination: 'Lisboa', startDate: dia(20), endDate: dia(23), date: dia(20), companions: 'Marta', notes: 'Vuelo de ida el viernes por la tarde.' },
        ],
        dayPlanner: {
            days: {
                [dia(-1)]: [tarea('correo', 'Contestar el correo de la facultad', '10:00', true)],
                [dia(0)]: [tarea('seguro', 'Llamar al seguro', '12:00'), tarea('banco', 'Pasar por el banco', '09:15', true), tarea('regalo', 'Comprar el regalo de Ana', '18:00')],
                [dia(1)]: [tarea('mochila', 'Preparar la mochila de pádel', '20:00')],
            },
            backlog: [
                { id: 'rev_dni', title: 'Renovar el DNI', notes: '', done: false },
                { id: 'rev_libro', title: 'Devolver el libro a la biblioteca', notes: '', done: false },
            ],
        },
        recurringTasks: [
            { id: 'rev_plantas', texto: 'Regar las plantas', frecuencia: 'semanal', diasSemana: [1, 4], activo: true, completadas: {}, creada: dia(-30) },
        ],
        habits: [
            { id: 'rev_leer', texto: 'Leer 20 minutos', activo: true, completadas: { [dia(-3)]: true, [dia(-2)]: true, [dia(-1)]: true } },
            { id: 'rev_correr', texto: 'Salir a correr', activo: true, frecuencia: { tipo: 'semana', veces: 3 }, completadas: { [dia(-2)]: true } },
        ],
        notes: [
            { id: 'rev_nota', date: dia(-2), content: 'Cena con Marta. Hablamos del viaje a Lisboa: ella mira el alojamiento y yo los vuelos.', createdAt: new Date(hoy.getTime() - 2 * 864e5).toISOString() },
            { id: 'rev_nota2', date: dia(0), content: 'Ideas para el ensayo: Voltaire, Montesquieu y la Enciclopedia.', createdAt: hoy.toISOString() },
        ],
        studies: {
            subjects: [
                { id: 'rev_historia', name: 'Historia moderna', color: '#6E8FA8', creditos: 6, exams: [examen], assignments: [trabajo] },
                { id: 'rev_estadistica', name: 'Estadística', color: '#8FA86E', creditos: 6, exams: [], assignments: [] },
            ],
            schedule: { lun: [{ time: '09:00', endTime: '11:00', subject: 'Historia moderna' }], mar: [{ time: '11:00', endTime: '13:00', subject: 'Estadística' }], mie: [{ time: '09:00', endTime: '11:00', subject: 'Historia moderna' }], jue: [{ time: '11:00', endTime: '13:00', subject: 'Estadística' }], vie: [], sab: [], dom: [] },
            quickNotes: [],
        },
        financePro: {
            enabled: true,
            accounts: { efectivo: { name: 'Efectivo', balance0: 60 }, bancos: { name: 'Bancos', balance0: 1240 }, online: { name: 'Online', balance0: 150 } },
            categories: [],
            transactions: [
                mov('sueldo', dia(-9), 980, 'cat_sueldo', 'Nómina', 'income'),
                mov('super', dia(-4), 46.8, 'cat_comida', 'Supermercado'),
                mov('cena', dia(-2), 34.2, 'cat_comida', 'La Tasca'),
                mov('cine', dia(-6), 9.5, 'cat_ocio', 'Cine'),
                mov('farmacia', dia(-1), 12.3, 'cat_salud', 'Farmacia'),
                mov('abono', dia(-8), 20, 'cat_transporte', 'Abono de transporte'),
                mov('cafe', dia(0), 2.4, 'cat_comida', 'Café', 'expense', 'efectivo'),
            ],
            categoryBudgets: {},
            rules: [],
            programados: [],
        },
    };
}

let usuario = await buscarUsuario();
if (modo === 'crear') {
    if (usuario) {
        console.log('La cuenta ya existía: solo cargo los datos.');
    } else {
        usuario = await pedir('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: correo, email_confirm: true, user_metadata: { revision: true } }) });
        console.log('Cuenta creada.');
    }
}
if (!usuario) { console.error('No existe esa cuenta: usa «crear».'); process.exit(1); }

const filas = await pedir(`/rest/v1/bitacora?user_id=eq.${usuario.id}&select=data`);
const datos = { ...(filas[0]?.data || {}), ...documento() };
await pedir('/rest/v1/bitacora?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: usuario.id, data: datos }),
});
console.log(`Datos cargados con hoy = ${dia(0)}.`);

if (modo === 'crear') {
    await pedir('/auth/v1/recover?redirect_to=' + encodeURIComponent('https://appbitacora.es/'), { method: 'POST', body: JSON.stringify({ email: correo }) });
    console.log('Enviado el correo para poner la contraseña.');
}
