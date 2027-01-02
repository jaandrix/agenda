// ============================================================
//  LANDING — movimiento: los bloques aparecen al llegar a ellos, el móvil
//  de la portada se desplaza un poco más lento que la página (paralaje),
//  la barra superior toma fondo al bajar y en las preguntas solo queda
//  abierta una. #landing-screen es el contenedor con scroll, no la ventana.
//  Con "reducir movimiento" activado en el sistema, todo aparece quieto.
// ============================================================
function landingArriba() {
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('landing-screen')?.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' });
    scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' });
}

function landingIr(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: vtReducido() ? 'auto' : 'smooth', block: 'start' });
    return false;
}

(function () {
    const pantalla = document.getElementById('landing-screen');
    if (!pantalla) return;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bloques = pantalla.querySelectorAll('.revela');
    if (reducido || !('IntersectionObserver' in window)) {
        bloques.forEach(el => el.classList.add('visto'));
    } else {
        const io = new IntersectionObserver(entradas => entradas.forEach(e => {
            if (!e.isIntersecting) return;
            e.target.classList.add('visto');
            io.unobserve(e.target);
        }), { root: pantalla, threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        bloques.forEach(el => io.observe(el));
    }

    const barra = pantalla.querySelector('.landing-topbar');
    const movil = pantalla.querySelector('.lp-paralaje');
    let pendiente = false;
    pantalla.addEventListener('scroll', () => {
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(() => {
            pendiente = false;
            const y = pantalla.scrollTop;
            barra?.classList.toggle('con-fondo', y > 12);
            if (movil && !reducido && y < 1000) movil.style.transform = `translate3d(0, ${(-y * 0.12).toFixed(1)}px, 0)`;
        });
    }, { passive: true });

    pantalla.querySelectorAll('.lp-faq details').forEach(d => d.addEventListener('toggle', () => {
        if (!d.open) return;
        pantalla.querySelectorAll('.lp-faq details[open]').forEach(o => { if (o !== d) o.open = false; });
    }));

    // Animación única de «apunta y ya.» en el hero: escribe la frase letra a letra y luego revela las 3 piezas.
    const txtEl = document.getElementById('lp2-apunta-txt');
    const chips = pantalla.querySelectorAll('#lp-apunta-hero .lp2-apunta-chip');
    if (txtEl && !reducido) {
        const frase = txtEl.dataset.frase || txtEl.textContent || '';
        txtEl.textContent = '';
        chips.forEach(c => c.classList.remove('listo'));
        let idx = 0;
        const escribir = () => {
            idx++;
            txtEl.textContent = frase.slice(0, idx);
            if (idx < frase.length) setTimeout(escribir, 22);
            else chips.forEach((c, i) => setTimeout(() => c.classList.add('listo'), 120 + i * 110));
        };
        setTimeout(escribir, 260);
    }
})();

function lp2CambiarPerfilFig(modo) {
    const esTrabajo = modo === 'trabajo';
    const eBtn = document.getElementById('lp2-tab-estudios');
    const tBtn = document.getElementById('lp2-tab-trabajo');
    const ePan = document.getElementById('lp2-fig-estudios');
    const tPan = document.getElementById('lp2-fig-trabajo');
    const pie = document.getElementById('lp2-fig-perfil-pie');
    if (eBtn) eBtn.classList.toggle('activo', !esTrabajo);
    if (tBtn) tBtn.classList.toggle('activo', esTrabajo);
    if (ePan) ePan.style.display = esTrabajo ? 'none' : 'block';
    if (tPan) tPan.style.display = esTrabajo ? 'block' : 'none';
    if (pie) pie.textContent = esTrabajo ? 'fig. 4, tu trabajo.' : 'fig. 4, tus estudios.';
}

// ============================================================
//  LANDING — el cerebro de la portada. Bitácora como segundo cerebro:
//  cada apartado sale de la zona que hace esa función en un cerebro de
//  verdad (el planificador de la corteza prefrontal, las finanzas del
//  lóbulo parietal, las rutinas de los ganglios basales...). Al pasar por
//  un apartado se ilumina su zona, un pulso recorre su línea y una ficha
//  cuenta qué hace; también se enciende el apartado con el que conecta.
//  Sin nadie encima, los recorre solo. Todo es SVG y CSS que solo anima
//  transformaciones, opacidad y trazos; fuera de pantalla se detiene.
// ============================================================
const CEREBRO_ZONAS = [
    { id: 'planificador', zona: 'corteza prefrontal.', x: 44, y: 74, nx: 70, ny: 86, titulo: 'planificador.', texto: 'Tu día por horas.', con: 'rutinas' },
    { id: 'notas', zona: 'memoria de trabajo.', x: 92, y: 34, nx: 176, ny: 34, titulo: 'notas.', texto: 'Lo que no quieres olvidar.', con: 'calendario' },
    { id: 'finanzas', zona: 'lóbulo parietal.', x: 152, y: 32, nx: 430, ny: 34, titulo: 'finanzas.', texto: 'Tu dinero, cuadrado con el banco.', con: 'viajes' },
    { id: 'viajes', zona: 'células de lugar.', x: 200, y: 86, nx: 548, ny: 150, titulo: 'viajes.', texto: 'Cada viaje, con lo que gastaste.', con: 'finanzas' },
    { id: 'rutinas', zona: 'ganglios basales.', x: 140, y: 118, nx: 520, ny: 372, titulo: 'rutinas.', texto: 'Lo que haces cada día, sin presión.', con: 'planificador' },
    { id: 'calendario', zona: 'hipocampo.', x: 118, y: 132, nx: 312, ny: 436, titulo: 'calendario.', texto: 'Todo lo que tiene fecha.', con: 'estudios' },
    { id: 'estudios', zona: 'lóbulo temporal.', x: 86, y: 142, nx: 92, ny: 380, titulo: 'estudios.', texto: 'Exámenes, entregas y notas.', con: 'calendario' },
    { id: 'social', zona: 'sistema límbico.', x: 104, y: 98, nx: 30, ny: 232, titulo: 'social.', texto: 'Gastos y planes con amigos.', con: 'finanzas' },
];
// El cerebro se dibuja en 240 × 200 y se coloca centrado en el lienzo,
// ampliado CEREBRO_ESCALA veces.
const CEREBRO_ESCALA = 1.35, CEREBRO_DX = 300 - 120 * 1.35, CEREBRO_DY = 228 - 100 * 1.35;
const CEREBRO_SILUETA = 'M34 120Q23.1 110.7 22 100Q16.0 88.7 20 78Q19.2 65.6 28 56Q31.7 43.5 44 36Q51.4 25.5 66 22Q76.5 13.7 92 14Q104.9 7.6 120 11Q134.6 7.0 148 13Q163.1 12.0 174 20Q189.3 22.8 198 33Q211.2 39.8 216 52Q226.2 61.9 227 75Q232.5 86.0 228 98C227 112 222 122 212 128C220 138 220 154 206 162C192 170 172 170 160 162C152 160 148 163 146 168L142 190C141 195 133 195 132 190L131 166C122 160 104 160 92 156C76 158 62 152 58 142C54 132 46 126 34 120Z';
const CEREBRO_SURCOS = [
    'M58 134C74 126 92 116 112 113C128 111 140 105 152 102',
    'M126 13C118 28 130 42 122 58C114 74 120 86 112 102',
    'M212 128C196 136 176 144 158 156',
    'M168 146C184 143 200 146 214 150',
    'M166 156C180 153 194 156 206 160',
    'M36 72C46 64 58 72 56 84C54 94 64 98 70 92',
    'M70 38C78 50 90 46 96 56',
    'M146 30C150 44 162 40 170 52C176 60 186 58 190 66',
    'M140 70C152 62 164 74 176 70C186 68 194 80 200 90',
    'M72 100C80 92 92 98 96 108',
    'M80 146C94 140 108 146 124 144',
    'M204 60C212 72 216 84 214 98',
    'M96 70C104 62 116 68 118 80',
];

function montarCerebro() {
    const caja = document.getElementById('lp-cerebro');
    if (!caja) return;
    const linea = z => {
        const ax = z.x * CEREBRO_ESCALA + CEREBRO_DX, ay = z.y * CEREBRO_ESCALA + CEREBRO_DY;
        const cx = 300, cy = 228;
        const k = 0.45;
        return `M${ax} ${ay}C${ax + (ax - cx) * k} ${ay + (ay - cy) * k} ${z.nx + (cx - z.nx) * .25} ${z.ny + (cy - z.ny) * .25} ${z.nx} ${z.ny}`;
    };
    caja.innerHTML = `
        <svg class="lp-cerebro-svg" viewBox="0 0 600 470" aria-hidden="true">
            <defs>
                <radialGradient id="lp-cerebro-luz"><stop offset="0" stop-color="var(--lp-azul)" stop-opacity=".9"/><stop offset="1" stop-color="var(--lp-azul)" stop-opacity="0"/></radialGradient>
                <filter id="lp-cerebro-halo" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
            </defs>
            <g class="lp-cerebro-lineas">${CEREBRO_ZONAS.map((z, i) => `
                <path class="lp-linea" data-z="${z.id}" d="${linea(z)}"/>
                <path class="lp-pulso" data-z="${z.id}" d="${linea(z)}" pathLength="100" style="animation-delay:${(-i * 0.7).toFixed(1)}s"/>`).join('')}
            </g>
            <g class="lp-cerebro-flota">
                <g transform="translate(${CEREBRO_DX} ${CEREBRO_DY}) scale(${CEREBRO_ESCALA})">
                    <path class="lp-cerebro-halo" d="${CEREBRO_SILUETA}" filter="url(#lp-cerebro-halo)"/>
                    <path class="lp-cerebro-fondo" d="${CEREBRO_SILUETA}"/>
                    ${CEREBRO_ZONAS.map(z => `<circle class="lp-zona" data-z="${z.id}" cx="${z.x}" cy="${z.y}" r="30" fill="url(#lp-cerebro-luz)"/>`).join('')}
                    <g class="lp-cerebro-surcos">${CEREBRO_SURCOS.map(d => `<path d="${d}"/>`).join('')}</g>
                    <path class="lp-cerebro-borde" d="${CEREBRO_SILUETA}"/>
                    ${CEREBRO_ZONAS.map(z => `<circle class="lp-neurona" data-z="${z.id}" cx="${z.x}" cy="${z.y}" r="3.2"/>`).join('')}
                </g>
            </g>
        </svg>
        ${CEREBRO_ZONAS.map(z => `<button class="lp-nodo" data-z="${z.id}" style="left:${(z.nx / 600 * 100).toFixed(2)}%;top:${(z.ny / 470 * 100).toFixed(2)}%" aria-describedby="lp-cerebro-ficha">${z.titulo}</button>`).join('')}`;

    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ficha = document.getElementById('lp-cerebro-ficha');
    let activo = null, encima = false, visible = true, turno = 0, reloj = null;
    const encender = id => {
        if (id === activo) return;
        activo = id;
        const z = CEREBRO_ZONAS.find(x => x.id === id);
        caja.querySelectorAll('[data-z]').forEach(el => {
            el.classList.toggle('activo', el.dataset.z === id);
            el.classList.toggle('conectado', !!z && el.dataset.z === z.con);
        });
        caja.classList.toggle('con-activo', !!z);
        if (!z) return;
        // La ficha cambia con un fundido corto; su hueco es fijo para que la
        // portada no salte al cambiar de apartado.
        ficha.classList.remove('visible');
        void ficha.offsetWidth;
        ficha.innerHTML = `<span class="lp-ficha-zona">${z.zona}</span><b>${z.titulo}</b><span>${z.texto}</span>`;
        ficha.classList.add('visible');
    };
    caja.querySelectorAll('.lp-nodo').forEach(n => {
        n.addEventListener('pointerenter', () => { encima = true; encender(n.dataset.z); });
        n.addEventListener('focus', () => { encima = true; encender(n.dataset.z); });
        n.addEventListener('click', () => { encima = true; encender(n.dataset.z); });
    });
    caja.addEventListener('pointerleave', () => { encima = false; });
    caja.addEventListener('focusout', () => { encima = false; });
    if (reducido) { encender(CEREBRO_ZONAS[0].id); return; }
    // Recorre los apartados solo mientras se ve y nadie lo está tocando.
    const avanzar = () => { if (!encima && visible && !document.hidden) encender(CEREBRO_ZONAS[turno++ % CEREBRO_ZONAS.length].id); };
    setTimeout(() => { avanzar(); reloj = setInterval(avanzar, 3200); }, 1400);
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(e => {
            visible = e[0].isIntersecting;
            caja.classList.toggle('quieto', !visible);
        }, { root: document.getElementById('landing-screen'), threshold: 0.05 }).observe(caja);
    }
}
montarCerebro();

// Portadas por perfil para las campañas de vídeo: appbitacora.es/estudiantes, /profes, /finanzas y /trabajo
// (cada carpeta redirige a /?perfil=...) cambian el titular de la portada y suben su bloque al principio.
// El resto de la portada es la misma. Cada una se mide en el pulso por su ?ref=.
const PORTADAS = {
    estudiantes: { titulo: 'tus estudios, <span class="login-brand-accent">sin perder el hilo.</span>', sub: 'Asignaturas, horario, exámenes y entregas en un sitio, conectados con tu calendario y tu día. Para el instituto, la carrera, la FP o las oposiciones, con pomodoro, tarjetas de repaso y tests para jugar con tus amigos.', bloque: 2 },
    profes: { titulo: 'tus clases, <span class="login-brand-accent">siempre al día.</span>', sub: 'El cuadrante de cada grupo, los días no lectivos que corren las sesiones solas, el cuaderno de notas y los deberes, junto a tu calendario y tu vida. Pásale tu programación a una IA y Bitácora la reparte por días.', bloque: 0 },
    finanzas: { titulo: 'tu dinero, <span class="login-brand-accent">a la vista.</span>', sub: 'Importa el extracto del banco y Bitácora lo ordena por categorías, lo cuadra con tu saldo real y te dice a qué ritmo gastas este mes. Con presupuestos, metas de ahorro, suscripciones vigiladas y los gastos de cada viaje aparte.', bloque: 1 },
    trabajo: { titulo: 'tu trabajo y tu vida, <span class="login-brand-accent">cada uno en su sitio.</span>', sub: 'Tu horario, turnos, reuniones y plazos en una agenda propia que entra o no en tu calendario, tu vida laboral ordenada y tu CV en PDF paso a paso.', bloque: 3 },
};
function aplicarPortadaPerfil() {
    const perfil = new URLSearchParams(location.search).get('perfil');
    const p = PORTADAS[perfil];
    if (!p) return;
    const hero = document.querySelector('#landing-screen .lp-hero-texto');
    if (!hero) return;
    // Solo cambia la línea de debajo del nombre: «bitácora.» se queda (antes se sustituía el h1 entero).
    const linea = hero.querySelector('.l3-h1-sub');
    if (linea) linea.innerHTML = p.titulo.replace('<span class="login-brand-accent">', '<span>');
    hero.querySelector('.landing-sub').textContent = p.sub;
    if (perfil === 'trabajo') lp2CambiarPerfilFig('trabajo');
    const bloques = document.querySelectorAll('#lp-funciones .lp-bloque');
    const elegido = bloques[p.bloque];
    if (elegido && p.bloque > 0) {
        bloques[0].before(elegido);
        // Mantiene la alternancia izquierda/derecha de los bloques después de mover uno.
        document.querySelectorAll('#lp-funciones .lp-bloque').forEach((b, i) => b.classList.toggle('lp-bloque-inverso', i % 2 === 1));
    }
}
aplicarPortadaPerfil();

// ------------------------------------------------------------
//  ACTUALIZACIONES (landing): lo nuevo de Bitácora, apartado a
//  apartado, con su rama y para quién es. Al añadir un apartado o algo
//  grande, se apunta aquí arriba del todo y se rehace /novedades/ con
//  «node scripts/paginas.mjs».
// ------------------------------------------------------------
const NOVEDADES = [
    { fecha: '2027-01-02', rama: 'todos', nombre: 'iPhone 3.18', para: 'quien usa la app de iPhone.', texto: 'Se pasa de inicio a plan, calendario y menú deslizando el dedo, y el mar sube y baja contigo. Más sitio en cada apartado, con los botones arriba a la derecha; en el menú, lo que más usas primero y los ajustes a mano.' },
    { fecha: '2027-01-02', rama: 'todos', nombre: 'iPhone 3.17', para: 'quien usa la app de iPhone.', texto: 'El aspecto nuevo llega al iPhone: el mar de tu día en el inicio, los iconos redondos, el menú en cuadrícula y las cuentas en mosaico. Cada cuenta se abre con su saldo y sus últimos movimientos.' },
    { fecha: '2027-01-01', rama: 'todos', nombre: 'tu día es un mar', para: 'todo el mundo.', texto: 'El inicio estrena aspecto: abajo, cada cosa de hoy es una ola a su hora y el sol va por la hora que es. Los iconos son nuevos, más redondos, y cada parte de tu vida tiene su color.' },
    { fecha: '2027-01-01', rama: 'todos', nombre: 'el planificador, tres días a la vez', para: 'quien planifica en el ordenador.', texto: 'Hoy, mañana y pasado en la misma pantalla, con las horas libres dichas en palabras. Los pendientes sin día se arrastran al hueco que quieras.' },
    { fecha: '2027-01-01', rama: 'todos', nombre: 'el móvil, renovado', para: 'quien usa Bitácora en el teléfono.', texto: 'Un gris claro nuevo y un oscuro más profundo, el menú en cuadrícula con un botón para cada apartado y las cuentas de Finanzas en un mosaico.' },
    { fecha: '2027-01-01', rama: 'finances', nombre: 'tu cartera, cuadrada al céntimo', para: 'quien invierte en carteras o fondos.', texto: 'La ficha separa lo que está en los fondos de lo que espera en efectivo, y dice cuánto ha dado cada parte. Tu IA puede reconstruir todo el recorrido con tus extractos y correos, y Bitácora te enseña lo que no cuadra.' },
    { fecha: '2027-01-01', rama: 'finances', nombre: 'lo que entra y lo que sale', para: 'quien quiere saber si le queda dinero cada mes.', texto: 'La gráfica de Finanzas gana una pestaña con tus ingresos y tus gastos mes a mes, y lo que te queda de media. Y cambia de aspecto: una sombra suave bajo la línea y la escala a un lado.' },
    { fecha: '2027-01-01', rama: 'todos', nombre: 'un asfalto más sereno', para: 'quien usa el tema oscuro en el ordenador.', texto: 'El tema oscuro pasa en el ordenador a un carbón neutro con la letra en crema. En el móvil sigue como estaba.' },
    { fecha: '2026-12-30', rama: 'todos', nombre: 'iPhone 3.14', para: 'quien usa la app de iPhone.', texto: 'Las pestañas de abajo se preparan solas y los botones responden al apoyar el dedo. Finanzas tiene botón de volver y los apartados largos se abren por partes, con la misma cabecera en todos.' },
    { fecha: '2026-12-30', rama: 'finances', nombre: 'finanzas sin repeticiones', para: 'quien usa Finanzas.', texto: 'Cada cifra sale en un solo sitio: cuánto tienes en «cuentas.», el plan del mes en «planificación.», cada movimiento en «movimientos.» y cómo vas en «resumen.», con el avance hacia tu objetivo. Tus deseos vuelven, con un aviso de si ya te llega.' },
    { fecha: '2026-12-30', rama: 'todos', nombre: 'iPhone 3.13', para: 'quien usa la app de iPhone.', texto: 'Los objetivos que se cuentan solos llegan al iPhone, con su porcentaje y lo que ha sumado cada uno. Finanzas se ordena como en el ordenador y «todo tu dinero.» gana color.' },
    { fecha: '2026-12-30', rama: 'mind', nombre: 'objetivos que avanzan solos', para: 'quien se pone metas para el año.', texto: 'Leer veinte libros, ver diez series, llegar a una cifra ahorrada o cumplir una rutina cien días: Bitácora lo cuenta con lo que ya apuntas, enseña el porcentaje y avisa al llegar. El apartado entero es nuevo, con lo conseguido por años.' },
    { fecha: '2026-12-30', rama: 'mind', nombre: 'portadas al instante', para: 'quien apunta libros, series, pelis y juegos.', texto: 'Las portadas de Ocio están ya listas cuando lo abres, también sin conexión. Las series y los videojuegos se separan por estado, con lo que estás viendo o jugando arriba.' },
    { fecha: '2026-12-30', rama: 'todos', nombre: 'documentos en carpetas, con tu IA', para: 'quien guarda contratos, facturas y seguros.', texto: 'Sube varios a la vez y ordénalos en carpetas. Si le das permiso, Claude o ChatGPT los lee, propone dónde va cada uno y guarda los datos importantes con la frase exacta del documento. Lo que no esté escrito, no entra.' },
    { fecha: '2026-12-30', rama: 'todos', nombre: 'un lector de PDF que se lee de corrido', para: 'quien lee y estudia en PDF.', texto: 'Desliza y pasas de una página a otra sin pulsar nada. La búsqueda marca solo la palabra que buscas, y va de una a otra.' },
    { fecha: '2026-12-30', rama: 'finances', nombre: 'varios activos en una cuenta', para: 'quien invierte en más de una cosa.', texto: 'La cuenta enseña cuánto pesa cada activo, del mayor al menor, y lo que tienes sin invertir.' },
    { fecha: '2026-12-30', rama: 'todos', nombre: 'iPhone 3.12', para: 'quien usa la app de iPhone.', texto: 'Al leer el código de appbitacora.es/p con la cámara, puedes abrir la app y llevar la presentación desde ella. Y tus carpetas de documentos.' },
    { fecha: '2026-12-30', rama: 'todos', nombre: 'iPhone 3.11', para: 'quien usa la app de iPhone.', texto: 'Presentar con el iPhone de mando, con tus notas y la siguiente diapositiva. Tu gente, con sus planes, regalos y cuentas. Cerrar y abrir cartas con llave, ver lo que cuesta un plan y cambiar cada cuánto se cobra una suscripción.' },
    { fecha: '2026-12-30', rama: 'finances', nombre: 'patrimonio, líquido o todo', para: 'quien mira su dinero en la gráfica.', texto: 'Tres nombres encima de la gráfica eligen qué cuenta, y la línea se vuelve a dibujar al cambiar. La cifra coincide siempre con la de tus cuentas.' },
    { fecha: '2026-12-29', rama: 'finances', nombre: 'inversiones que se entienden', para: 'quien tiene fondos, acciones o criptomonedas.', texto: 'La ficha separa lo que sube y baja de lo que da intereses. Con bitcoin o acciones ya no dibuja un futuro: enseña cómo ha ido, a qué precio recuperas lo puesto y qué pasaría si se mueve. Las cuentas, en una lista más clara, y un aviso cuando una suscripción sube de precio.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'ventanas y apartados más ordenados', para: 'todo el mundo.', texto: 'Las mismas pestañas, tarjetas, títulos y botones en toda la app, y barras de deslizar finas que no estorban. Al ocultar las cifras en Finanzas se tapan todas.' },
    { fecha: '2026-12-29', rama: 'home', nombre: 'modo cocina', para: 'quien cocina con el móvil al lado.', texto: 'La receta paso a paso, en letra grande y sin que se apague la pantalla, con avisos para los minutos que dice cada paso. Y «sacar del congelador» en tu planificador la noche antes.' },
    { fecha: '2026-12-29', rama: 'finances', nombre: 'recibos con su cargo', para: 'quien guarda facturas y tickets.', texto: 'Elige una factura y Bitácora busca su cargo por importe, fecha y nombre. Se lee en tu dispositivo, lo confirmas tú y lo que rechazas no vuelve a salir.' },
    { fecha: '2026-12-29', rama: 'work', nombre: 'un cv que no inventa', para: 'quien adapta su cv con Claude o ChatGPT.', texto: 'Cada frase adaptada va unida a la de tu perfil de la que sale. Lo que no tiene origen o trae cifras nuevas se queda fuera, y puedes volver a la tuya con un toque.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'la carta náutica de tu año', para: 'quien guarda su año en el anuario.', texto: 'Cada viaje, libro, película, serie y juego es una isla con su propia forma, en el orden en que llegaste a ella.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'presentar con el móvil de mando', para: 'quien expone en clase o en una reunión.', texto: 'Abre appbitacora.es/p en cualquier ordenador, lee el código con el móvil y elige la presentación. El móvil pasa las diapositivas y te enseña tus notas; en el ordenador no entras en tu cuenta ni queda nada.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'Claude sube archivos', para: 'quien usa Claude o ChatGPT con su bitácora.', texto: 'Presentaciones, PDF, imágenes o documentos llegan a Documentos desde la conversación, listos para abrir o presentar.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'la letra pequeña', para: 'quien firma contratos, seguros o alquileres.', texto: 'Preavisos, renovaciones y permanencias, cada uno con la frase exacta del documento. Tú los compruebas antes de que pasen al calendario.' },
    { fecha: '2026-12-29', rama: 'school', nombre: 'lector de pdf con gestos y tarjetas', para: 'quien estudia con apuntes en PDF.', texto: 'Pellizca, toca dos veces o desliza, y sigue por la página en la que lo dejaste. Selecciona una frase y hazla tarjeta de repaso.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'papelera de 30 días', para: 'todos.', texto: 'Borrar ya no pregunta: se va al momento, con «deshacer.» en el aviso, y se queda 30 días en Ajustes por si lo echas de menos.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'la app entera en el navegador del móvil', para: 'quien entra desde el teléfono sin instalarla.', texto: 'La misma versión que instalada, con su barra de abajo y su menú. Si prefieres la de antes, está al final del menú.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'buscar en todo desde el móvil', para: 'todos.', texto: 'Arriba del menú: eventos, tareas, notas, movimientos y apartados, y también preguntas sobre tus datos.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'cuéntame tu semana', para: 'quien crea su cuenta.', texto: 'La bienvenida te deja escribir lo que tienes estos días y lo coloca en su sitio. El menú empieza corto y crece cuando quieras.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'traer tareas de Todoist y TickTick', para: 'quien viene de otra app de tareas.', texto: 'Sube el CSV, mira lo que entra y elige. Repetirlo no duplica nada.' },
    { fecha: '2026-12-29', rama: 'todos', nombre: 'compartir a Bitácora desde Android', para: 'quien la tiene instalada en un Android.', texto: 'Comparte un texto o un enlace desde otra app y se abre en apuntar., listo para revisarlo.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'el anuario', para: 'quien quiere guardar su año.', texto: 'Tu año en un PDF para leer o imprimir: planes, viajes, libros, películas, rutinas y estudios. Tú eliges qué entra; el dinero y las notas empiezan apagados.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'tu gente', para: 'quien quiere cuidar a su gente.', texto: 'En Social, una ficha por persona con su cumpleaños, los planes que habéis hecho, las cuentas pendientes, tus notas y las ideas de regalo. Privada: solo la ves tú.' },
    { fecha: '2026-12-28', rama: 'home', nombre: 'la cena, según el día', para: 'quien planifica las comidas.', texto: 'En la planificación de la Despensa, junto a cada día, lo que ya tienes: un plan por la noche, una clase que acaba tarde, un turno, un viaje o una comida fuera.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'antes de irte', para: 'quien se va de viaje.', texto: 'En la ficha del viaje, todo lo que ya tenías apuntado para esas fechas: clases, turnos, exámenes, tareas, cobros, platos y paquetes. No mueve nada; lo decides tú.' },
    { fecha: '2026-12-28', rama: 'work', nombre: 'alumnos con iniciales y borrado de fin de curso', para: 'quien da clase.', texto: 'Al añadir alumnos puedes dejar solo sus iniciales con un botón y, al acabar el curso, borrar sus datos de una vez sin perder el temario.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'verificación en dos pasos', para: 'quien quiere más seguridad al entrar.', texto: 'En Ajustes, cuenta, puedes pedir un código de tu móvil además de la contraseña. Es opcional y se quita cuando quieras.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'este no es mi ordenador', para: 'quien entra desde clase, el trabajo o una biblioteca.', texto: 'Marca la casilla al entrar y, al cerrar la ventana, en ese ordenador no queda ni la sesión ni tus datos.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'enlaces de la ia: solo lectura y un año de vida', para: 'quien usa Claude o ChatGPT con su bitácora.', texto: 'En Ajustes, conexiones, «+ enlace de solo lectura» deja que una IA consulte tu bitácora sin poder tocar nada. Los enlaces duran un año: te avisamos con un mes y se renuevan con un botón, sin volver a pegarlos. Y las inversiones y todo lo que quite algo esperan tu visto bueno en la bandeja.' },
    { fecha: '2026-12-28', rama: 'finances', nombre: 'en qué se te va el dinero, sin cuenta', para: 'quien quiere mirar su extracto sin apuntarse a nada.', texto: 'Una página abierta donde eliges el extracto de tu banco (CSV o Excel) y ves en qué gastas por categoría, comercio y mes. Se lee en tu navegador con el mismo importador de la app: no se envía ni se guarda. Está al pie de la portada.' },
    { fecha: '2026-12-28', rama: 'school', nombre: 'qué nota necesito y calendario escolar', para: 'quien estudia, da clase o tiene hijos en el cole.', texto: 'Dos páginas abiertas, sin cuenta: una calcula la nota que te hace falta en lo que queda, con pesos y mínimos; la otra te da el calendario escolar de Zaragoza para el móvil. Están al pie de la portada.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'avisos dentro de la app', para: 'todos.', texto: 'La campana junta lo de hoy, lo pendiente y lo de tus amigos, dice cuántos no has visto y deja quitarlos. Y cuando un evento está a punto de empezar, sale una tarjeta arriba.' },
    { fecha: '2026-12-28', rama: 'home', nombre: 'medias estrellas y valorar sin abrir', para: 'quien apunta libros, series, películas o juegos.', texto: 'Pasa el ratón por una tarjeta de Ocio y ponle nota ahí mismo, de medio en medio punto.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'eventos que se repiten y con varios avisos', para: 'quien tiene clases, turnos o citas fijas.', texto: 'Un evento puede repetirse cada día, semana, mes o año, con hora de fin. Al cambiarlo eliges si es solo ese día o toda la serie. Los avisos se eligen por evento, de «a la hora» a una semana antes, y al guardar te dice si se pisa con otro.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'calendarios suscritos', para: 'quien sigue el calendario de su equipo, su trabajo o su universidad.', texto: 'Pega la dirección de un calendario .ics y se ve junto al tuyo, con su color, siempre al día y sin mezclarse con tus eventos. En el mes, además, puedes ver los títulos en vez de los puntos.' },
    { fecha: '2026-12-28', rama: 'home', nombre: 'suscripciones anuales y aviso antes del cobro', para: 'quien paga seguros, dominios o cuotas que no son mensuales.', texto: 'Una suscripción o un gasto fijo puede cobrarse cada mes, cada trimestre, cada año o cada varios meses. Cuenta entero en el mes que toca, ves a cuánto sale al mes y eliges con cuántos días te avisa.' },
    { fecha: '2026-12-28', rama: 'home', nombre: 'lo que ya tienes comprometido y ensayar el mes', para: 'quien quiere saber cómo acabará el mes.', texto: 'La previsión de fin de mes y «¿me lo puedo permitir?» cuentan los cobros que faltan, los gastos programados y los planes con precio, uno a uno. Con «ensayar el mes.» pruebas gastos o ingresos sin guardar nada y, si quieres, ves los precios en horas de tu trabajo.' },
    { fecha: '2026-12-28', rama: 'home', nombre: 'lo que cuesta un plan', para: 'quien quiere saber cuánto le costó un concierto o un viaje.', texto: 'Ponle un precio previsto a un evento o un viaje y une los gastos que fueron suyos. Bitácora te propone los que coinciden en fecha, concepto o lugar, y tú decides.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'herramientas para el día', para: 'quien usa el planificador.', texto: 'En el menú del planificador: lo que cabe en tus huecos, una sola cosa a pantalla completa, un cierre tranquilo para lo que quedó y la semana de mínimos. Las tareas pueden llevar cuánto duran. Nada se abre solo.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'hoy en papel', para: 'quien prefiere tachar a boli.', texto: 'El día o la semana en una hoja A4, con cuadritos y sitio para notas, lista para imprimir o guardar en PDF.' },
    { fecha: '2026-12-28', rama: 'todos', nombre: 'notas sueltas y cartas con llave', para: 'quien escribe en Bitácora.', texto: 'Notas sin día, para lo que no es de una fecha. Y si quieres, ciérralas hasta un día o hasta que apruebes, viajes o cumplas un objetivo. No es un cifrado: solo las aparta de tu vista.' },
    { fecha: '2026-12-28', rama: 'school', nombre: 'repartir el temario hasta el examen', para: 'quien prepara exámenes.', texto: 'Elige el examen y los días que estudias, y los temas que faltan se reparten hacia atrás. Lo ves antes de crear nada y se deshace con un toque.' },
    { fecha: '2026-12-16', rama: 'work', nombre: 'tablero de tareas en proyectos', para: 'quien lleva proyectos por pasos o fases.', texto: 'En la pestaña de tareas de un proyecto ya puedes alternar entre lista y tablero de columnas (pendiente, en curso y hecho, o agrupado por fase). Arrastra tarjetas entre columnas en ordenador y móvil; al completarlas se sincronizan también con el planificador.' },
    { fecha: '2026-12-16', rama: 'todos', nombre: 'tarea recurrente a rutina con un toque', para: 'quien usa el planificador y rutinas.', texto: 'Cualquier tarea recurrente tiene ahora «pasar a rutina.»: abre el editor ya relleno con su frecuencia y momento del día, quita la recurrente si quieres y te deja deshacerlo. Además, cada rutina muestra su mejor racha y el porcentaje cumplido este mes.' },
    { fecha: '2026-12-16', rama: 'work', nombre: 'agente de carrera más claro y cv en una página', para: 'quien busca empleo con Bitácora y Claude.', texto: 'Las ofertas muestran arriba un resumen por estado, filtros rápidos, el encaje en la fila y cambio de estado sin abrir la ficha. Al marcar una oferta como enviada puedes añadir un recordatorio al planificador en 7 días, y el CV enfocado para cada oferta se ajusta automáticamente a una sola página.' },
    { fecha: '2026-12-16', rama: 'todos', nombre: 'visor, editor y anotaciones de pdf en documentos', para: 'quien guarda apuntes, contratos o justificantes.', texto: 'Pulsa cualquier PDF en Documentos para abrirlo dentro de Bitácora con miniaturas, zoom y búsqueda de texto. Desde «editar.» puedes reordenar, girar, borrar, extraer o unir páginas, añadir texto y firmar; desde «anotar.» puedes resaltar y dibujar a mano alzada en una capa aparte sin alterar el original.' },
    { fecha: '2026-12-16', rama: 'todos', nombre: 'selector de tema pulido e iconos completos', para: 'quien personaliza su bitácora.', texto: 'El selector de tema muestra mini-páginas reales de cada tema con marca de elegido y explica cómo desbloquear los temas especiales. Todos los apartados de la barra, el menú y el móvil estrenan los iconos sólidos estilo reloj de arena.' },
    { fecha: '2026-12-15', rama: 'todos', nombre: 'ajustes reordenados y selector visual de tema', para: 'quien personaliza su bitácora.', texto: 'Apariencia sube arriba del todo con miniaturas visuales de cada tema. En Ajustes: «claude y chatgpt.» y «solucionador de errores.» pasan a desplegables limpios, «copias semanales.» te deja volver a una semana anterior y ya puedes exportar o corregir cualquier apartado concreto.' },
    { fecha: '2026-12-14', rama: 'todos', nombre: 'finanzas más claras y fondo remunerado', para: 'quien lleva sus ahorros e inversiones.', texto: 'Tu fondo de emergencia ya puede vivir en una cuenta remunerada con seguimiento de intereses y retenciones sin contar como ingreso del mes. Además: cuentas operativas nuevas, selector de cuentas en la gráfica, desglose clicable en variación mes a mes, rentabilidades en «tus activos.» con histórico y resumen fiscal orientativo.' },
    { fecha: '2026-12-14', rama: 'todos', nombre: 'tu ia toca tus presupuestos', para: 'quien planifica el mes con Claude o ChatGPT.', texto: 'Por el conector, tu IA ya puede ver y cambiar la planificación del mes en Finanzas: poner o quitar presupuestos por categoría, cambiar el sueldo o copiar el mes anterior. Se aplica sola y se deshace desde la bandeja; un mes cerrado no lo toca.' },
    { fecha: '2026-12-12', rama: 'todos', nombre: 'apuntar entiende mejor', para: 'quien apunta escribiendo.', texto: 'La primera palabra manda: «tarea…», «evento…», «gasto…», «cumple…», «examen…», «viaje…» o «serie…» deciden el tipo, aunque lleven una falta. Entiende mejor comas, puntos y punto y coma, abreviaturas («mañ», «el vie», «3 dic») y los cumpleaños dichos de cualquier forma, con la edad si la dices. La primera vez explica cómo escribir, y recuerda el tipo que eliges a mano.' },
    { fecha: '2026-12-11', rama: 'todos', nombre: 'un escritorio más limpio', para: 'quien usa Bitácora en el ordenador.', texto: 'Papel pasa a blancos y grises limpios y es el tema de serie. La barra lateral se funde con el contenido: arriba los apartados de cada día y, en «más apartados.», el resto, cada uno con un + para subirlo. Se puede ocultar con el botón de arriba a la izquierda, la portada te saluda y el movimiento es nuevo.' },
    { fecha: '2026-12-10', rama: 'todos', nombre: 'avisos y cumpleaños', para: 'quien quiere acordarse de todo.', texto: 'Nuevo apartado «avisos.» en la web y en el iPhone: todos los cumpleaños por orden de cercanía, con su ficha completa (también sin saber el año), y los avisos automáticos para encender o apagar uno a uno. Tu IA ya puede cambiar y borrar casi cualquier cosa de tu bitácora, y apuntar envíos, coleccionables y comidas.' },
    { fecha: '2026-12-08', rama: 'todos', nombre: 'inversiones en directo', para: 'quien invierte en acciones, fondos o cripto.', texto: 'En Finanzas, cada cuenta de inversión puede llevar sus posiciones (bitcoin, acciones, ETF, fondos) con el precio de mercado al momento, su horizonte, su riesgo y un plan. La pestaña cuentas reúne todo tu dinero, y Claude lo ve entero por el conector.' },
    { fecha: '2026-11-28', rama: 'todos', nombre: 'fecha límite en las tareas', para: 'quien tiene entregas y plazos.', texto: 'Una tarea puede hacerse un día y entregarse otro: en el formulario, «fecha límite» (con hora si quieres). Junto al título sale «entrega vie 5» o «vence hoy», y hoy «vence pronto.» recoge lo que vence en tres días aunque esté planificado más adelante. Los trabajos de Estudios van el día de entrega sin hora, con la entrega como plazo. También en la app del iPhone y por el conector.' },
    { fecha: '2026-11-28', rama: 'todos', nombre: 'rutinas con número y recurrentes más listas', para: 'quien lleva rutinas o tareas que se repiten.', texto: 'Una rutina puede tener un objetivo al día («8 vasos de agua», «20 minutos de lectura»): cada toque suma uno y cuenta como hecha al llegar. Las recurrentes cada N días pueden repetirse desde que las completas, y cualquiera puede quedarse pendiente, una sola, si no la hiciste. También en el iPhone.' },
    { fecha: '2026-11-25', rama: 'todos', nombre: 'gastos que cuadran con el banco', para: 'quien usa Finanzas o la Despensa.', texto: 'La Despensa ya no apunta gastos en Finanzas: «terminar la compra.» y el ticket guardan la compra en su historial, y el gasto real llega con el extracto del banco. Las suscripciones y los gastos fijos tampoco se apuntan solos el día de cargo: cuentan cuando llega su cargo del banco, pendiente o cobrado, o cuando los apuntas a mano. Hasta entonces salen en «próximos cargos.» y en la previsión de fin de mes, sin sumar como gasto.' },
    { fecha: '2026-11-23', rama: 'todos', nombre: 'solucionador de errores', para: 'quien necesita arreglar un error en sus datos.', texto: 'En Ajustes → herramientas, «exportar ocio.» descarga lo que tienes en Ocio, y «aplicar una corrección.» abre un archivo de corrección y enseña cada cambio, antes y después, antes de tocar nada. Solo cambia lo que sigue como estaba (lo que hayas cambiado a mano después se respeta) y la última corrección se puede deshacer. «películas en español.» busca el título con el que se estrenó en España cada película que trajo Letterboxd en inglés (y al importar de Letterboxd lo propone solo).' },
    { fecha: '2026-11-22', rama: 'todos', nombre: 'tareas conectadas', para: 'quien reparte sus tareas entre listas, proyectos y el planificador.', texto: 'Una tarea de las listas de Panorama se lleva a hoy con «→ hoy», y marcarla en el planificador la marca también en su lista (y al revés), como ya pasaba con Proyectos. Las subtareas del planificador llevan el mismo círculo y el contador «2/5», y se escriben en la propia tarea, sin ventanas. En el móvil, las listas tienen debajo de la tarea que tocas lo que en el ordenador hacen Tab y el arrastre. Y vuelve «en este día.»: un botón discreto al final del planificador de hoy con lo que pasó un día como hoy de otros años.' },
    { fecha: '2026-11-20', rama: 'todos', nombre: 'listas en panorama', para: 'quien se organiza desde el ordenador.', texto: 'Debajo de las tarjetas de Panorama, cajas de tareas con subtareas de hasta cuatro niveles. Se escribe como un esquema: Enter añade, Tab y Mayús+Tab cambian de nivel, la flecha pliega una rama y el asa arrastra una tarea a otro sitio o a otra caja. Al marcar una tarea con subtareas te pregunta si las marcas también, y lo que borras se puede deshacer. Cada título puede llevar un subrayado de color suave, y tu IA puede leerlas y cambiarlas por el conector.' },
    { fecha: '2026-11-19', rama: 'todos', nombre: 'importar extractos sin descuadres', para: 'quien importa los extractos del banco.', texto: 'Los cargos pendientes, anulados o rechazados ya no entran como hechos, aunque el banco llame «Status» a la columna. Dos compras distintas del mismo importe ya no se dan por la misma, y un apunte a mano no se va a otra cuenta solo por coincidir los céntimos: si no está claro, salud te propone unirlos. Las recargas de Revolut desde Ibercaja son traspasos aunque el banco las asiente días después. Si el archivo no deja claro el formato de fechas o importes, te lo pregunta. Y cada importación se puede quitar sola, sin tocar nada más.' },
    { fecha: '2026-11-18', rama: 'todos', nombre: 'salud de tus finanzas', para: 'quien usa Finanzas con varias cuentas o ingresos irregulares.', texto: 'Finanzas propone qué movimientos son ahorro, traspasos entre tus cuentas, inversión o devoluciones (que dejan de inflar ingresos y gastos), reúne lo que hay que revisar, avisa de casillas repetidas en el presupuesto, te dice cuántos meses cubre tu fondo y lleva una reserva para los meses flojos. En el iPhone, además, la revisión de la semana, el reparto del día de cobro, el cierre de mes, la última vez que usaste cada suscripción, la ficha de tu fondo y la espera antes de una compra grande.' },
    { fecha: '2026-11-05', rama: 'todos', nombre: 'la barra de apuntar', para: 'quien usa bitácora en el ordenador.', texto: 'Abajo, una barra para escribir lo que quieras apuntar como lo dirías, con un panel encima que enseña en directo lo que se va a crear. También busca («busca: médico esta semana», con palabras parecidas) y responde preguntas sobre tus datos. Espacio te lleva a ella.' },
    { fecha: '2026-11-05', rama: 'home', nombre: 'transporte', para: 'quien coge el bus en Zaragoza.', texto: 'Busca tu parada por su número, la calle o la línea (o las que tienes cerca), guárdala y mira cuántos minutos le quedan a cada bus, en directo. Con tu ubicación, te dice también si llegas andando.' },
    { fecha: '2026-11-04', rama: 'todos', nombre: 'ficha de tus inversiones', para: 'quien invierte cada mes.', texto: 'Cada cuenta de inversión tiene su ficha: el mes que toca (trae lo del mes anterior y lo guardas tú), el histórico con la rentabilidad de cada mes, la media y la acumulada, y cuánto tendrías en 5, 10, 15, 20 y 25 años si mantienes el ritmo, y con 50 € más al mes. Con el conector, Claude puede apuntar el resumen mensual que te manda tu banco de inversión.' },
    { fecha: '2026-11-04', rama: 'todos', nombre: 'resumen de finanzas', para: 'quien usa Finanzas.', texto: 'Finanzas abre con «resumen.»: este mes y el anterior, tu tasa de ahorro, cuándo llegarás a tu objetivo de patrimonio al ritmo que llevas, tus activos con cuánto se mueven, tus suscripciones y cómo acabarás el mes. La gráfica y las cuentas de siempre pasan a «cuentas.».' },
    { fecha: '2026-11-02', rama: 'school', nombre: 'horario en línea de tiempo', para: 'quien estudia.', texto: 'El horario semanal de Estudios es ahora una línea de tiempo por días, con la hora real. Las clases pueden llevar hora de fin y se ven como barras de lo que duran, y ya se pueden editar tocándolas.' },
    { fecha: '2026-11-02', rama: 'home', nombre: 'comparte tu despensa', para: 'quien planifica las comidas con alguien.', texto: 'En Despensa, «compartir.»: un enlace con tu lista de la compra, tus platos de la semana o las dos cosas. Quien lo abre lo mete en su Bitácora con un toque. Y los platos ya se arrastran de un día a otro.' },
    { fecha: '2026-10-30', rama: 'todos', nombre: 'gestor de suscripciones', para: 'quien usa Finanzas.', texto: 'En Finanzas, planificación: da de baja o de alta tus suscripciones sin perder su historial, y te avisa si el banco sigue cobrando una que cancelaste.' },
    { fecha: '2026-10-26', rama: 'todos', nombre: 'panorama más claro y calendario más útil', para: 'todo el mundo.', texto: 'Panorama reúne tu día en «hoy.» y deja las demás tarjetas a tu gusto. Calendario estrena una franja compacta con lo siguiente, las tareas pendientes y accesos para ver el día o apuntar.' },
    { fecha: '2026-10-26', rama: 'todos', nombre: 'tu panorama, a tu manera', para: 'todo el mundo.', texto: 'En Panorama, «editar.»: elige qué tarjetas ves y en qué orden. Hay nuevas para el dinero del mes, las rutinas de hoy, tu próximo viaje y la despensa.' },
    { fecha: '2026-10-25', rama: 'home', nombre: 'planifica lo que comes', para: 'quien hace la compra de la semana.', texto: 'En Despensa, «planificación.»: los platos de cada día (de tus recetas o a mano) y, abajo, todo lo que necesitas comprar esa semana, sin repetir, para pasarlo a la lista con un toque.' },
    { fecha: '2026-10-24', rama: 'todos', nombre: 'una guía para tu ia', para: 'quien quiere sacarle todo el partido.', texto: 'En Ajustes y en la guía: descarga un archivo con todo Bitácora y pásaselo a ChatGPT, Claude o Gemini. Te enseña a hacer cualquier cosa paso a paso y te ayuda si algo no te funciona.' },
    { fecha: '2026-10-24', rama: 'todos', nombre: 'una gráfica de dinero nueva', para: 'quien lleva sus finanzas.', texto: 'Tu patrimonio día a día, con cuánto ha cambiado en el periodo y dónde empezaste. Pasa el dedo para ver cualquier día. Y el historial de tus presupuestos, mes a mes.' },
    { fecha: '2026-10-24', rama: 'todos', nombre: 'enlaces, viajes, panorama y asignaturas, renovados', para: 'todos.', texto: 'Enlaces con buscador y favoritos; Viajes con tu próximo viaje arriba y pestañas; Panorama con tarjetas que enseñan lo que hay dentro; y la ficha de cada asignatura con próximas entregas y tu progreso.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'invita a un amigo', para: 'quien quiere compartir bitácora.', texto: 'En Ajustes → cuenta tienes tu código y tu enlace: cuando entra, los dos desbloqueáis el tema «oliva.».' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'todas tus tareas en el inicio del móvil', para: 'quien se organiza desde el móvil.', texto: 'El inicio enseña también las tareas sin día, con su «→ hoy». Lo que marcas como hecho se queda a la vista media hora, por si fue sin querer, y luego se va; «ver las hechas.» lo trae de vuelta.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'tu mes, en una tarjeta', para: 'quien quiere enseñar su mes.', texto: 'En Panorama → «tu mes.», una imagen vertical con tus planes, viajes, lecturas, tareas y rutinas del mes, lista para stories. Quitas lo que no quieras enseñar antes de guardarla.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'ajustes, con buscador', para: 'todos.', texto: 'Ajustes tiene un buscador y un índice arriba, y los grupos están más ordenados. Desde Ayuda puedes poner (o quitar) la semana de ejemplo.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'una semana de ejemplo para empezar', para: 'quien acaba de llegar.', texto: 'Al crear la cuenta puedes verla con una semana inventada (una cena, un viaje, unos gastos, un examen) para ver desde el primer minuto cómo se conecta todo. «empezar con lo mío.» borra solo el ejemplo.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'menos bandeja', para: 'quien usa bitácora con Claude o ChatGPT.', texto: 'Las tareas, los exámenes y trabajos, las notas, los viajes, las suscripciones y casi todo lo que le pidas a la IA se aplica solo, con deshacer en la bandeja. Solo esperan tu visto bueno el dinero y los borrados.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'en qué se va, más claro', para: 'quien lleva sus cuentas desde el móvil.', texto: 'El reparto del gasto del mes va en una tira y una lista sobrias, con porcentajes, y puedes dejar fuera los gastos de viaje para ver tu mes normal.' },
    { fecha: '2026-10-22', rama: 'school', nombre: 'test con amigos', para: 'estudiantes y opositores.', texto: 'En Estudios → repaso → test, crea un test tipo test con tu temario (pídeselo a una IA o por el conector), practícalo a solas o compártelo con tus amigos: cada uno lo juega una vez, contra el reloj y con el teclado, y gana quien más puntos saca.' },
    { fecha: '2026-10-22', rama: 'school', nombre: 'estudios, en una sola página', para: 'quien estudia.', texto: 'Asignaturas, repaso (antes Estudiar) y carrera (antes Universidad) pasan a ser pestañas del mismo apartado.' },
    { fecha: '2026-10-22', rama: 'todos', nombre: 'el conector llega a más sitios', para: 'quien usa bitácora con Claude o ChatGPT.', texto: 'Ahora también puede organizar tus proyectos (crear, mover, quitar, fases), los hitos y el progreso de tus objetivos, tu horario y citas del trabajo y, si das clase, el cuadrante de profesorado. Todo se puede deshacer desde la bandeja.' },
    { fecha: '2026-10-19', rama: 'todos', nombre: 'bitácora sin conexión', para: 'quien la usa en el metro, en el avión o en la puerta de un concierto.', texto: 'Se abre aunque no haya red, con la copia guardada en el dispositivo. Lo que apuntes sin conexión se sube solo cuando vuelva.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'quedadas, invitaciones y listas con un enlace', para: 'quien organiza planes con gente que no usa bitácora.', texto: 'Propón fechas y que cada uno marque cuándo puede, invita a un evento y mira quién viene, comparte una lista que todos tachan o enseña el plan de un viaje. Lo abren desde WhatsApp sin cuenta ni app.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'siri y tu correo apuntan por ti', para: 'quien apunta sobre la marcha.', texto: '«Oye Siri, apunta en Bitácora» y dicta lo que sea. Y una dirección propia: reenvía la reserva de un vuelo, un hotel, unas entradas o un pedido y se apunta sola.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'lo que bitácora sabe sola', para: 'todo el mundo.', texto: 'Festivos de tu ciudad y qué día cogerte para hacer puente, la hora más barata de la luz, los partidos de tus equipos, los estrenos de tus series, la ficha del destino de cada viaje y tu día de un vistazo.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'bitácora te echa una mano', para: 'todo el mundo.', texto: 'El domingo, tu semana en un aviso. El buscador responde preguntas («¿cuánto gasté en gasolina en septiembre?»), Finanzas te dice si te puedes permitir algo, avisa suave al acercarte a un presupuesto y detecta suscripciones en el banco, y una semana antes de cada cumpleaños tienes la tarea de pensar el regalo.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'traspasos solos entre tus cuentas', para: 'quien reparte el sueldo entre varias cuentas.', texto: 'Al importar, la transferencia que sale de una cuenta y entra en otra tuya queda como traspaso, sin contar como ingreso ni gasto. Y lo apuntado a mano ya no se duplica con el cargo del banco.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'finanzas más completas en el móvil', para: 'quien lleva sus cuentas desde el móvil.', texto: 'El ritmo del mes frente al anterior, en qué se va el dinero y los próximos cargos. La semana del inicio pasa como un carrusel, las pestañas cambian con animación y los iconos de categorías son nuevos.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'semanas con el dedo y apuntar ocio', para: 'quien usa bitácora en el móvil.', texto: 'En el inicio del móvil, desliza la semana para ir a la siguiente o a la anterior (en la vista de mes, cambia de mes). Apuntar entiende «serie …», «peli …», «libro …» y «evento …», el horario de Estudios se ve por días y la app se pone al día sola al volver a ella.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'importar el excel del banco', para: 'quien lleva sus cuentas en finanzas.', texto: 'El extracto de Ibercaja, Santander y otros bancos se importa tal cual lo descargas en Excel, también desde el móvil, aunque traiga arriba los datos de la cuenta.' },
    { fecha: '2026-10-17', rama: 'todos', nombre: 'apuntar, más listo', para: 'quien apunta al vuelo.', texto: 'Varias cosas en una frase, y cada una a su sitio: exámenes y entregas en su asignatura, cumpleaños, lo que se repite, clases, viajes, gastos con su categoría y lo que falta en casa.' },
    { fecha: '2026-10-17', rama: 'home', nombre: 'recetas', para: 'quien cocina y hace la compra.', texto: 'Tus recetas con sus ingredientes y lo que te cuestan según tus tickets; con un toque, lo que falte pasa a la lista de la compra.' },
    { fecha: '2026-10-17', rama: 'todos', nombre: 'tema pizarra', para: 'quien quiere un tono frío y sereno.', texto: 'Un cuarto tema: gris azulado de pizarra con tinta azul marino. Se elige en Ajustes o en el menú del móvil.' },
    { fecha: '2026-10-17', rama: 'home', nombre: 'despensa', para: 'quien quiere saber lo que gasta en el súper.', texto: 'Pásale el ticket a Claude o ChatGPT y Bitácora guarda cada precio y su tienda, separa lo que estaba en la lista de lo que añadiste allí y aprende dónde te sale más barato.' },
    { fecha: '2026-10-16', rama: 'todos', nombre: 'tu calendario en otras apps', para: 'quien usa Google o el Calendario del iPhone.', texto: 'Suscríbete a Bitácora desde tu calendario de siempre: eventos, cumpleaños y viajes, al día solos.' },
    { fecha: '2026-10-16', rama: 'work', nombre: 'proyectos', para: 'quien tiene algo entre manos.', texto: 'Cada proyecto con su siguiente paso a la vista, la colina para saber dónde está, tareas por fases que van al planificador y un diario.' },
    { fecha: '2026-10-16', rama: 'todos', nombre: 'nueva versión móvil', para: 'todos.', texto: 'Barra de pestañas, tu semana y tu día como un horario, y el tamaño de letra a tu gusto.' },
    { fecha: '2026-10-16', rama: 'todos', nombre: 'calendarios', para: 'todos.', texto: 'Trae tu calendario de Google, Apple u Outlook, o el de tu equipo o tu universidad, con un archivo o un enlace.' },
    { fecha: '2026-10-15', rama: 'school', nombre: 'estudiar', para: 'estudiantes y opositores.', texto: 'Pomodoro, el día dividido en temas, el temario por asignaturas y tarjetas de repaso espaciado al estilo Anki.' },
    { fecha: '2026-10-15', rama: 'home', nombre: 'compra', para: 'quien hace la compra.', texto: 'Listas que se ordenan solas por secciones del súper, con lo de siempre a un toque y el gasto directo a Finanzas.' },
    { fecha: '2026-10-15', rama: 'todos', nombre: 'rutinas', para: 'todos.', texto: 'Los hábitos pasan a ser rutinas: por momentos del día, con pasos y a tu ritmo.' },
    { fecha: '2026-10-15', rama: 'todos', nombre: 'portadas en ocio', para: 'quien lee, ve series o juega.', texto: 'Libros, películas, series y juegos con su portada, encontrada sola.' },
    { fecha: '2026-10-09', rama: 'school', nombre: 'profesorado', para: 'docentes.', texto: 'El cuadrante del curso con todas tus clases, cuaderno de notas, deberes y lo que no das en su día, a pendientes.' },
    { fecha: '2026-10-09', rama: 'work', nombre: 'agenda laboral', para: 'quien trabaja con horario o citas.', texto: 'Tu horario y tus citas de trabajo, aparte y, si quieres, dentro de tu calendario.' },
    { fecha: '2026-10-07', rama: 'school', nombre: 'universidad', para: 'universitarios.', texto: 'Tu carrera por cuatrimestres: créditos, media, fechas de exámenes y la nota que necesitas para aprobar.' },
    { fecha: '2026-10-07', rama: 'work', nombre: 'crear mi cv', para: 'quien busca trabajo.', texto: 'Un asistente por pasos que convierte tu historial de Empleo en un CV en PDF, limpio y de una página.' },
    { fecha: '2026-10-07', rama: 'todos', nombre: 'social', para: 'quien comparte planes.', texto: 'Gastos compartidos al estilo Tricount, eventos con amigos y vuestras recomendaciones.' },
    { fecha: '2026-10-07', rama: 'home', nombre: 'envíos', para: 'quien compra por internet.', texto: 'Tus pedidos y por dónde van, actualizados solos.' },
    { fecha: '2026-10-06', rama: 'mind', nombre: 'conexiones', para: 'quien quiere un segundo cerebro.', texto: 'Cómo se relacionan tus viajes, personas, lugares, etiquetas y notas.' },
    { fecha: '2026-10-06', rama: 'todos', nombre: 'método', para: 'quien persigue un objetivo.', texto: 'Objetivos con el método Harada, un paso kaizen y revisión semanal.' },
    { fecha: '2026-10-06', rama: 'todos', nombre: 'documentos', para: 'todos.', texto: 'Garantías, contratos, seguros y el DNI con su caducidad: Bitácora te avisa a tiempo.' },
    { fecha: '2026-10-06', rama: 'todos', nombre: 'bitácora en el móvil', para: 'todos.', texto: 'Una app propia en la pantalla de inicio, rápida y pensada para el dedo.' },
    { fecha: '2026-10-05', rama: 'todos', nombre: 'avisos', para: 'todos.', texto: 'El resumen de la mañana y un aviso antes de cada evento, en el móvil.' },
    { fecha: '2026-10-03', rama: 'todos', nombre: 'claude y chatgpt', para: 'quien usa IA.', texto: 'Conecta tu Bitácora y pídele cosas hablando: apuntar, consultar, planificar.' },
    { fecha: '2026-10-01', rama: 'todos', nombre: 'entradas con qr', para: 'quien va a conciertos, cine o partidos.', texto: 'Guarda la entrada de un evento y enséñala sin conexión.' },
    { fecha: '2026-09-30', rama: 'todos', nombre: 'patrones', para: 'todos.', texto: 'Panorama encuentra relaciones entre tus apartados: cómo duermes, gastas o rindes según el día.' },
    { fecha: '2026-09-21', rama: 'todos', nombre: 'finanzas', para: 'todos.', texto: 'Importa el extracto del banco, cuadra con tu saldo real y sabe a qué ritmo gastas.' },
    { fecha: '2026-09-17', rama: 'todos', nombre: 'viajes', para: 'quien viaja.', texto: 'Cada viaje con reservas, lugares, itinerario, mapa, documentos y lo que gastaste.' },
    { fecha: '2026-07-28', rama: 'todos', nombre: 'bitácora', para: 'todos.', texto: 'El comienzo: calendario, planificador, eventos, ocio y notas, en un solo sitio.' },
];

// Se pintan las primeras y el resto al pedirlas: pintar todo el histórico de una vez hacía lenta la apertura.
// ============================================================
//  PORTADA v3: el cuaderno con separadores. La frase del separador
//  abierto pasa por el intérprete real de «apuntar.» (js/apuntar.js, que
//  se baja al tocar la frase) y cada pieza vuela, como un punto, al
//  separador donde va. Al cargar se escribe sola una frase de ejemplo
//  hasta que la persona toca el campo. Con «reducir movimiento», nada viaja.
// ============================================================
(function () {
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hero = document.querySelector('.l3-hero');
    const campo = document.getElementById('l3-frase');
    const lista = document.getElementById('l3-piezas');
    if (!hero || !campo || !lista) return;
    document.documentElement.classList.add('l3-js');
    document.body.classList.add('l3-js');

    if (new URLSearchParams(location.search).get('perfil')) hero.classList.add('l3-perfil');
    try {
        if (Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k))) {
            const e = document.getElementById('l3-top-entrar');
            if (e) e.textContent = 'abrir mi bitácora.';
        }
    } catch (_) { }
    // Quien llega desde la app («← volver.» abre /?portada) tiene siempre a mano la vuelta.
    if (new URLSearchParams(location.search).has('portada')) {
        const e = document.getElementById('l3-top-entrar');
        if (e) e.textContent = 'volver a mi bitácora.';
        document.documentElement.classList.add('l3-desde-app');
    }
    const lasCarpetas = [...document.querySelectorAll('#l3-carpetas .l3-carpeta')];
    // Entrada: las letras del nombre suben desde su renglón, el punto llega rodando y
    // luego se colocan las carpetas, de la de atrás a la de delante, como quien las deja una sobre otra.
    const marca = hero.querySelector('.l3-marca-h');
    const puntoH = marca?.querySelector('.l3-punto-h');
    if (marca && marca.firstChild?.nodeType === 3) {
        const palabra = marca.firstChild.textContent.trim();
        const letras = document.createElement('span');
        letras.className = 'l3-letras';
        letras.setAttribute('aria-hidden', 'true');
        letras.innerHTML = [...palabra].map(l => '<span>' + l + '</span>').join('');
        const sr = document.createElement('span');
        sr.className = 'l3-sr';
        sr.textContent = palabra;
        marca.firstChild.replaceWith(sr, letras);
        if (!reducido) {
            [...letras.children].forEach((l, i) => l.animate(
                [{ transform: 'translateY(105%)' }, { transform: 'none' }],
                { duration: 900, delay: 80 + i * 45, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' }));
            // El punto entra rodando desde el borde de la pantalla por detrás de las letras (van por encima) y se
            // para en su sitio frenando, sin botes. Las vueltas salen de la distancia, como una bola de verdad.
            if (puntoH) {
                const r = puntoH.getBoundingClientRect();
                const d = r.right + 12;
                const vueltas = (d / (Math.PI * (r.width || 16))).toFixed(2);
                puntoH.animate([
                    { transform: `translateX(${-d}px) rotate(${-vueltas}turn)` },
                    { transform: 'none' },
                ], { duration: 1700, delay: 200, easing: 'cubic-bezier(.25, .8, .25, 1)', fill: 'backwards' });
            }
        }
    }
    requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('listo')));

    // Sin el intérprete (aún sin bajar o sin red), estas tres frases ya vienen partidas.
    const EJEMPLOS = [
        { frase: 'dentista el martes a las 10. 12 € de gasolina. comprar pan', piezas: [['evento', 'Dentista', 'martes, 10:00'], ['gasto', 'Gasolina', '12,00 €'], ['compra', 'Pan', 'despensa']] },
        { frase: 'cena con ana el viernes a las 21. examen de estadística el 20 de enero', piezas: [['evento', 'Cena con ana', 'viernes, 21:00'], ['examen', 'Estadística', '20 de enero']] },
        { frase: 'gimnasio los lunes y jueves a las 19. 24 euros en el super. llamar a mamá', piezas: [['recurrente', 'Gimnasio', 'lunes y jueves, 19:00'], ['gasto', 'Super', '24,00 €'], ['tarea', 'Llamar a mamá', 'hoy']] },
    ];
    const DESTINO = { evento: 'hoy', tarea: 'hoy', recurrente: 'rutinas', cumple: 'hoy', nota: 'panorama', viaje: 'panorama', gasto: 'dinero', ingreso: 'dinero', compra: 'despensa', examen: 'estudios', trabajo: 'estudios', clase: 'estudios' };
    const NOMBRE = { evento: 'calendario.', tarea: 'planificador.', recurrente: 'rutinas.', cumple: 'cumpleaños.', nota: 'notas.', viaje: 'viajes.', gasto: 'finanzas.', ingreso: 'finanzas.', compra: 'despensa.', examen: 'estudios.', trabajo: 'estudios.', clase: 'horario.' };

    let tocado = false;
    let tanda = 0;
    // El cursor de mentira sigue al texto mientras se escribe solo: así se lee como un campo donde se escribe.
    const vivoCaja = campo.closest('.l3-vivo');
    const form = campo.closest('form');
    const aro = document.createElement('span'), cursor = document.createElement('span');
    aro.className = 'l3-aro'; cursor.className = 'l3-cursor';
    aro.setAttribute('aria-hidden', 'true'); cursor.setAttribute('aria-hidden', 'true');
    form?.append(aro, cursor);
    const regla = document.createElement('canvas').getContext('2d');
    function moverCursor() {
        if (tocado || !form) return;
        const cs = getComputedStyle(campo);
        regla.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        campo.scrollLeft = campo.scrollWidth;
        const max = campo.clientWidth - 12;
        cursor.style.left = Math.min(40 + regla.measureText(campo.value).width, max) + 'px';
    }
    function medirBoton() { form?.style.setProperty('--boton', (form.querySelector('.l3-apuntar-btn')?.offsetWidth || 100) + 10 + 'px'); }
    medirBoton();

    function pintar(piezas) {
        const mia = ++tanda;
        lista.innerHTML = '';
        piezas.forEach(([tipo, titulo, cuando], i) => {
            const li = document.createElement('li');
            li.className = 'l3-pieza';
            li.dataset.sep = DESTINO[tipo] || 'hoy';
            li.innerHTML = '<span class="l3-pieza-punto"></span><span><b></b>, <span class="l3-pieza-c"></span></span><span class="l3-pieza-a">va a <em></em></span>';
            li.querySelector('b').textContent = titulo;
            li.querySelector('.l3-pieza-c').textContent = cuando;
            li.querySelector('em').textContent = NOMBRE[tipo] || 'planificador.';
            lista.appendChild(li);
            setTimeout(() => {
                if (mia !== tanda) return;
                li.classList.add('visto');
                setTimeout(() => { if (mia === tanda) volar(li, DESTINO[tipo] || 'hoy'); }, 420);
            }, reducido ? 0 : 140 + i * 160);
        });
    }

    function volar(li, sep) {
        const destino = document.querySelector(`.l3-carpeta[data-sep="${sep}"] .l3-pesta`);
        const origen = li.querySelector('.l3-pieza-punto');
        if (!destino || !origen || reducido || !li.offsetParent) return;
        const a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect();
        if (b.bottom < 0 || a.top > innerHeight) return;
        // Su carpeta aún está más abajo: el punto baja hasta el borde de la pantalla, hacia ella, y se apaga.
        const lejos = b.top > innerHeight - 10;
        const p = document.createElement('span');
        p.className = 'l3-volando';
        p.style.background = getComputedStyle(destino).getPropertyValue('--sc') || '';
        p.style.left = a.left + 'px';
        p.style.top = a.top + 'px';
        document.body.appendChild(p);
        const dx = b.left + b.width / 2 - a.left - 6, dy = (lejos ? innerHeight + 16 : b.top + b.height / 2) - a.top - 6;
        const anim = p.animate([
            { transform: 'translate(0,0) scale(1)' },
            { transform: `translate(${dx * .5}px, ${dy * .5 - 60}px) scale(1.6)`, offset: .55 },
            { transform: `translate(${dx}px, ${dy}px) scale(.6)`, opacity: lejos ? 0 : .9 },
        ], { duration: lejos ? 820 : 720, easing: 'cubic-bezier(.5,0,.2,1)' });
        anim.onfinish = () => {
            p.remove();
            if (lejos) return;
            if (destino.classList.contains('on')) return;
            destino.animate([{ transform: 'none' }, { transform: 'translateY(-6px)', offset: .4 }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.45, 0, .2, 1)' });
        };
    }

    // El intérprete de verdad: el mismo archivo que usa la app, con lo mínimo que necesita alrededor.
    let interprete = null, interpreteListo = false;
    function cargarInterprete() {
        if (interprete) return interprete;
        const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const falta = { apartadoVisible: () => true, currentPlannerDayKey: hoy, todayISO: hoy, isoLocal: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), stripAccents: s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''), categories: [], entries: [], studies: { subjects: [] }, financePro: { categories: [], accounts: {} } };
        Object.keys(falta).forEach(k => { if (!(k in window)) window[k] = falta[k]; });
        interprete = new Promise((ok, mal) => {
            const s = document.createElement('script');
            s.src = 'js/apuntar.js' + (document.querySelector('script[src*="landing.js"]')?.src.match(/\?v=[^&]+/)?.[0] || '');
            s.onload = () => (typeof apuntarTrocear === 'function' ? (interpreteListo = true, ok()) : mal());
            s.onerror = mal;
            document.head.appendChild(s);
        });
        return interprete;
    }

    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    function cuandoDe(r) {
        const partes = [];
        if (r.fecha && r.fechaDicha) {
            const d = new Date(r.fecha + 'T12:00:00');
            const dias = Math.round((d - new Date(new Date().toDateString())) / 864e5);
            partes.push(dias >= 0 && dias < 7 ? DIAS[d.getDay()] : d.getDate() + ' de ' + MESES[d.getMonth()]);
        }
        if (r.hora) partes.push(r.hora);
        if (r.importe) partes.push(r.importe.toFixed(2).replace('.', ',') + '\u00a0€');
        return partes.join(', ') || 'hoy';
    }

    async function interpretar(frase) {
        const ejemplo = EJEMPLOS.find(e => e.frase === frase.trim());
        if (ejemplo) return ejemplo.piezas;
        try {
            await cargarInterprete();
            return apuntarTrocear(frase).slice(0, 4).map(t => {
                const r = interpretarApunte(t);
                let tipo = 'tarea';
                try { tipo = apuntarTipo(r); } catch (_) { }
                return [tipo, r.titulo || t, cuandoDe(r)];
            });
        } catch (_) {
            return [['tarea', frase.slice(0, 60), 'hoy']];
        }
    }

    window.l3Apuntar = async function (e) {
        e.preventDefault();
        tocado = true;
        vivoCaja?.classList.add('tocado');
        const frase = campo.value.trim();
        if (!frase) { campo.focus(); return; }
        pintar(await interpretar(frase));
    };

    // Escribe sola los ejemplos, uno tras otro, hasta que la persona toca el campo.
    function escribir(n) {
        if (tocado) return;
        const { frase, piezas } = EJEMPLOS[n % EJEMPLOS.length];
        if (reducido) { campo.value = frase; pintar(piezas); return; }
        let i = 0;
        campo.value = '';
        moverCursor();
        lista.querySelectorAll('.l3-pieza').forEach(li => li.classList.add('viejo'));
        // Con el intérprete ya bajado, la lista se va rellenando mientras se escribe, como en la app.
        const vivo = async () => { const mio = ++pedido; const p = await interpretar(campo.value); if (mio === pedido && !tocado) pintarVivo(p); };
        const paso = () => {
            if (tocado) return;
            campo.value = frase.slice(0, ++i);
            moverCursor();
            if (interpreteListo && /[ .]/.test(frase[i] || '') && i > 6) vivo();
            if (i < frase.length) return setTimeout(paso, 34 + Math.random() * 34);
            if (!interpreteListo) pintar(piezas);
            else {
                pintarVivo(piezas);
                const mia = tanda;
                [...lista.children].forEach((li, k) => setTimeout(() => { if (mia === tanda && !tocado) volar(li, DESTINO[li.dataset.tipo] || 'hoy'); }, 380 + k * 160));
            }
            setTimeout(() => escribir(n + 1), 5200);
        };
        setTimeout(paso, 300);
    }
    // En directo: mientras se escribe, cada trozo se interpreta y se coloca en la lista sin volar (volar es al
    // pulsar intro). Las filas que siguen igual no se tocan; las nuevas entran suaves y las que sobran se van.
    function fila(li, [tipo, titulo, cuando]) {
        li.querySelector('b').textContent = titulo;
        li.querySelector('.l3-pieza-c').textContent = cuando;
        li.querySelector('em').textContent = NOMBRE[tipo] || 'planificador.';
        li.dataset.tipo = tipo;
        li.dataset.sep = DESTINO[tipo] || 'hoy';
    }
    function pintarVivo(piezas) {
        ++tanda;
        lista.querySelectorAll('.l3-pieza.viejo').forEach(li => li.classList.remove('viejo'));
        const filas = [...lista.children];
        piezas.forEach((p, i) => {
            let li = filas[i];
            if (!li) {
                li = document.createElement('li');
                li.className = 'l3-pieza visto';
                li.innerHTML = '<span class="l3-pieza-punto"></span><span><b></b>, <span class="l3-pieza-c"></span></span><span class="l3-pieza-a">va a <em></em></span>';
                lista.appendChild(li);
                if (!reducido) li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' });
            } else if (!li.querySelector('.l3-pieza-c')) {
                li.innerHTML = '<span class="l3-pieza-punto"></span><span><b></b>, <span class="l3-pieza-c"></span></span><span class="l3-pieza-a">va a <em></em></span>';
            }
            li.classList.add('visto');
            const antes = li.textContent;
            fila(li, p);
            if (antes !== li.textContent && filas[i] && !reducido) li.querySelector('em').animate([{ opacity: .3 }, { opacity: 1 }], { duration: 260 });
        });
        filas.slice(piezas.length).forEach(li => {
            if (reducido) return li.remove();
            li.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 180, easing: 'ease-in' }).onfinish = () => li.remove();
        });
    }
    let enVivo = null, pedido = 0;
    campo.addEventListener('input', () => {
        if (!tocado) return;
        clearTimeout(enVivo);
        enVivo = setTimeout(async () => {
            const frase = campo.value.trim(), mio = ++pedido;
            const piezas = frase ? await interpretar(frase) : [];
            if (mio === pedido) pintarVivo(piezas);
        }, 140);
    });
    const parar = () => { if (tocado) return; tocado = true; vivoCaja?.classList.add('tocado'); cargarInterprete().catch(() => { }); };
    document.querySelector('.l3-ejemplos')?.addEventListener('click', e => {
        const b = e.target.closest('button[data-frase]');
        if (!b) return;
        parar();
        campo.value = b.dataset.frase;
        campo.dispatchEvent(new Event('input'));
        campo.focus({ preventScroll: true });
    });
    campo.addEventListener('focus', () => { parar(); campo.select(); });
    campo.addEventListener('pointerdown', parar);
    setTimeout(() => escribir(0), reducido ? 0 : 1500);
    (window.requestIdleCallback || setTimeout)(() => cargarInterprete().catch(() => { }), { timeout: 3000 });

    const monton = document.getElementById('l3-carpetas');
    const pista = document.getElementById('l3-pista');
    const sube = 'cubic-bezier(.22, 1, .36, 1)';
    // Dos bloques por hoja (el texto y la pieza de la app): animar cada línea por separado creaba una capa por
    // elemento y daba tirones en el móvil.
    function entrarHoja(hoja, retraso) {
        if (reducido || !hoja) return;
        [...hoja.children].forEach((el, j) => el.animate(
            [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
            { duration: 560, delay: retraso + j * 80, easing: sube, fill: 'backwards' }));
    }
    // La barra de arriba (y «novedades.» del pie) bajan deslizando hasta su sección.
    document.querySelectorAll('.l3-top-nav a[href^="#"], .l3-pie a[href^="#"]').forEach(a => a.addEventListener('click', e => {
        const destino = document.querySelector(a.getAttribute('href'));
        if (!destino) return;
        e.preventDefault();
        pista?.classList.add('fuera');
        destino.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'start' });
    }));
    // Tocar una pestaña lleva a su carpeta: el scroll justo donde se ha posado y aún no la tapa la siguiente.
    // Cada carpeta lleva delante una marca sin altura que no es sticky: de ella sale su sitio en la página.
    lasCarpetas.forEach(c => { const m = document.createElement('i'); m.className = 'l3-marca-c'; m.setAttribute('aria-hidden', 'true'); c.before(m); });
    function irACarpeta(c) {
        const marca = c.previousElementSibling;
        const arriba = parseFloat(getComputedStyle(c).top) || 0;
        const y = marca.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(c).marginTop) - arriba + 2;
        scrollTo({ top: Math.max(0, y), behavior: reducido ? 'auto' : 'smooth' });
    }
    monton?.addEventListener('click', e => {
        const t = e.target.closest('.l3-pesta');
        if (t) irACarpeta(t.parentElement);
    });
    // Entrada: la carpeta de «apuntar.» sube y se asienta después del nombre; luego llegan su texto y el campo.
    if (monton && !reducido) {
        lasCarpetas[0].animate([{ transform: 'translateY(56px)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'none', opacity: 1 }],
            { duration: 900, delay: 620, easing: sube, fill: 'backwards' });
        entrarHoja(lasCarpetas[0].querySelector('.l3-hoja'), 900);
    }

    // El montón: cada carpeta se posa un --paso más abajo que la anterior. Con su altura natural, todas igual de
    // altas (la más alta manda) para que la de debajo no asome por abajo, y sin pasar de lo que cabe en pantalla: si
    // no cabe, fuera las listas; si aún no cabe, esa carpeta se posa más arriba para verla entera antes de taparla.
    // Las pestañas, una al lado de otra a lo ancho; si no caben, todas en el mismo sitio (.misma).
    const heroPista = document.getElementById('l3-hero-pista');
    let medirPend = 0;
    function medirMonton() {
        if (!monton || !lasCarpetas.length) return;
        monton.classList.remove('misma');
        lasCarpetas.forEach((c, i) => { c.classList.remove('justo'); c.style.removeProperty('--alto'); c.style.removeProperty('--top'); c.style.setProperty('--i', i); });
        const pestas = lasCarpetas.map(c => c.querySelector('.l3-pesta'));
        pestas.forEach(p => p.style.removeProperty('--tx'));
        const anchos = pestas.map(p => p.offsetWidth);
        const libre = monton.clientWidth - 36 - anchos.reduce((x, y) => x + y, 0);
        if (innerWidth < 900 || libre < (anchos.length - 1) * 4) monton.classList.add('misma');
        else {
            const hueco = Math.min(libre / (anchos.length - 1), 56);
            let x = 18;
            pestas.forEach((p, i) => { p.style.setProperty('--tx', x + 'px'); x += anchos[i] + hueco; });
        }
        const cs = getComputedStyle(monton);
        const arriba = parseFloat(cs.getPropertyValue('--arriba')) || 106, paso = parseFloat(cs.getPropertyValue('--paso')) || 14;
        const tops = lasCarpetas.map((c, i) => arriba + i * paso);
        const cabe = innerHeight - tops[tops.length - 1] - 14;
        let altos = lasCarpetas.map(c => c.offsetHeight);
        lasCarpetas.forEach((c, i) => { if (altos[i] > cabe) c.classList.add('justo'); });
        altos = lasCarpetas.map(c => c.offsetHeight);
        const alto = Math.min(Math.max(...altos), cabe);
        lasCarpetas.forEach((c, i) => {
            c.style.setProperty('--alto', alto + 'px');
            if (altos[i] > alto) c.style.setProperty('--top', Math.min(tops[i], innerHeight - altos[i] - 14) + 'px');
        });
    }
    addEventListener('resize', () => { clearTimeout(medirPend); medirPend = setTimeout(medirMonton, 150); });
    // Las letras pueden llegar después de medir (no bloquean el primer pintado): solo entonces se vuelve a medir.
    document.fonts?.addEventListener?.('loadingdone', () => { medirMonton(); medirBoton(); iaMedir(); });
    medirMonton();
    // Lo que se anima dentro de una carpeta (las barras) empieza cuando la carpeta asoma.
    if ('IntersectionObserver' in window && !reducido) {
        const ver = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vista'); ver.unobserve(e.target); } }), { threshold: .3 });
        lasCarpetas.forEach(c => ver.observe(c));
    } else lasCarpetas.forEach(c => c.classList.add('vista'));
    addEventListener('scroll', () => { if (scrollY > 40) pista?.classList.add('fuera'); }, { passive: true });

    // Cómo funciona: la primera figura escribe la frase al verla y después aparece dónde va.
    const figTexto = document.querySelector('.l3-fig-texto');
    if (figTexto) {
        const frase = figTexto.dataset.texto, fig = figTexto.closest('.l3-fig');
        if (reducido || !('IntersectionObserver' in window)) { figTexto.textContent = frase; fig.classList.add('lista'); }
        else {
            const ver = new IntersectionObserver(es => {
                if (!es[0].isIntersecting) return;
                ver.disconnect();
                let i = 0;
                const paso = () => {
                    figTexto.textContent = frase.slice(0, ++i);
                    if (i < frase.length) setTimeout(paso, 38 + Math.random() * 30);
                    else setTimeout(() => fig.classList.add('lista'), 260);
                };
                setTimeout(paso, 500);
            }, { threshold: .6 });
            ver.observe(fig);
        }
    }

    // Pantallas del ordenador: dos capturas que se funden al elegir.
    const ventana = document.querySelector('.l3-ventana');
    document.querySelector('.l3-pant-botones')?.addEventListener('click', e => {
        const b = e.target.closest('button[data-pant]');
        if (!b || !ventana) return;
        b.parentElement.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
        ventana.querySelectorAll('img').forEach(img => img.classList.toggle('on', img.dataset.pant === b.dataset.pant));
    });

    // El día: hoy / mañana
    window.l3Dia = function (d) {
        const plan = document.getElementById('l3-plan');
        plan.dataset.dia = d;
        document.getElementById('l3-plan-fecha').textContent = d === 'hoy' ? 'hoy, martes.' : 'mañana, miércoles.';
        document.getElementById('l3-plan-cuenta').textContent = d === 'hoy' ? '2 de 3 hechas.' : '0 de 3 hechas.';
        document.querySelectorAll('.l3-dia-tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.d === d)));
        if (!reducido) plan.animate([{ opacity: .3, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' });
    };

    // Interruptores de apartados: toda la banda cambia
    document.querySelectorAll('.l3-banda').forEach(b => {
        const sw = b.querySelector('.l3-int');
        const cambiar = () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on)); };
        b.addEventListener('click', cambiar);
    });

    // Cierre: el correo viaja a la pantalla de alta
    window.l3Alta = function (e) {
        e.preventDefault();
        const c = document.getElementById('l3-correo').value.trim();
        try { if (c) sessionStorage.setItem('bitacora-alta-correo', c); } catch (_) { }
        goToSignup();
    };

    // Preguntas: solo una abierta
    // Solo una abierta. Al cerrarse la de arriba, la que se abre subía de golpe y se escapaba de debajo del dedo:
    // se corrige el scroll en el mismo fotograma para que la pregunta tocada no se mueva.
    document.querySelectorAll('.l3-fichas details').forEach(d => d.addEventListener('toggle', () => {
        if (!d.open) return;
        const antes = d.getBoundingClientRect().top;
        document.querySelectorAll('.l3-fichas details[open]').forEach(o => { if (o !== d) o.open = false; });
        const salto = d.getBoundingClientRect().top - antes;
        if (Math.abs(salto) > 1) scrollBy({ top: salto, behavior: 'instant' });
    }));

    // Entradas escalonadas al llegar
    const entran = document.querySelectorAll('.l3-entra, .l3-banda');
    document.querySelectorAll('.l3-dia').forEach(s => {
        [...s.querySelectorAll('h2, p, .l3-dia-plato, .l3-dia-tabs, .l3-dia-acciones, .l3-cta')].forEach((el, i) => {
            el.classList.add('l3-entra');
            el.style.setProperty('--d', (i * 70) + 'ms');
        });
    });
    document.querySelectorAll('.l3-banda').forEach((b, i) => { b.style.setProperty('--d', (i * 80) + 'ms'); b.style.setProperty('--i', i); });
    const todas = document.querySelectorAll('.l3-entra, .l3-banda');
    if (reducido || !('IntersectionObserver' in window)) todas.forEach(el => el.classList.add('visto'));
    else {
        const io = new IntersectionObserver(es => es.forEach(e => {
            if (!e.isIntersecting) return;
            e.target.classList.add('visto');
            io.unobserve(e.target);
        }), { threshold: .15, rootMargin: '0px 0px -40px 0px' });
        todas.forEach(el => io.observe(el));
    }
    void entran;

    // Al bajar: el punto gigante se desplaza y crece un poco; la barra se vuelve clara fuera de la portada
    const barra = document.querySelector('.l3-top');
    const punto = document.querySelector('.l3-punto-gigante');
    let pend = false, antes = 0;
    addEventListener('scroll', () => {
        if (pend) return;
        pend = true;
        requestAnimationFrame(() => {
            pend = false;
            const y = scrollY, h = heroPista ? heroPista.offsetTop + heroPista.offsetHeight : hero.offsetHeight;
            barra?.classList.toggle('claro', y > h - 64);
            barra?.classList.toggle('lleno', y > 20);
            // La barra se esconde al bajar y vuelve al subir: así no tapa los títulos mientras se lee.
            if (y > antes + 6 && y > 160 && !document.documentElement.classList.contains('l3-desde-app')) barra?.classList.add('oculta');
            else if (y < antes - 6 || y < 160) barra?.classList.remove('oculta');
            antes = y;
            if (punto && !reducido && hero.classList.contains('listo') && y < h) {
                punto.style.transition = 'none';
                punto.style.transform = `translate3d(${(-y * .18).toFixed(1)}px, ${(y * .32).toFixed(1)}px, 0) scale(${(1 + y / h * .25).toFixed(3)})`;
            }
        });
    }, { passive: true });
})();

// Al acercarse a crear la cuenta o a entrar (ratón, foco o dedo; también al ir a escribir el correo del cierre) se
// adelanta la descarga de los archivos de la app, que es casi todo lo que se espera después de pulsar. La lista sale del
// propio /app/, así no hay que mantenerla. No se hace con el ahorro de datos puesto, con una red muy lenta ni si el
// service worker ya los tiene guardados.
(function () {
    const red = navigator.connection;
    let hecho = false;
    async function adelantarApp() {
        if (hecho || red?.saveData || /2g/.test(red?.effectiveType || '') || navigator.serviceWorker?.controller) return;
        hecho = true;
        try {
            const html = await (await fetch('/app/')).text();
            const enlaza = document.createElement('link').relList?.supports?.('prefetch');
            new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script[src][defer], link[rel="stylesheet"][href], link[rel="preload"][href]').forEach(el => {
                // Contra la raíz: /app/ lleva <base href="/">.
                const url = new URL(el.getAttribute('src') || el.getAttribute('href'), location.origin + '/').href;
                const cors = el.hasAttribute('crossorigin');
                // Safari no conoce prefetch: ahí se piden sin más y quedan en su caché.
                if (!enlaza) { fetch(url, cors ? { credentials: 'same-origin' } : { mode: 'no-cors' }).catch(() => { }); return; }
                const l = document.createElement('link');
                l.rel = 'prefetch';
                l.as = el.localName === 'script' ? 'script' : el.getAttribute('as') || 'style';
                if (cors) l.crossOrigin = 'anonymous';
                l.href = url;
                document.head.append(l);
            });
        } catch (e) { hecho = false; }
    }
    document.querySelectorAll('.l3-cta, .l3-top-entrar, .l3-hueco').forEach(el => ['pointerenter', 'focusin', 'touchstart'].forEach(t =>
        el.addEventListener(t, adelantarApp, { passive: true })));
})();
