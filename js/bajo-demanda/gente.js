// ============================================================
//  TU GENTE (dentro de Social). Una ficha por persona con lo que ya hay de ella: cumpleaños, viajes, planes, cuentas
//  compartidas y notas. Las personas salen de cumpleaños, acompañantes de viajes y grupos de gastos, siempre por el
//  nombre escrito: no se mira ni se guarda la cuenta de nadie. Lo que se añade a mano va en perfilPersonal.personas
//  { id, nombre, alias[], cumple, distintas[], entradas[], fuera[], relacion, gustos, evitar, notas, regalos[], oculta }.
//
//  Con dos nombres que se parecen no se junta nada: se pregunta. Y un plan que no está claro de quién es sale como
//  posible hasta que se confirma.
// ============================================================
let genteBusca = '', genteFicha = null, genteFunciones = [], genteTodo = new Set(), genteVerOcultas = false, genteUltima = null;

const genteNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const GENTE_NO = new Set('yo tu solo sola nadie familia amigos amigas amigo amiga pareja companeros companeras colegas gente grupo clase todos todas nosotros otros mas varios'.split(' '));
// Nombres que también son palabras: «pagar la luz» no es un plan con Luz. Sin «con» o «de» delante, quedan de posibles.
const GENTE_PALABRA = new Set('luz sol mar rosa paz cruz pilar angeles angel dolores consuelo esperanza gloria victoria leon nieves reyes flor alba aurora blanca clara estrella iris jade lola luna margarita marina mercedes milagros montana olivia paloma perla rocio salvador santiago soledad vera violeta africa asia carmen america francia israel florencia valencia victor domingo'.split(' '));

const genteDatos = () => (Array.isArray(perfilPersonal?.personas) ? perfilPersonal.personas : []).filter(p => p?.id && p.nombre);
const genteEsNombre = s => { const n = genteNorm(s); return n.length >= 2 && n.split(' ').length <= 4 && !GENTE_NO.has(n) && !/\d/.test(n) && !/^(mis|los|las|el|la|un|una|unos|unas) /.test(n); };
const genteTrocear = s => String(s || '').split(/[,;/&+\n]|\s(?:y|e)\s/i).map(x => x.trim().replace(/^con\s+/i, '').replace(/[.]+$/, '')).filter(genteEsNombre);

// Las veces que sale un nombre en un texto. Seguro solo si va suelto: «Ana» en «cena con Ana García» es otra persona, y un
// nombre que también es palabra necesita «con» o «de» delante.
function genteSale(texto, nombre) {
    const trozos = [...String(texto || '').matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map(m => ({ n: genteNorm(m[0]), t: m[0], i: m.index, f: m.index + m[0].length }));
    const busco = genteNorm(nombre).split(' ');
    let duda = false;
    for (let i = 0; i + busco.length <= trozos.length; i++) {
        if (!busco.every((b, k) => trozos[i + k].n === b)) continue;
        const ultimo = trozos[i + busco.length - 1], sigue = trozos[i + busco.length], previo = trozos[i - 1]?.n;
        const apellido = sigue && /^\p{Lu}/u.test(sigue.t) && /^\s+$/.test(texto.slice(ultimo.f, sigue.i));
        const palabra = busco.length === 1 && GENTE_PALABRA.has(busco[0]) && !(['con', 'de', 'a', 'y'].includes(previo) && /^\p{Lu}/u.test(trozos[i].t));
        if (!apellido && !palabra) return 'si';
        duda = true;
    }
    return duda ? 'duda' : '';
}

function genteLista() {
    const lista = [], por = new Map();
    const apuntar = (p, nombre) => { const n = genteNorm(nombre); if (!n) return; p.normas.add(n); if (!por.has(n)) por.set(n, []); if (!por.get(n).includes(p)) por.get(n).push(p); };
    const crear = (nombre, reg) => { const p = { nombre, reg: reg || null, normas: new Set(), cumple: null, viajes: [], grupos: [], eventos: [], notas: [], posibles: [] }; lista.push(p); apuntar(p, nombre); return p; };
    genteDatos().forEach(r => { const p = crear(r.nombre, r); (r.alias || []).forEach(a => apuntar(p, a)); });
    const cumples = entries.filter(e => e.type === 'birthday' && e.title);
    // Primero los que la persona ya unió a una ficha; si no, un homónimo se los quedaba.
    const nombreCumple = e => String(e.title).replace(/^\s*(cumpleaños|cumple)\s+(de\s+)?/i, '').trim() || e.title;
    const sueltos = cumples.filter(e => { const p = lista.find(x => x.reg?.cumple === e.id); if (p) { p.cumple = e; apuntar(p, nombreCumple(e)); } return !p; });
    sueltos.forEach(e => {
        const nombre = nombreCumple(e), mismos = por.get(genteNorm(nombre)) || [], dia = String(e.birthDate || e.date || '').slice(5, 10);
        if (mismos.some(p => p.cumple && String(p.cumple.birthDate || p.cumple.date || '').slice(5, 10) === dia)) return;
        // Mismo nombre y otro día: son dos personas, no una con dos cumpleaños.
        const libres = mismos.filter(p => !p.cumple && !p.reg?.cumple);
        (mismos.length === 1 && libres.length === 1 ? libres[0] : crear(nombre)).cumple = e;
    });
    const repartir = (nombre, donde, dato) => {
        const son = por.get(genteNorm(nombre)) || [];
        if (son.length > 1) return son.forEach(p => { if (!(p.reg?.fuera || []).includes(dato.id)) ((p.reg?.entradas || []).includes(dato.id) ? p[donde] : p.posibles).push(dato); });
        const p = son[0] || crear(nombre);
        if (!(p.reg?.fuera || []).includes(dato.id) && !p[donde].some(x => x.id === dato.id)) p[donde].push(dato);
    };
    entries.filter(e => e.type === 'travel' && e.companions).forEach(t => genteTrocear(t.companions).forEach(n => repartir(n, 'viajes', t)));
    gruposGastos.forEach(g => (g.miembros || []).filter(m => m.user_id !== socialYo && genteEsNombre(m.nombre)).forEach(m => repartir(m.nombre, 'grupos', { id: g.id, g, miembro: m.id })));

    // Los planes y las notas no crean personas: solo se unen a las que ya están.
    const pila = new Map();
    lista.forEach(p => p.normas.forEach(n => { const k = n.split(' ')[0]; if (!pila.has(k)) pila.set(k, new Set()); pila.get(k).add(p); }));
    const unir = (dato, texto, donde) => {
        const candidatas = new Set();
        genteNorm(texto).split(' ').forEach(w => pila.get(w)?.forEach(p => candidatas.add(p)));
        lista.forEach(p => { if ((p.reg?.entradas || []).includes(dato.id)) candidatas.add(p); });
        const seguras = [], dudas = [];
        candidatas.forEach(p => {
            if ((p.reg?.fuera || []).includes(dato.id)) return;
            if ((p.reg?.entradas || []).includes(dato.id)) return p[donde].push(dato);
            const r = [...p.normas].map(n => genteSale(texto, n));
            if (r.includes('si')) seguras.push(p);
            else if (r.includes('duda') && !seguras.length) dudas.push(p);
            // Solo el nombre de pila de alguien que tienes con apellido: puede ser esa persona u otra.
            else if ([...p.normas].some(n => n.includes(' ') && !por.has(n.split(' ')[0]) && genteSale(texto, n.split(' ')[0]) === 'si')) dudas.push(p);
        });
        // «Ana» con dos Anas: no se sabe cuál, así que ninguna.
        const claras = seguras.filter(p => ![...p.normas].some(n => (por.get(n) || []).length > 1 && genteSale(texto, n) === 'si'));
        claras.forEach(p => p[donde].push(dato));
        [...seguras.filter(p => !claras.includes(p)), ...dudas].forEach(p => p.posibles.push(dato));
    };
    entries.filter(e => e.type === 'event' && e.date && !e.linkedItemId && !e.mutedInAgenda && !isCalendarLogEntry(e)).forEach(e => unir(e, `${e.title || ''}. ${e.notes || ''}`, 'eventos'));
    notes.filter(n => !cartaCerrada(n)).forEach(n => unir({ ...n, _nota: true }, `${n.title || ''}. ${String(n.content || '').replace(/<[^>]*>/g, ' ')}`, 'notas'));
    lista.forEach(p => { p.clave = p.reg?.id || `${[...p.normas][0]}|${p.cumple?.id || ''}`; });
    return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

// Parejas que pueden ser la misma persona: el nombre de una empieza como el de la otra («Ana» y «Ana García»).
function genteParecidas(lista) {
    const res = [], visibles = lista.filter(p => !p.reg?.oculta);
    const distintas = (a, b) => (a.reg?.distintas || []).some(n => b.normas.has(n)) || (b.reg?.distintas || []).some(n => a.normas.has(n));
    const dia = p => p.cumple ? String(p.cumple.birthDate || p.cumple.date).slice(5, 10) : '';
    visibles.forEach((a, i) => visibles.slice(i + 1).forEach(b => {
        const [x, y] = [genteNorm(a.nombre), genteNorm(b.nombre)];
        if (x !== y && (y.startsWith(x + ' ') || x.startsWith(y + ' ')) && !distintas(a, b) && !(dia(a) && dia(b) && dia(a) !== dia(b))) res.push([a, b]);
    }));
    return res;
}

const genteFecha = iso => fechaEs(iso, { day: 'numeric', month: 'short', ...(iso.slice(0, 4) === todayISO().slice(0, 4) ? {} : { year: 'numeric' }) }).replace('.', '');
function genteCumple(p) {
    const f = p.cumple?.birthDate || p.cumple?.date;
    if (!f) return null;
    const hoy = todayISO(), este = cumpleEnAnio(f, hoy.slice(0, 4)), prox = este >= hoy ? este : cumpleEnAnio(f, Number(hoy.slice(0, 4)) + 1);
    return { prox, faltan: Math.round((servDia(prox) - servDia(hoy)) / 864e5), anios: aniosQueCumple(p.cumple, prox) };
}
// Los planes con su fecha; una serie cuenta una vez, con su última y su próxima.
function gentePlanes(p) {
    const hoy = todayISO(), pasados = [], futuros = [];
    [...p.eventos, ...p.viajes].forEach(e => {
        if (e.type === 'travel') { if (e.startDate) (e.startDate > hoy ? futuros : pasados).push({ e, f: e.startDate }); else futuros.push({ e, f: '' }); return; }
        if (!e.repite) { (e.date > hoy ? futuros : pasados).push({ e, f: e.date }); return; }
        const prox = repiteEntre(e, servMasDias(hoy, 1), '', 1)[0];
        const atras = repiteEntre(e, e.date > servMasDias(hoy, -370) ? e.date : servMasDias(hoy, -370), hoy).at(-1);
        if (atras) pasados.push({ e, f: atras.date });
        if (prox) futuros.push({ e, f: prox.date });
    });
    return { pasados: pasados.sort((a, b) => b.f.localeCompare(a.f)), futuros: futuros.sort((a, b) => (a.f || '9999').localeCompare(b.f || '9999')) };
}
function genteCuentas(p) {
    return p.grupos.flatMap(({ g, miembro }) => {
        const yo = miMiembro(g);
        const c = yo && comoSaldar(g).find(x => (x.de === yo.id && x.a === miembro) || (x.a === yo.id && x.de === miembro));
        return [{ g, centimos: c ? (c.a === yo.id ? c.centimos : -c.centimos) : 0 }];
    });
}

// ---------- la lista ----------
const genteBoton = fn => genteFunciones.push(fn) - 1;
function renderGente() {
    genteFunciones = [];
    const lista = genteLista(), visibles = lista.filter(p => !p.reg?.oculta), ocultas = lista.length - visibles.length;
    const parecidas = genteParecidas(lista).slice(0, 3), ver = genteVerOcultas ? lista : visibles;
    return `
        <button class="vista-btn gente-volver" onclick="socialGente=false;pintarSocial()"><i class='ico ico-izq' aria-hidden="true"></i> volver a social.</button>
        <div class="gente-cab">
            <div><h2 class="gente-titulo">tu gente.</h2><p class="gente-sub">Lo que ya tienes apuntado con cada persona. Solo lo ves tú.</p></div>
            <div class="vista-cab-acciones">
                ${visibles.length > 7 ? `<label class="vista-buscar"><i class="ico ico-buscar" aria-hidden="true"></i><input id="gente-buscar" class="modal-input" type="search" placeholder="buscar." aria-label="Buscar a una persona" value="${escapeHtml(genteBusca)}" oninput="genteFiltrar(this.value)"></label>` : ''}
                <button class="vista-btn principal" onclick="openEditarPersona()">+ persona.</button>
            </div>
        </div>
        ${parecidas.map(([a, b]) => `<div class="gente-duda" role="group" aria-label="Posible misma persona"><p>¿<b>${escapeHtml(a.nombre)}</b> y <b>${escapeHtml(b.nombre)}</b> son la misma persona?</p>
            <div><button class="vista-btn" onclick="genteFunciones[${genteBoton(() => genteUnir(a, b))}]()">sí, unir.</button><button class="vista-btn" onclick="genteFunciones[${genteBoton(() => genteDistintas(a, b))}]()">no.</button></div></div>`).join('')}
        ${ver.length ? `<ul class="gente-lista">${ver.map(p => {
            const c = genteCumple(p), { pasados, futuros } = gentePlanes(p);
            const detalle = [p.reg?.relacion, c && c.faltan <= 30 ? (c.faltan ? `cumple el ${genteFecha(c.prox)}` : 'hoy es su cumpleaños') : '',
                futuros[0]?.f ? `próximo plan, ${genteFecha(futuros[0].f)}` : pasados[0] ? `último plan, ${genteFecha(pasados[0].f)}` : ''].filter(Boolean).join('. ');
            return `<li data-busca="${escapeHtml([...p.normas, genteNorm(p.reg?.relacion)].join(' '))}"><button onclick="openPersona('${jsAttr(p.clave)}')"><b>${escapeHtml(p.nombre)}</b><small>${escapeHtml(detalle ? detalle + '.' : c ? `cumple el ${genteFecha(c.prox)}.` : '')}</small></button></li>`;
        }).join('')}</ul>` : `<div class="vista-vacio"><b>aún no hay nadie.</b>Aquí salen las personas de tus cumpleaños, tus viajes y tus grupos de gastos. También puedes añadirlas a mano.</div>`}
        ${ocultas ? `<button class="pl-enlace gente-ocultas" onclick="genteVerOcultas=!genteVerOcultas;pintarSocial()">${genteVerOcultas ? 'esconder las que quitaste.' : `ver ${ocultas === 1 ? 'la persona que quitaste' : `las ${ocultas} que quitaste`}.`}</button>` : ''}`;
}
function genteFiltrar(v) {
    genteBusca = v;
    const q = genteNorm(v);
    document.querySelectorAll('.gente-lista li').forEach(li => { li.hidden = !!q && !li.dataset.busca.includes(q); });
}

// ---------- la ficha ----------
const GENTE_VER = 6;
function renderPersona() {
    const p = genteLista().find(x => x.clave === genteFicha);
    if (!p) return '<p class="cabe-linea">Esta persona ya no está.</p>';
    genteFunciones = [];
    const r = p.reg || {}, c = genteCumple(p), { pasados, futuros } = gentePlanes(p), hoy = todayISO();
    const fila = (titulo, meta, abrir, acciones = [], quitar) => `<div class="irte-fila">${quitar ? '<div class="gente-fila">' : ''}<button type="button" class="irte-linea" onclick="genteFunciones[${genteBoton(abrir)}]()"><b>${escapeHtml(titulo)}</b>${meta ? `<small>${escapeHtml(meta)}.</small>` : ''}</button>${quitar ? `<button type="button" class="vista-icono-btn" title="no es de esta persona." aria-label="${escapeHtml(`No es de esta persona: ${titulo}`)}" onclick="genteFunciones[${genteBoton(quitar)}]()"><i class="ico ico-x" aria-hidden="true"></i></button></div>` : ''}${acciones.length ? `<div class="irte-acciones">${acciones.map(([t, fn]) => `<button type="button" class="pl-enlace" aria-label="${escapeHtml(`${t}: ${titulo}`)}" onclick="genteFunciones[${genteBoton(fn)}]()">${t}.</button>`).join('')}</div>` : ''}</div>`;
    const grupo = (id, titulo, filas) => {
        if (!filas.length) return '';
        const ver = genteTodo.has(id) ? filas : filas.slice(0, GENTE_VER);
        return `<section class="irte-grupo"><h3>${titulo}${filas.length > 1 ? ` <span>${filas.length}</span>` : ''}</h3>${ver.join('')}${ver.length < filas.length ? `<button type="button" class="pl-enlace irte-mas" onclick="genteTodo.add('${id}');genteRepintarFicha()">ver ${filas.length - ver.length} más.</button>` : ''}</section>`;
    };
    const plan = ({ e, f }) => fila(e.title || e.destination || 'plan', [e.type === 'travel' ? 'viaje' : '', f ? genteFecha(f) : 'sin fecha', e.repite ? repiteTexto(e) : ''].filter(Boolean).join(', '),
        () => e.type === 'travel' ? openTripManager(e.id) : openEntryDetail(e.id), [], () => genteMarcar(p, e.id, false));
    const cuenta = x => fila(`${x.g.nombre}`, !x.centimos ? 'nada que saldar entre vosotros' : blurFinances ? 'hay cuentas pendientes' : x.centimos > 0 ? `para saldar, te paga ${dinero(x.centimos / 100)}` : `para saldar, le pagas ${dinero(-x.centimos / 100)}`, () => { closeModal(); socialGente = false; abrirGrupoGastos(x.g.id); });
    const dato = (t, v) => v ? `<div class="gente-dato"><dt>${t}</dt><dd>${escapeHtml(v)}</dd></div>` : '';
    return `
        ${r.relacion ? `<p class="cabe-linea">${escapeHtml(r.relacion)}.</p>` : ''}
        <dl class="gente-datos">
            ${c ? dato('cumpleaños.', `${fechaEs(p.cumple.birthDate || p.cumple.date, { day: 'numeric', month: 'long' })}, ${c.faltan ? `en ${c.faltan} ${c.faltan === 1 ? 'día' : 'días'}` : 'es hoy'}${c.anios ? `. Cumple ${c.anios}` : ''}.`) : ''}
            ${dato('le gusta.', r.gustos)}${dato('mejor evitar.', r.evitar)}${dato('notas.', r.notas)}
        </dl>
        <section class="irte-grupo"><h3>regalos.</h3>
            ${(r.regalos || []).map(g => `<div class="gente-regalo"><label class="minimos-fila"><input type="checkbox" class="planner-item-check" ${g.hecho ? 'checked' : ''} onchange="genteFunciones[${genteBoton(() => genteRegalo(p, g.id, 'marcar'))}]()"><span>${escapeHtml(g.texto)}${g.hecho ? ` <small>regalado${g.fecha ? ` el ${genteFecha(g.fecha)}` : ''}</small>` : ''}</span></label><button type="button" class="vista-icono-btn" aria-label="Quitar ${escapeHtml(g.texto)}" onclick="genteFunciones[${genteBoton(() => genteRegalo(p, g.id, 'quitar'))}]()"><i class="ico ico-x" aria-hidden="true"></i></button></div>`).join('')}
            <form class="gente-regalo-nuevo" onsubmit="event.preventDefault();genteFunciones[${genteBoton(() => genteRegaloNuevo(p))}]()"><input id="gente-regalo" class="modal-input" maxlength="200" placeholder="una idea de regalo." aria-label="Una idea de regalo"><button class="vista-btn">añadir.</button></form>
        </section>
        ${grupo('posibles', '¿es de esta persona?', p.posibles.map(e => fila(e._nota ? e.title || 'nota sin título' : e.g ? e.g.nombre : e.title || e.destination || 'plan', e._nota ? 'nota' : e.g ? 'grupo de gastos' : genteFecha(e.date || e.startDate || hoy), () => e._nota ? openReadNote(e.id) : e.g ? (closeModal(), socialGente = false, abrirGrupoGastos(e.g.id)) : e.type === 'travel' ? openTripManager(e.id) : openEntryDetail(e.id), [['sí', () => genteMarcar(p, e.id, true)], ['no', () => genteMarcar(p, e.id, false)]])))}
        ${grupo('futuros', 'próximos planes.', futuros.map(plan))}
        ${grupo('pasados', 'lo que habéis hecho.', pasados.map(plan))}
        ${grupo('cuentas', 'cuentas.', genteCuentas(p).map(cuenta))}
        ${grupo('notas', 'en tus notas.', p.notas.map(n => fila(n.title || String(n.content || '').replace(/<[^>]*>/g, ' ').trim().slice(0, 60) || 'nota', n.date ? genteFecha(String(n.date).slice(0, 10)) : '', () => openReadNote(n.id), [], () => genteMarcar(p, n.id, false))))}
        <div class="gente-pie"><button class="btn-secondary" onclick="openEditarPersona('${jsAttr(p.clave)}')">editar.</button><button class="btn-secondary" onclick="openUnirPersona('${jsAttr(p.clave)}')">unir con otra.</button></div>`;
}
function openPersona(clave) {
    const p = genteLista().find(x => x.clave === clave);
    if (!p) return pintarSocial();
    genteFicha = clave;
    genteTodo = new Set();
    openSheet({ mode: 'detalle', content: `<div class="modal-title">${escapeHtml(p.nombre)}</div><div id="gente-ficha">${renderPersona()}</div>` });
}
function genteRepintarFicha() {
    const c = document.getElementById('gente-ficha');
    if (!c) return;
    c.innerHTML = renderPersona();
    const hoja = c.closest('.modal-sheet');
    if (hoja && !hoja.contains(document.activeElement)) { hoja.tabIndex = -1; hoja.focus({ preventScroll: true }); }
}

// ---------- cambios ----------
// Todo cambio trabaja sobre su registro propio; el de una persona que solo salía de los datos se crea al primer cambio.
function genteRegistro(p) {
    perfilPersonal = perfilPersonal || {};
    perfilPersonal.personas = Array.isArray(perfilPersonal.personas) ? perfilPersonal.personas : [];
    let r = perfilPersonal.personas.find(x => x.id === p.reg?.id);
    if (!r) {
        // El id sale del nombre: si dos dispositivos abren a la vez la ficha de la misma persona, al sincronizar es una.
        const id = `per_${genteNorm(p.nombre).replace(/ /g, '-')}${p.cumple ? '_' + p.cumple.id : ''}`;
        r = { id: perfilPersonal.personas.some(x => x.id === id) ? `${id}_${Date.now()}` : id, nombre: p.nombre };
        if (p.cumple) r.cumple = p.cumple.id;
        perfilPersonal.personas.push(r);
        if (genteFicha === p.clave) genteFicha = r.id;
        p.reg = r;
    }
    return r;
}
async function genteGuardar(mensaje, foto) {
    genteRepintarFicha();
    pintarSocial();
    if (foto !== undefined) showToastConDeshacer(mensaje, () => { const f = genteFicha; const personas = JSON.parse(foto); if (personas) perfilPersonal.personas = personas; else delete perfilPersonal.personas; if (!genteLista().some(p => p.clave === f)) genteFicha = genteUltima; genteGuardar('Deshecho.'); });
    else if (mensaje) showToast(mensaje);
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}
const genteFoto = () => { genteUltima = genteFicha; return JSON.stringify(perfilPersonal?.personas ?? null); };

function genteMarcar(p, id, es) {
    const foto = genteFoto(), r = genteRegistro(p);
    r.entradas = (r.entradas || []).filter(x => x !== id);
    r.fuera = (r.fuera || []).filter(x => x !== id);
    (es ? r.entradas : r.fuera).push(id);
    genteGuardar(es ? 'Añadido a su ficha.' : 'Fuera de su ficha.', foto);
}
function genteRegaloNuevo(p) {
    const texto = document.getElementById('gente-regalo')?.value.trim();
    if (!texto) return;
    const r = genteRegistro(p);
    (r.regalos = r.regalos || []).push({ id: 'reg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), texto, hecho: false });
    genteGuardar();
    enfocarSiTeclado(() => document.getElementById('gente-regalo'));
}
function genteRegalo(p, id, que) {
    const foto = genteFoto(), r = genteRegistro(p), g = (r.regalos || []).find(x => x.id === id);
    if (!g) return;
    if (que === 'quitar') { r.regalos = r.regalos.filter(x => x !== g); return genteGuardar('Quitado.', foto); }
    g.hecho = !g.hecho;
    if (g.hecho) g.fecha = todayISO(); else delete g.fecha;
    genteGuardar();
}

function genteDistintas(a, b) {
    const foto = genteFoto(), r = genteRegistro(a);
    r.distintas = [...new Set([...(r.distintas || []), genteNorm(b.nombre)])];
    genteGuardar('Son dos personas.', foto);
}
// Se queda el nombre más completo; el otro pasa a ser otra forma de llamarla. Nada de lo escrito se pierde.
function genteUnir(a, b) {
    const [queda, va] = genteNorm(b.nombre).length > genteNorm(a.nombre).length ? [b, a] : [a, b];
    const foto = genteFoto(), r = genteRegistro(queda), o = va.reg || {};
    r.alias = [...new Set([...(r.alias || []), ...(genteNorm(va.nombre) === genteNorm(r.nombre) ? [] : [va.nombre]), ...(o.alias || [])])];
    if (!queda.cumple && va.cumple) r.cumple = va.cumple.id;
    ['entradas', 'fuera', 'regalos', 'distintas'].forEach(k => { if (o[k]?.length) r[k] = [...(r[k] || []), ...o[k]]; });
    // Lo que una tenía descartado y la otra confirmado: vale lo confirmado.
    if (r.fuera && r.entradas) r.fuera = r.fuera.filter(x => !r.entradas.includes(x));
    ['relacion', 'gustos', 'evitar', 'notas'].forEach(k => { if (o[k] && o[k] !== r[k]) r[k] = r[k] ? `${r[k]}\n${o[k]}` : o[k]; });
    if (va.reg) perfilPersonal.personas = perfilPersonal.personas.filter(x => x.id !== va.reg.id);
    if (genteFicha) genteFicha = r.id;
    genteGuardar(`Unidas en ${r.nombre}.`, foto);
}
function openUnirPersona(clave) {
    const lista = genteLista(), p = lista.find(x => x.clave === clave);
    if (!p) return;
    const otras = lista.filter(x => x !== p && !x.reg?.oculta);
    genteFunciones = [];
    openSheet({ mode: 'detalle', content: `<div class="modal-title">unir con otra.</div>
        <p class="cabe-linea">Elige quién es la misma persona que ${escapeHtml(p.nombre)}. Se juntan sus fichas y se puede deshacer.</p>
        ${otras.length ? `<ul class="gente-lista">${otras.map(o => `<li><button onclick="genteFunciones[${genteBoton(() => { genteUnir(p, o); openPersona(genteFicha); })}]()"><b>${escapeHtml(o.nombre)}</b><small>${o.cumple ? `cumple el ${genteFecha(genteCumple(o).prox)}.` : ''}</small></button></li>`).join('')}</ul>` : '<p class="irte-nada">No hay nadie más.</p>'}
        <button class="btn-secondary" onclick="openPersona('${jsAttr(clave)}')">volver.</button>` });
}

function openEditarPersona(clave) {
    const p = clave ? genteLista().find(x => x.clave === clave) : null, r = p?.reg || {};
    const campo = (id, t, v, pista, filas) => `<label class="modal-label" for="gente-${id}">${t}</label>${filas ? `<textarea id="gente-${id}" class="modal-input" rows="${filas}" placeholder="${pista}">${escapeHtml(v || '')}</textarea>` : `<input id="gente-${id}" class="modal-input" value="${escapeHtml(v || '')}" placeholder="${pista}">`}`;
    openSheet({ mode: 'editor', content: `<div class="modal-title">${p ? 'editar.' : 'persona nueva.'}</div>
        ${campo('nombre', 'nombre.', p?.nombre, 'Marta Gil')}
        ${campo('alias', 'también la llamas, separado con comas.', (r.alias || []).join(', '), 'Marti, la de Huesca')}
        ${campo('relacion', 'de qué os conocéis.', r.relacion, 'del instituto')}
        ${campo('gustos', 'le gusta.', r.gustos, 'el té, los cómics', 2)}
        ${campo('evitar', 'mejor evitar.', r.evitar, 'los frutos secos', 2)}
        ${campo('notas', 'notas.', r.notas, 'lo que quieras recordar', 3)}
        <p class="irte-nota">Solo lo ves tú. No se le envía nada ni se une a su cuenta.</p>
        <button class="btn-modal-primary" onclick="guardarPersona(${p ? `'${jsAttr(clave)}'` : ''})">guardar.</button>
        ${p ? `<button class="btn-secondary" style="margin-top:8px" onclick="genteOcultar('${jsAttr(clave)}')">${r.oculta ? 'volver a ponerla en la lista.' : 'quitar de la lista.'}</button>` : ''}` });
    if (!p) enfocarSiTeclado(() => document.getElementById('gente-nombre'));
}
function guardarPersona(clave) {
    const v = id => document.getElementById('gente-' + id)?.value.trim() || '';
    const nombre = v('nombre');
    if (genteNorm(nombre).length < 2) { showToast('Escribe su nombre', true); return; }
    const lista = genteLista(), p = clave ? lista.find(x => x.clave === clave) : null;
    // Con el mismo nombre que alguien que ya está, se edita su ficha: dos sin nada que las distinga serían la misma.
    const previa = !p && lista.find(x => x.normas.has(genteNorm(nombre)));
    if (previa) { showToast('Ya tienes a esa persona', true); return; }
    const r = genteRegistro(p || { nombre, reg: null, clave: null }), antes = r.nombre;
    r.nombre = nombre;
    r.alias = v('alias').split(',').map(s => s.trim()).filter(s => genteNorm(s));
    // Con otro nombre, lo que ya salía con el de antes tiene que seguir en su ficha.
    if (genteNorm(antes) !== genteNorm(nombre) && !r.alias.some(a => genteNorm(a) === genteNorm(antes))) r.alias.push(antes);
    ['relacion', 'gustos', 'evitar', 'notas'].forEach(k => { if (v(k)) r[k] = v(k); else delete r[k]; });
    if (!r.alias.length) delete r.alias;
    genteGuardar('Guardado.');
    openPersona(r.id);
}
function genteOcultar(clave) {
    const p = genteLista().find(x => x.clave === clave);
    if (!p) return;
    const foto = genteFoto(), r = genteRegistro(p);
    if (r.oculta) delete r.oculta; else r.oculta = true;
    closeModal();
    genteGuardar(r.oculta ? 'Fuera de la lista.' : 'De vuelta en la lista.', foto);
}
