        // ============================================================
        //  VISOR DE PDF (pdf.js bajo demanda)
        //  Inspirado funcionalmente en Cota PDF (licencia MIT).
        //  Miniaturas laterales, zoom, salto de página y búsqueda de texto.
        // ============================================================
        let pdfEstudio = null;

        async function asegurarPdfJs() {
            if (typeof pdfjsLib === 'undefined') {
                await cargarScript(PDFJS_URL);
            }
            if (typeof pdfjsLib === 'undefined') throw new Error('No se pudo cargar pdf.js');
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }

        async function openPdfViewer(name, opts = {}) {
            const nombreVisible = String(name || 'documento.pdf').replace(/^\d{10,}_/, '');
            pdfLiberar();
            showModal(`
                <div class="pdf-studio" id="pdf-studio">
                    <button type="button" class="modal-close" title="cerrar" onclick="cerrarPdfEstudio()"><i class='ico ico-x' aria-hidden=true></i></button>
                    <div class="pdf-studio-cab">
                        <div class="pdf-studio-titulo" title="${escapeHtml(nombreVisible)}">${escapeHtml(nombreVisible)}</div>
                        <div class="pdf-studio-der">
                            <button type="button" class="pdf-btn" id="pdf-btn-anotar" onclick="pdfEstudioAlternarAnotar()">anotar.</button>
                            <button type="button" class="pdf-btn" id="pdf-btn-editar" onclick="pdfEstudioAlternarEdicion()">editar.</button>
                            ${opts.bytes ? '' : `<button type="button" class="pdf-btn" onclick="downloadDocument('${jsAttr(name)}')">descargar.</button>`}
                        </div>
                    </div>
                    <div class="pdf-studio-herr">
                        <div class="pdf-grupo" role="group" aria-label="Páginas">
                            <button type="button" onclick="pdfEstudioCambiarPagina(-1)" title="página anterior" aria-label="Página anterior"><i class="ico ico-izq" aria-hidden="true"></i></button>
                            <label class="pdf-pag-ir"><input type="number" id="pdf-pag-num" min="1" value="1" onchange="pdfEstudioIrPagina(this.value)" aria-label="Número de página"><span id="pdf-pag-total">de 1</span></label>
                            <button type="button" onclick="pdfEstudioCambiarPagina(1)" title="página siguiente" aria-label="Página siguiente"><i class="ico ico-der" aria-hidden="true"></i></button>
                        </div>
                        <label class="pdf-buscar-wrap">
                            <i class="ico ico-buscar" aria-hidden="true"></i>
                            <input type="search" id="pdf-buscar-input" class="pdf-buscar-input" placeholder="buscar en el documento..." aria-label="Buscar en el documento" oninput="pdfEstudioBuscar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();pdfEstudioSiguienteCoincidencia(event.shiftKey?-1:1);}">
                            <span class="pdf-buscar-cuenta" id="pdf-buscar-cuenta" role="status"></span>
                            <span class="pdf-buscar-ir" id="pdf-buscar-sig" style="display:none">
                                <button type="button" onclick="pdfEstudioSiguienteCoincidencia(-1)" title="anterior" aria-label="Coincidencia anterior"><i class="ico ico-izq" aria-hidden="true"></i></button>
                                <button type="button" onclick="pdfEstudioSiguienteCoincidencia(1)" title="siguiente" aria-label="Coincidencia siguiente"><i class="ico ico-der" aria-hidden="true"></i></button>
                            </span>
                        </label>
                        <div class="pdf-grupo pdf-con-dedos" role="group" aria-label="Tamaño">
                            <button type="button" onclick="pdfEstudioZoom(-0.2)" title="alejar" aria-label="Alejar"><i class="ico ico-menos" aria-hidden="true"></i></button>
                            <span class="pdf-zoom-txt" id="pdf-zoom-txt">100 %</span>
                            <button type="button" onclick="pdfEstudioZoom(0.2)" title="acercar" aria-label="Acercar"><i class="ico ico-mas" aria-hidden="true"></i></button>
                            <button type="button" class="pdf-grupo-texto" onclick="pdfEstudioAjustar()" title="ajustar al ancho">ajustar.</button>
                        </div>
                    </div>
                    <div class="pdf-studio-barra-edicion" id="pdf-barra-anotar" style="display:none">
                        <button type="button" class="pdf-btn activo" id="pdf-tool-resaltar" onclick="pdfAnotarModo('resaltar')">resaltar.</button>
                        <button type="button" class="pdf-btn" id="pdf-tool-lapiz" onclick="pdfAnotarModo('lapiz')">lápiz.</button>
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfAnotarDeshacer()">deshacer.</button>
                        <button type="button" class="pdf-btn" onclick="pdfAnotarLimpiarPagina()">limpiar pág.</button>
                        <span class="pdf-edicion-guardar">
                            <button type="button" class="pdf-btn" onclick="pdfAnotarGuardar()">guardar notas.</button>
                            <button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfAnotarExportar()">exportar con anotaciones.</button>
                        </span>
                    </div>
                    <div class="pdf-studio-barra-edicion" id="pdf-barra-edicion" style="display:none">
                        <button type="button" class="pdf-btn" onclick="pdfEditarMover(-1)">subir pág.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarMover(1)">bajar pág.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarGirar()">girar 90.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarBorrarPagina()">borrar pág.</button>
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfEditarExtraer()">extraer.</button>
                        <button type="button" class="pdf-btn" onclick="document.getElementById('pdf-unir-input').click()">unir pdf.</button>
                        <input type="file" id="pdf-unir-input" accept="application/pdf" style="display:none" onchange="pdfEditarUnir(event)">
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfEditarTexto()">añadir texto.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarAbrirFirma()">firmar.</button>
                        <span class="pdf-edicion-guardar" id="pdf-edicion-guardar" style="display:none">
                            <button type="button" class="pdf-btn" onclick="pdfEditarGuardar(false)">guardar copia.</button>
                            ${opts.bytes ? '' : `<button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfEditarGuardar(true)">sustituir original.</button>`}
                        </span>
                    </div>
                    <div class="pdf-firma-panel" id="pdf-firma-panel" style="display:none">
                        <div class="pdf-firma-cab">
                            <span>dibuja tu firma.</span>
                            <div class="pdf-studio-der">
                                <button type="button" class="pdf-btn" onclick="pdfFirmaLimpiar()">borrar.</button>
                                <button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfFirmaEstampar()">poner en esta página.</button>
                                <button type="button" class="pdf-btn" onclick="pdfFirmaCerrar()">cancelar.</button>
                            </div>
                        </div>
                        <canvas id="pdf-firma-canvas" width="420" height="140"></canvas>
                    </div>
                    <div class="pdf-studio-cuerpo">
                        <div class="pdf-seleccion" id="pdf-seleccion" hidden><button type="button" class="pdf-btn pdf-btn-principal" onpointerdown="event.preventDefault()" onclick="pdfHacerTarjeta()">hacer tarjeta de repaso.</button></div>
                        <aside class="pdf-studio-thumbs" id="pdf-studio-thumbs" aria-label="Miniaturas de páginas"></aside>
                        <div class="pdf-studio-stage" id="pdf-studio-stage" tabindex="0" role="region" aria-label="Páginas">
                            <div class="pdf-studio-cargando" id="pdf-studio-estado">cargando documento...</div>
                            <div class="pdf-canvas-wrap" id="pdf-canvas-wrap" style="display:none"></div>
                        </div>
                    </div>
                </div>
            `);
            document.querySelector('#modal-container .modal-sheet')?.classList.add('modal-sheet-pdf');
            hojaAlCerrar = pdfLiberar;
            try {
                await asegurarPdfJs();
                let bytes = opts.bytes;
                if (!bytes) {
                    const { data: { user } } = await sb.auth.getUser();
                    if (!user) throw new Error('Sesión no iniciada');
                    const { data, error } = await sb.storage.from('documents').download(`${user.id}/${name}`);
                    if (error) throw error;
                    bytes = new Uint8Array(await data.arrayBuffer());
                } else if (!(bytes instanceof Uint8Array)) {
                    bytes = new Uint8Array(bytes);
                }
                const copia = new Uint8Array(bytes);
                const pdfDoc = await pdfjsLib.getDocument({ data: copia, isEvalSupported: false }).promise;
                pdfEstudio = {
                    name,
                    nombreVisible,
                    bytes,
                    pdfDoc,
                    pagina: 1,
                    total: pdfDoc.numPages,
                    escala: 1.15,
                    textos: {},
                    coincidencias: [],
                    indiceCoincidencia: -1,
                    query: '',
                    anotando: false,
                    modoAnotar: 'resaltar',
                    anotaciones: {},
                    listas: new Map(),
                    capas: new Map(),
                    pase: 0,
                    destino: null,
                    onKey: (ev) => {
                        if (!document.getElementById('pdf-studio')) return;
                        if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
                        if (ev.key === 'ArrowRight') { ev.preventDefault(); pdfEstudioCambiarPagina(1); }
                        else if (ev.key === 'ArrowLeft') { ev.preventDefault(); pdfEstudioCambiarPagina(-1); }
                        else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); pdfEstudioZoom(0.2); }
                        else if (ev.key === '-') { ev.preventDefault(); pdfEstudioZoom(-0.2); }
                    }
                };
                window.addEventListener('keydown', pdfEstudio.onKey);
                const est = document.getElementById('pdf-studio-estado');
                const wrap = document.getElementById('pdf-canvas-wrap');
                if (est) est.style.display = 'none';
                if (wrap) wrap.style.display = '';
                pdfEstudioActualizarCab();
                await pdfAnotarCargar();
                if (!pdfEstudio) return;
                pdfGestos();
                const ancho = await pdfEscalaAncho(1);
                if (!pdfEstudio) return;
                pdfEstudio.escala = Math.min(1.15, ancho);
                await pdfMontarPaginas();
                if (!pdfEstudio) return;
                pdfEscenario()?.focus({ preventScroll: true });
                const guardada = opts.pagina || pdfPaginaGuardada(name);
                await pdfEstudioPintarPagina(guardada);
                if (guardada > 1 && !opts.pagina && pdfEstudio) showToast(`Sigues en la página ${pdfEstudio.pagina}.`);
                pdfEstudioPintarMiniaturas();
            } catch (e) {
                console.error('Error abriendo PDF:', e);
                const est = document.getElementById('pdf-studio-estado');
                if (est) est.textContent = 'no se pudo abrir el pdf: ' + (e?.message || 'error desconocido');
            }
        }

        function cerrarPdfEstudio() { closeModal(); }
        function pdfLiberar() {
            const e = pdfEstudio;
            if (!e) return;
            pdfEstudio = null;
            window.removeEventListener('keydown', e.onKey);
            document.removeEventListener('selectionchange', pdfAlSeleccionar);
            clearTimeout(pdfSeleccionTimer);
            clearTimeout(e.nitidez);
            e.medidor?.disconnect();
            document.querySelectorAll('#pdf-canvas-wrap canvas').forEach(c => { c.width = c.height = 0; });
            e.pdfDoc?.destroy().catch(() => {});
        }

        function pdfEstudioActualizarCab() {
            if (!pdfEstudio) return;
            const inp = document.getElementById('pdf-pag-num');
            const tot = document.getElementById('pdf-pag-total');
            const zt = document.getElementById('pdf-zoom-txt');
            if (inp) { inp.max = String(pdfEstudio.total); inp.value = String(pdfEstudio.pagina); }
            if (tot) tot.textContent = `de ${pdfEstudio.total}`;
            if (zt) zt.textContent = `${Math.round(pdfEstudio.escala * 100)} %`;
            document.querySelectorAll('.pdf-thumb-item').forEach(el => {
                const activa = Number(el.dataset.pag) === pdfEstudio.pagina;
                if (activa && !el.classList.contains('activo')) {
                    const tira = el.parentElement, y = el.offsetTop - tira.offsetTop;
                    if (y < tira.scrollTop || y + el.offsetHeight > tira.scrollTop + tira.clientHeight) tira.scrollTop = y - tira.clientHeight / 2 + el.offsetHeight / 2;
                }
                el.classList.toggle('activo', activa);
            });
        }

        // ---- todas las páginas en una columna: se leen deslizando ----
        // Cada página tiene su hueco con su medida desde el principio; solo se pintan las que se ven y las de al lado.
        // iOS deja en blanco un lienzo de más de 16,7 millones de píxeles y se queda sin memoria antes: con un tope, a mucho
        // zoom la página pierde algo de nitidez en vez de desaparecer.
        const PDF_MAX_PIXELES = 5_000_000, PDF_ZOOM_MIN = 0.3, PDF_ZOOM_MAX = 4, PDF_HUECO = 14;
        const pdfAcotarEscala = v => Math.max(PDF_ZOOM_MIN, Math.min(PDF_ZOOM_MAX, v));
        const pdfEscenario = () => document.getElementById('pdf-studio-stage');
        const pdfPaginaEl = p => document.getElementById('pdf-canvas-wrap')?.children[p - 1] || null;
        function pdfDensidad(ancho, alto, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
            return Math.min(dpr, Math.sqrt(PDF_MAX_PIXELES / Math.max(1, ancho * alto)));
        }

        async function pdfMontarPaginas() {
            const e = pdfEstudio, wrap = document.getElementById('pdf-canvas-wrap');
            const uno = (await e.pdfDoc.getPage(1)).getViewport({ scale: 1 });
            if (pdfEstudio !== e || !wrap) return;
            e.medidas = Array.from({ length: e.total }, () => ({ w: uno.width, h: uno.height }));
            e.listas.clear();
            e.capas.clear();
            // Al editar el PDF, lo ya pintado se queda a la vista hasta que llega lo nuevo.
            const viejas = [...wrap.children];
            wrap.replaceChildren(...e.medidas.map((_, i) => {
                const el = document.createElement('div');
                el.className = 'pdf-pagina';
                el.dataset.pag = i + 1;
                const antes = viejas[i]?.querySelector('.pdf-hoja');
                if (antes) el.append(antes);
                return el;
            }));
            pdfColocar(e);
            pdfMedirTodas(e);
        }
        function pdfColocar(e) {
            let y = 0;
            e.cajas = e.medidas.map((m, i) => {
                const c = { w: Math.round(m.w * e.escala), h: Math.round(m.h * e.escala), y }, el = pdfPaginaEl(i + 1);
                y += c.h + PDF_HUECO;
                el.style.width = c.w + 'px';
                el.style.height = c.h + 'px';
                el.querySelector('.pdf-texto-capa')?.style.setProperty('--scale-factor', e.escala);
                return c;
            });
        }
        // Cambia tamaños sin que se mueva el punto (x, y) de la pantalla; sin punto, el centro de lo que se ve.
        function pdfRecolocar(cambiar, x, y) {
            const e = pdfEstudio, stage = pdfEscenario(), r = stage.getBoundingClientRect();
            if (x === undefined) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
            const paginas = [...document.getElementById('pdf-canvas-wrap').children];
            const el = paginas.find(p => p.getBoundingClientRect().bottom > y) || paginas.at(-1);
            if (!el) return;
            const a = el.getBoundingClientRect(), fx = (x - a.left) / a.width, fy = (y - a.top) / a.height;
            cambiar();
            pdfColocar(e);
            // Las hojas del móvil llevan zoom (tamaño de letra): la pantalla y el scroll no miden igual.
            const b = el.getBoundingClientRect(), z = pdfZoomCss(stage);
            stage.scrollLeft += (b.left + fx * b.width - x) / z;
            stage.scrollTop += (b.top + fy * b.height - y) / z;
        }
        function pdfPonerMedida(e, p, page) {
            const v = page.getViewport({ scale: 1 }), m = e.medidas[p - 1];
            if (Math.abs(m.w - v.width) < 1 && Math.abs(m.h - v.height) < 1) return;
            pdfRecolocar(() => { e.medidas[p - 1] = { w: v.width, h: v.height }; });
        }
        async function pdfMedirTodas(e) {
            const doc = e.pdfDoc;
            for (let p = 2; p <= e.total; p++) {
                let page;
                try { page = await doc.getPage(p); } catch (_) { continue; }
                if (pdfEstudio !== e || e.pdfDoc !== doc) return;
                pdfPonerMedida(e, p, page);
            }
        }

        function pdfVisibles(e) {
            const stage = pdfEscenario(), desde = stage.scrollTop - PDF_HUECO, hasta = desde + stage.clientHeight + PDF_HUECO;
            const l = e.cajas.map((c, i) => c.y < hasta && c.y + c.h > desde ? i + 1 : 0).filter(Boolean);
            return l.length ? l : [e.pagina];
        }
        function pdfQueridas(e) {
            const v = pdfVisibles(e);
            return [...new Set([e.quiero, ...v, v.at(-1) + 1, v[0] - 1])].filter(p => p >= 1 && p <= e.total);
        }
        // Una página, una sola vez por escala aunque la pidan dos.
        function pdfPintarUna(e, p) {
            const escala = e.escala, clave = `${p}@${escala}`;
            if (e.listas.has(clave)) return e.listas.get(clave);
            const doc = e.pdfDoc;
            const promesa = (async () => {
                const page = await doc.getPage(p);
                if (pdfEstudio !== e || e.pdfDoc !== doc) return;
                pdfPonerMedida(e, p, page);
                const vp = page.getViewport({ scale: escala }), d = pdfDensidad(vp.width, vp.height);
                const canvas = document.createElement('canvas');
                canvas.className = 'pdf-hoja';
                canvas.width = Math.max(1, Math.floor(vp.width * d));
                canvas.height = Math.max(1, Math.floor(vp.height * d));
                await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, transform: d === 1 ? null : [d, 0, 0, d, 0, 0] }).promise;
                const el = pdfPaginaEl(p);
                if (pdfEstudio !== e || e.pdfDoc !== doc || e.escala !== escala || !el) { canvas.width = canvas.height = 0; return; }
                const antes = el.querySelector('.pdf-hoja');
                if (antes) { antes.replaceWith(canvas); antes.width = antes.height = 0; } else el.prepend(canvas);
                pdfAnotarPreparar(p);
                if (!el.querySelector('.pdf-texto-capa')) e.capas.set(p, pdfPonerTexto(e, p, page, vp, el));
            })();
            e.listas.set(clave, promesa);
            promesa.catch(() => {});
            return promesa;
        }
        async function pdfPintarVisibles() {
            const e = pdfEstudio;
            if (!e?.cajas || e.pintando) return;
            e.pintando = true;
            while (pdfEscenario()) {
                const p = pdfQueridas(e).find(x => !e.listas.has(`${x}@${e.escala}`));
                if (!p) break;
                try { await pdfPintarUna(e, p); } catch (_) { /* esa página no se puede pintar: se queda en blanco */ }
                if (pdfEstudio !== e) return;
            }
            e.pintando = false;
            if (pdfEscenario()) pdfSoltarLejanas(e);
        }
        function pdfSoltarLejanas(e) {
            const cerca = pdfQueridas(e);
            for (const clave of [...e.listas.keys()]) if (!cerca.includes(parseInt(clave, 10)) || !clave.endsWith(`@${e.escala}`)) e.listas.delete(clave);
            document.querySelectorAll('#pdf-canvas-wrap > .pdf-pagina').forEach(el => {
                const p = Number(el.dataset.pag);
                if (!el.firstChild || cerca.includes(p)) return;
                // Safari no devuelve la memoria de un lienzo suelto hasta mucho después: a cero, la suelta ya.
                el.querySelectorAll('canvas').forEach(c => { c.width = c.height = 0; });
                el.replaceChildren();
                e.capas.delete(p);
            });
        }

        function pdfAlDesplazar() {
            const e = pdfEstudio;
            if (!e || e.fotograma) return;
            e.fotograma = requestAnimationFrame(() => {
                e.fotograma = 0;
                const stage = pdfEscenario();
                if (pdfEstudio !== e || !e.cajas || !stage) return;
                pdfPintarVisibles();
                if (e.destino !== null) {
                    if (Math.abs(stage.scrollTop - e.destino) < 2 || Date.now() > e.destinoHasta) e.destino = null;
                    return;
                }
                const linea = stage.scrollTop + stage.clientHeight * .4, fin = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2;
                const n = e.cajas.findIndex(c => c.y + c.h + PDF_HUECO > linea);
                const p = fin || n < 0 ? e.total : n + 1;
                if (p !== e.pagina) pdfPonerPagina(e, p);
            });
        }
        function pdfPonerPagina(e, p) {
            e.pagina = e.pintada = p;
            pdfEstudioActualizarCab();
            clearTimeout(e.recordar);
            e.recordar = setTimeout(() => pdfRecordarPagina(e.name, p, e.total), 300);
        }
        function pdfDeslizarA(e, y, suave) {
            const stage = pdfEscenario();
            e.destino = Math.max(0, Math.min(Math.round(y), stage.scrollHeight - stage.clientHeight));
            e.destinoHasta = Date.now() + 700;
            if (Math.abs(stage.scrollTop - e.destino) < 2) { e.destino = null; return; }
            stage.scrollTo({ top: e.destino, behavior: suave && !vtReducido() ? 'smooth' : 'instant' });
        }

        // Ir a una página: se pinta antes de moverse, así no se llega a una hoja en blanco. Si se pide otra entretanto, manda la última.
        async function pdfEstudioPintarPagina(num, suave) {
            if (!pdfEstudio) return;
            const e = pdfEstudio, p = Math.max(1, Math.min(e.total, Math.round(Number(num)) || 1)), pase = ++e.pase;
            e.quiero = p;
            e.destino = null;
            pdfPonerPagina(e, p);
            try { await pdfPintarUna(e, p); } catch (_) { /* se va igual, aunque esa página no se pueda pintar */ }
            if (pdfEstudio !== e || pase !== e.pase || !pdfEscenario()) return;
            e.quiero = null;
            pdfPonerPagina(e, p);
            pdfDeslizarA(e, e.cajas[p - 1].y, suave);
            pdfPintarVisibles();
        }

        // Dónde se quedó la lectura, en este dispositivo.
        const PDF_PAGINAS_CLAVE = 'bitacora-pdf-paginas';
        function pdfPaginasLeidas() {
            try { return JSON.parse(localStorage.getItem(PDF_PAGINAS_CLAVE) || '{}') || {}; } catch (_) { return {}; }
        }
        const pdfPaginaGuardada = name => Number(pdfPaginasLeidas()[name]?.p) || 1;
        function pdfRecordarPagina(name, p, total) {
            if (!name) return;
            const m = pdfPaginasLeidas();
            if (p > 1 && p < total) m[name] = { p, t: Date.now() }; else delete m[name];
            const viejas = Object.keys(m).sort((a, b) => m[b].t - m[a].t).slice(60);
            viejas.forEach(k => delete m[k]);
            try { localStorage.setItem(PDF_PAGINAS_CLAVE, JSON.stringify(m)); } catch (_) {}
        }

        // El texto de la página, transparente y encima del dibujo, para poder seleccionarlo y buscar en él. Va en medidas
        // relativas (--scale-factor): al cambiar el zoom no hay que rehacerlo.
        async function pdfPonerTexto(e, p, page, vp, el) {
            if (!pdfjsLib.renderTextLayer) return;
            const capa = document.createElement('div'), trozos = [];
            capa.className = 'pdf-texto-capa';
            capa.style.setProperty('--scale-factor', vp.scale);
            el.append(capa);
            try {
                const tc = await page.getTextContent();
                e.textos[p] ||= pdfIndiceTexto(tc.items);
                await pdfjsLib.renderTextLayer({ textContentSource: tc, container: capa, viewport: vp, textDivs: trozos }).promise;
            } catch (_) { return; }
            if (!capa.isConnected) return;
            capa.trozos = trozos;
            pdfMarcar(e, p);
        }

        // ---- gestos: pellizco y doble toque sobre el punto que se señala, y deslizar a un lado para pasar página ----
        async function pdfEscalaAncho(p) {
            const stage = pdfEscenario();
            const page = await pdfEstudio.pdfDoc.getPage(p);
            const margen = parseFloat(getComputedStyle(stage).paddingLeft) * 2 + 2;
            return pdfAcotarEscala(Math.floor((stage.clientWidth - margen) / page.getViewport({ scale: 1 }).width * 100) / 100);
        }
        const pdfZoomCss = el => el.getBoundingClientRect().width / el.offsetWidth || 1;
        // La hoja cambia de tamaño al momento con lo que ya hay pintado, y se vuelve nítida en cuanto está la nueva.
        function pdfZoomEn(nueva, x, y) {
            const hoja = document.getElementById('pdf-canvas-wrap'), e = pdfEstudio;
            if (!hoja || !e?.cajas) return;
            e.destino = null;
            pdfRecolocar(() => { hoja.style.transform = ''; e.escala = pdfAcotarEscala(Math.round(nueva * 100) / 100); }, x, y);
            pdfEstudioActualizarCab();
            clearTimeout(e.nitidez);
            e.nitidez = setTimeout(pdfPintarVisibles, 90);
        }
        function pdfGestos() {
            const stage = document.getElementById('pdf-studio-stage'), hoja = document.getElementById('pdf-canvas-wrap');
            if (!stage || stage.dataset.gestos) return;
            stage.dataset.gestos = '1';
            stage.addEventListener('scroll', pdfAlDesplazar, { passive: true });
            pdfEstudio.medidor = new ResizeObserver(pdfAlDesplazar);
            pdfEstudio.medidor.observe(stage);
            let pellizco = null, dedo = null, ultimo = null;
            const libre = () => pdfEstudio && !pdfEstudio.anotando;
            const dos = t => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
            const alternar = async (x, y) => {
                const ancho = await pdfEscalaAncho(pdfEstudio.pagina);
                pdfZoomEn(pdfEstudio.escala > ancho * 1.15 ? ancho : ancho * 2.2, x, y);
            };
            stage.addEventListener('touchstart', ev => {
                if (!libre()) return;
                if (ev.touches.length === 2) {
                    ev.preventDefault();
                    const m = dos(ev.touches), h = hoja.getBoundingClientRect(), z = pdfZoomCss(stage);
                    pellizco = { ...m, k: 1 };
                    dedo = null;
                    hoja.style.transformOrigin = `${(m.x - h.left) / z}px ${(m.y - h.top) / z}px`;
                } else if (ev.touches.length === 1) {
                    const t = ev.touches[0];
                    dedo = { x: t.clientX, y: t.clientY, izq: stage.scrollLeft, cuando: ev.timeStamp };
                }
            }, { passive: false });
            stage.addEventListener('touchmove', ev => {
                // Sin esto, el navegador toma el gesto a la derecha por suyo y vuelve atrás: se salía de la app.
                if (dedo && ev.cancelable && ev.touches.length === 1 && stage.scrollWidth <= stage.clientWidth + 4) {
                    const dx = Math.abs(ev.touches[0].clientX - dedo.x), dy = Math.abs(ev.touches[0].clientY - dedo.y);
                    if (dx > 6 && dx > dy) ev.preventDefault();
                }
                if (!pellizco || ev.touches.length !== 2 || !pdfEstudio) return;
                ev.preventDefault();
                pellizco.k = pdfAcotarEscala(pdfEstudio.escala * dos(ev.touches).d / pellizco.d) / pdfEstudio.escala;
                hoja.style.transform = `scale(${pellizco.k})`;
            }, { passive: false });
            const soltar = ev => {
                if (pellizco) {
                    if (ev.touches.length) return;
                    const { k, x, y } = pellizco;
                    pellizco = null;
                    // Se queda como lo ha dejado el dedo hasta que la página nítida está lista (pdfZoomEn quita el transform).
                    if (pdfEstudio && Math.abs(k - 1) > 0.03) pdfZoomEn(pdfEstudio.escala * k, x, y);
                    else hoja.style.transform = '';
                    return;
                }
                if (!dedo || !libre() || ev.type === 'touchcancel') { dedo = null; return; }
                const t = ev.changedTouches[0], dx = t.clientX - dedo.x, dy = t.clientY - dedo.y, de = dedo;
                dedo = null;
                if (String(window.getSelection?.() || '')) return;
                if (Math.hypot(dx, dy) < 12 && ev.timeStamp - de.cuando < 260) {
                    if (ultimo && ev.timeStamp - ultimo.cuando < 320 && Math.hypot(t.clientX - ultimo.x, t.clientY - ultimo.y) < 40) {
                        ev.preventDefault();
                        ultimo = null;
                        alternar(t.clientX, t.clientY);
                    } else ultimo = { x: t.clientX, y: t.clientY, cuando: ev.timeStamp };
                    return;
                }
                ultimo = null;
                // Ampliada, deslizar mueve la hoja: solo pasa página cuando ya cabe entera a lo ancho.
                if (stage.scrollWidth <= stage.clientWidth + 4 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.6 && ev.timeStamp - de.cuando < 700) pdfEstudioCambiarPagina(dx < 0 ? 1 : -1);
            };
            stage.addEventListener('touchend', soltar, { passive: false });
            stage.addEventListener('touchcancel', soltar);
            stage.addEventListener('wheel', ev => {
                if (!(ev.ctrlKey || ev.metaKey) || !pdfEstudio) return;
                ev.preventDefault();
                pdfZoomEn(pdfEstudio.escala * Math.exp(-Math.max(-60, Math.min(60, ev.deltaY)) / 240), ev.clientX, ev.clientY);
            }, { passive: false });
            document.addEventListener('selectionchange', pdfAlSeleccionar);
        }

        // ---- subrayar una frase y hacerla tarjeta de repaso ----
        let pdfSeleccionTimer = 0;
        function pdfAlSeleccionar() {
            clearTimeout(pdfSeleccionTimer);
            pdfSeleccionTimer = setTimeout(() => {
                const sel = window.getSelection?.(), pagina = (sel?.anchorNode?.parentElement || null)?.closest('#pdf-canvas-wrap .pdf-pagina');
                const texto = String(sel || '').replace(/\s+/g, ' ').trim();
                const barra = document.getElementById('pdf-seleccion');
                if (!barra || !pdfEstudio) return;
                const dentro = texto.length > 2 && !!pagina;
                if (dentro) { pdfEstudio.seleccion = texto.slice(0, 1200); pdfEstudio.seleccionPagina = Number(pagina.dataset.pag); }
                barra.hidden = !dentro || !apartadoVisible('estudiar');
            }, 180);
        }
        async function pdfHacerTarjeta() {
            const e = pdfEstudio;
            if (!e?.seleccion) return;
            const texto = e.seleccion, fuente = e.name ? { doc: e.name, pagina: e.seleccionPagina } : null;
            try { await cargarBajoDemanda('repaso'); } catch (_) { showToast('No se pudo abrir Repaso. Inténtalo otra vez.', true); return; }
            openEstTarjetaDePdf(texto, fuente);
            pdfLiberar();
        }

        function pdfEstudioCambiarPagina(delta) {
            if (!pdfEstudio) return;
            pdfEstudioPintarPagina(pdfEstudio.pagina + delta, true);
        }

        function pdfEstudioIrPagina(val) {
            if (!pdfEstudio) return;
            pdfEstudioPintarPagina(Number(val));
        }

        function pdfEstudioZoom(delta) {
            if (!pdfEstudio) return;
            pdfZoomEn(Math.round((pdfEstudio.escala + delta) * 10) / 10);
        }

        async function pdfEstudioAjustar() {
            if (!pdfEstudio) return;
            pdfZoomEn(await pdfEscalaAncho(pdfEstudio.pagina));
        }

        async function pdfEstudioPintarMiniaturas() {
            if (!pdfEstudio) return;
            const cont = document.getElementById('pdf-studio-thumbs');
            if (!cont) return;
            const total = pdfEstudio.total;
            cont.innerHTML = Array.from({ length: total }, (_, i) => `
                <button type="button" class="pdf-thumb-item ${i + 1 === pdfEstudio.pagina ? 'activo' : ''}" data-pag="${i + 1}" onclick="pdfEstudioIrPagina(${i + 1})">
                    <canvas id="pdf-thumb-c-${i + 1}"></canvas>
                    <span>${i + 1}</span>
                </button>
            `).join('');
            const docActual = pdfEstudio.pdfDoc;
            for (let i = 1; i <= total; i++) {
                if (!pdfEstudio || pdfEstudio.pdfDoc !== docActual) return;
                const c = document.getElementById(`pdf-thumb-c-${i}`);
                if (!c) return;
                const page = await docActual.getPage(i);
                const vp0 = page.getViewport({ scale: 1 });
                const escala = 110 / vp0.width;
                const vp = page.getViewport({ scale: escala });
                c.width = Math.round(vp.width);
                c.height = Math.round(vp.height);
                await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            }
        }

        // Los trozos de un PDF no son palabras: se juntan en un solo texto que recuerda de qué trozo y qué letra viene cada una.
        // Sin tildes ni mayúsculas y con los espacios seguidos en uno.
        function pdfIndiceTexto(items) {
            const letras = [], mapa = [];
            items.filter(it => it.str !== undefined).forEach((it, i) => {
                [...it.str].reduce((pos, l) => {
                    const n = stripAccents(l.toLowerCase());
                    if (/\s/.test(l)) { if (letras.length && letras.at(-1) !== ' ') { letras.push(' '); mapa.push([i, pos]); } }
                    else for (const x of n) { letras.push(x); mapa.push([i, pos]); }
                    return pos + l.length;
                }, 0);
                if (it.hasEOL && letras.length && letras.at(-1) !== ' ') { letras.push(' '); mapa.push([i, it.str.length]); }
            });
            return { texto: letras.join(''), mapa };
        }
        function pdfApariciones(indice, q) {
            const l = [];
            for (let i = indice.texto.indexOf(q); i >= 0; i = indice.texto.indexOf(q, i + q.length)) l.push(i);
            return l;
        }

        async function pdfEstudioBuscar(q) {
            const e = pdfEstudio;
            if (!e) return;
            const query = stripAccents(String(q || '').trim().toLowerCase()).replace(/\s+/g, ' ');
            e.query = query.length > 1 ? query : '';
            e.coincidencias = [];
            e.indiceCoincidencia = -1;
            const cuentaEl = document.getElementById('pdf-buscar-cuenta'), sigBtn = document.getElementById('pdf-buscar-sig');
            const doc = e.pdfDoc, encontradas = [];
            for (let i = 1; e.query && i <= e.total; i++) {
                if (!e.textos[i]) e.textos[i] = pdfIndiceTexto((await (await doc.getPage(i)).getTextContent()).items);
                if (pdfEstudio !== e || e.pdfDoc !== doc || (e.query !== query)) return;
                pdfApariciones(e.textos[i], query).forEach((_, k) => encontradas.push({ p: i, k }));
            }
            e.coincidencias = encontradas;
            if (cuentaEl) cuentaEl.textContent = e.query && !encontradas.length ? 'no aparece' : '';
            if (sigBtn) sigBtn.style.display = encontradas.length > 1 ? '' : 'none';
            const desde = encontradas.findIndex(c => c.p >= e.pagina);
            if (encontradas.length) await pdfIrACoincidencia(Math.max(0, desde)); else pdfMarcarTodas(e);
        }

        async function pdfEstudioSiguienteCoincidencia(delta) {
            const n = pdfEstudio?.coincidencias.length;
            if (n) await pdfIrACoincidencia((pdfEstudio.indiceCoincidencia + delta + n) % n);
        }
        async function pdfIrACoincidencia(i) {
            const e = pdfEstudio, c = e.coincidencias[i], pase = ++e.pase;
            e.indiceCoincidencia = i;
            e.quiero = c.p;
            const cuentaEl = document.getElementById('pdf-buscar-cuenta');
            if (cuentaEl) cuentaEl.textContent = `${i + 1} de ${e.coincidencias.length}`;
            try { await pdfPintarUna(e, c.p); await e.capas.get(c.p); } catch (_) { /* sin pintar no hay marca que enseñar */ }
            if (pdfEstudio !== e || pase !== e.pase) return;
            e.quiero = null;
            pdfMarcarTodas(e);
            const marca = pdfPaginaEl(c.p)?.querySelector('.pdf-buscar-marca.actual'), stage = pdfEscenario(), caja = e.cajas[c.p - 1];
            const y = caja.y + (marca ? parseFloat(marca.style.top) / 100 * caja.h : 0);
            pdfPonerPagina(e, c.p);
            if (y < stage.scrollTop + 20 || y > stage.scrollTop + stage.clientHeight - 80) pdfDeslizarA(e, y - stage.clientHeight * .35, true);
            pdfPintarVisibles();
        }

        function pdfMarcarTodas(e) {
            document.querySelectorAll('#pdf-canvas-wrap > .pdf-pagina').forEach(el => { if (el.firstChild) pdfMarcar(e, Number(el.dataset.pag)); });
        }
        // Solo la palabra buscada, medida sobre el texto de la capa: un trozo del PDF suele ser el renglón entero.
        function pdfMarcar(e, p) {
            const el = pdfPaginaEl(p), trozos = el?.querySelector('.pdf-texto-capa')?.trozos, indice = e.textos[p];
            el?.querySelector('.pdf-buscar-capa')?.remove();
            if (!e.query || !trozos || !indice) return;
            const capa = document.createElement('div'), r = el.getBoundingClientRect(), actual = e.coincidencias[e.indiceCoincidencia];
            capa.className = 'pdf-buscar-capa';
            capa.setAttribute('aria-hidden', 'true');
            pdfApariciones(indice, e.query).forEach((ini, k) => {
                const porTrozo = new Map();
                for (const [i, pos] of indice.mapa.slice(ini, ini + e.query.length)) { const t = porTrozo.get(i); if (t) t[1] = pos; else porTrozo.set(i, [pos, pos]); }
                for (const [i, [a, b]] of porTrozo) {
                    const texto = trozos[i]?.firstChild;
                    if (!texto || a >= texto.length) continue;
                    const rango = document.createRange();
                    rango.setStart(texto, a);
                    rango.setEnd(texto, Math.min(b + 1, texto.length));
                    const c = rango.getBoundingClientRect(), m = document.createElement('span');
                    m.className = `pdf-buscar-marca${actual?.p === p && actual.k === k ? ' actual' : ''}`;
                    m.style.cssText = `left:${(c.left - r.left) / r.width * 100}%;top:${(c.top - r.top) / r.height * 100}%;width:${c.width / r.width * 100}%;height:${c.height / r.height * 100}%`;
                    capa.append(m);
                }
            });
            el.append(capa);
        }

        // ============================================================
        //  EDITOR DE PDF (pdf-lib bajo demanda)
        //  Reordenar, girar, borrar, extraer, unir, añadir texto y firmar.
        // ============================================================
        function pdfEstudioAlternarEdicion() {
            if (!pdfEstudio) return;
            if (!pdfEstudio.editando && pdfEstudio.anotando) pdfEstudioAlternarAnotar();
            pdfEstudio.editando = !pdfEstudio.editando;
            const barra = document.getElementById('pdf-barra-edicion');
            const btn = document.getElementById('pdf-btn-editar');
            if (barra) barra.style.display = pdfEstudio.editando ? 'flex' : 'none';
            if (btn) btn.classList.toggle('activo', !!pdfEstudio.editando);
            if (!pdfEstudio.editando) pdfFirmaCerrar();
        }

        async function asegurarPdfLib() {
            if (typeof PDFLib === 'undefined') await cargarPdfLib();
            if (typeof PDFLib === 'undefined') throw new Error('No se pudo cargar pdf-lib');
        }

        async function pdfEstudioRecargarBytes(nuevosBytes, irAPagina) {
            if (!pdfEstudio) return;
            const anterior = pdfEstudio.pdfDoc;
            pdfEstudio.bytes = nuevosBytes instanceof Uint8Array ? nuevosBytes : new Uint8Array(nuevosBytes);
            pdfEstudio.modificado = true;
            pdfEstudio.textos = {};
            const copia = new Uint8Array(pdfEstudio.bytes);
            pdfEstudio.pdfDoc = await pdfjsLib.getDocument({ data: copia, isEvalSupported: false }).promise;
            pdfEstudio.total = pdfEstudio.pdfDoc.numPages;
            const destino = Math.max(1, Math.min(pdfEstudio.total, irAPagina || pdfEstudio.pagina));
            if (anterior) { try { anterior.destroy(); } catch (_) {} }
            const g = document.getElementById('pdf-edicion-guardar');
            if (g) g.style.display = 'inline-flex';
            await pdfMontarPaginas();
            await pdfEstudioPintarPagina(destino);
            pdfEstudioPintarMiniaturas();
        }

        async function pdfEditarMover(delta) {
            if (!pdfEstudio) return;
            const idx = pdfEstudio.pagina - 1;
            const destino = idx + delta;
            if (destino < 0 || destino >= pdfEstudio.total) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const orden = doc.getPageIndices();
                const [movida] = orden.splice(idx, 1);
                orden.splice(destino, 0, movida);
                const nuevo = await PDFLib.PDFDocument.create();
                const copiadas = await nuevo.copyPages(doc, orden);
                copiadas.forEach(p => nuevo.addPage(p));
                await pdfEstudioRecargarBytes(await nuevo.save(), destino + 1);
                showToast('Página movida');
            } catch (e) { console.error(e); showToast('No se pudo mover la página', true); }
        }

        async function pdfEditarGirar() {
            if (!pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const actual = page.getRotation().angle || 0;
                page.setRotation(PDFLib.degrees((actual + 90) % 360));
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast('Página girada');
            } catch (e) { console.error(e); showToast('No se pudo girar la página', true); }
        }

        async function pdfEditarBorrarPagina() {
            if (!pdfEstudio) return;
            if (pdfEstudio.total <= 1) { showToast('El PDF solo tiene una página', true); return; }
            if (!confirm(`¿Quitar la página ${pdfEstudio.pagina}?`)) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                doc.removePage(pdfEstudio.pagina - 1);
                await pdfEstudioRecargarBytes(await doc.save(), Math.min(pdfEstudio.pagina, pdfEstudio.total - 1));
                showToast('Página quitada');
            } catch (e) { console.error(e); showToast('No se pudo quitar la página', true); }
        }

        async function pdfEditarExtraer() {
            if (!pdfEstudio) return;
            const entrada = prompt(`Páginas a extraer (de 1 a ${pdfEstudio.total}, por ejemplo 1-2, 4):`, String(pdfEstudio.pagina));
            if (!entrada) return;
            const indices = [];
            entrada.split(',').forEach(trozo => {
                const m = trozo.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
                if (!m) return;
                const a = Math.max(1, Number(m[1]));
                const b = Math.min(pdfEstudio.total, Number(m[2] || m[1]));
                for (let k = a; k <= b; k++) if (!indices.includes(k - 1)) indices.push(k - 1);
            });
            if (!indices.length) { showToast('No se entendió el rango de páginas', true); return; }
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const nuevo = await PDFLib.PDFDocument.create();
                const copiadas = await nuevo.copyPages(doc, indices);
                copiadas.forEach(p => nuevo.addPage(p));
                const bytes = await nuevo.save();
                pdfDescargarBytes(bytes, `extracto-${pdfEstudio.nombreVisible}`);
                showToast(`Extraídas ${indices.length} ${indices.length === 1 ? 'página' : 'páginas'}`);
            } catch (e) { console.error(e); showToast('No se pudieron extraer páginas', true); }
        }

        async function pdfEditarUnir(event) {
            const file = event.target?.files?.[0];
            if (event.target) event.target.value = '';
            if (!file || !pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const extraBytes = new Uint8Array(await file.arrayBuffer());
                const extra = await PDFLib.PDFDocument.load(extraBytes);
                const copiadas = await doc.copyPages(extra, extra.getPageIndices());
                copiadas.forEach(p => doc.addPage(p));
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast(`PDF unido (${copiadas.length} páginas añadidas)`);
            } catch (e) { console.error(e); showToast('No se pudo unir ese PDF', true); }
        }

        async function pdfEditarTexto() {
            if (!pdfEstudio) return;
            const texto = prompt('Texto a escribir en esta página:');
            if (!texto || !texto.trim()) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const { height } = page.getSize();
                page.drawText(texto.trim(), { x: 48, y: Math.max(36, height - 56), size: 12, font, color: PDFLib.rgb(0.1, 0.1, 0.1) });
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast('Texto añadido a la página');
            } catch (e) { console.error(e); showToast('No se pudo añadir el texto', true); }
        }

        let pdfFirmaDibujando = false;
        function pdfEditarAbrirFirma() {
            const panel = document.getElementById('pdf-firma-panel');
            const c = document.getElementById('pdf-firma-canvas');
            if (!panel || !c) return;
            panel.style.display = 'block';
            if (!c.dataset.listo) {
                c.dataset.listo = '1';
                const ctx = c.getContext('2d');
                ctx.lineWidth = 2.4;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.strokeStyle = '#161616';
                const pt = ev => {
                    const r = c.getBoundingClientRect();
                    return [(ev.clientX - r.left) * (c.width / r.width), (ev.clientY - r.top) * (c.height / r.height)];
                };
                c.addEventListener('pointerdown', ev => {
                    pdfFirmaDibujando = true;
                    c.setPointerCapture(ev.pointerId);
                    const [x, y] = pt(ev);
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                });
                c.addEventListener('pointermove', ev => {
                    if (!pdfFirmaDibujando) return;
                    const [x, y] = pt(ev);
                    ctx.lineTo(x, y);
                    ctx.stroke();
                });
                const fin = () => { pdfFirmaDibujando = false; };
                c.addEventListener('pointerup', fin);
                c.addEventListener('pointercancel', fin);
            }
        }
        function pdfFirmaLimpiar() {
            const c = document.getElementById('pdf-firma-canvas');
            if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
        }
        function pdfFirmaCerrar() {
            const panel = document.getElementById('pdf-firma-panel');
            if (panel) panel.style.display = 'none';
        }
        async function pdfFirmaEstampar() {
            if (!pdfEstudio) return;
            const c = document.getElementById('pdf-firma-canvas');
            if (!c) return;
            try {
                await asegurarPdfLib();
                const pngData = c.toDataURL('image/png');
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const img = await doc.embedPng(pngData);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const { width } = page.getSize();
                const w = 150;
                const h = (c.height / c.width) * w;
                page.drawImage(img, { x: Math.max(36, width - w - 42), y: 42, width: w, height: h });
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                pdfFirmaCerrar();
                showToast('Firma añadida a la página');
            } catch (e) { console.error(e); showToast('No se pudo añadir la firma', true); }
        }

        function pdfDescargarBytes(bytes, nombre) {
            const blob = new Blob([bytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = nombre.endsWith('.pdf') ? nombre : nombre + '.pdf';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        async function pdfEditarGuardar(sustituir) {
            if (!pdfEstudio) return;
            if (sustituir && !confirm('¿Sustituir el PDF original por esta versión editada?')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { pdfDescargarBytes(pdfEstudio.bytes, pdfEstudio.nombreVisible); showToast('PDF descargado'); return; }
                const blob = new Blob([pdfEstudio.bytes], { type: 'application/pdf' });
                const path = sustituir
                    ? `${user.id}/${pdfEstudio.name}`
                    : `${user.id}/${Date.now()}_${sanitizeStorageFilename('editado_' + pdfEstudio.nombreVisible)}`;
                const { error } = await sb.storage.from('documents').upload(path, blob, { upsert: !!sustituir, contentType: 'application/pdf' });
                if (error) throw error;
                pdfEstudio.modificado = false;
                const g = document.getElementById('pdf-edicion-guardar');
                if (g) g.style.display = 'none';
                await loadDocuments();
                showToast(sustituir ? 'PDF original actualizado' : 'Copia guardada en Documentos');
            } catch (e) {
                console.error(e);
                showToast('Error al guardar el PDF: ' + (e?.message || 'desconocido'), true);
            }
        }

        // ============================================================
        //  CAPA DE ANOTACIONES DE PDF (guardadas aparte del original)
        //  Resaltador y lápiz a mano alzada en coordenadas normalizadas [0..1].
        //  Se guardan en Storage (<user>/anotaciones/<name>.json) o localStorage,
        //  sin tocar el PDF original hasta pulsar «exportar con anotaciones.».
        // ============================================================
        function pdfEstudioAlternarAnotar() {
            if (!pdfEstudio) return;
            if (!pdfEstudio.anotando && pdfEstudio.editando) pdfEstudioAlternarEdicion();
            pdfEstudio.anotando = !pdfEstudio.anotando;
            const barra = document.getElementById('pdf-barra-anotar');
            const btn = document.getElementById('pdf-btn-anotar');
            if (barra) barra.style.display = pdfEstudio.anotando ? 'flex' : 'none';
            if (btn) btn.classList.toggle('activo', !!pdfEstudio.anotando);
            document.querySelectorAll('#pdf-canvas-wrap > .pdf-pagina').forEach(el => { if (el.querySelector('.pdf-hoja')) pdfAnotarPreparar(Number(el.dataset.pag)); });
        }

        function pdfAnotarModo(modo) {
            if (!pdfEstudio) return;
            pdfEstudio.modoAnotar = modo;
            document.getElementById('pdf-tool-resaltar')?.classList.toggle('activo', modo === 'resaltar');
            document.getElementById('pdf-tool-lapiz')?.classList.toggle('activo', modo === 'lapiz');
        }

        function pdfAnotarClaveLocal(name) {
            return 'bitacora_pdf_anot_' + String(name || 'doc');
        }

        async function pdfAnotarCargar() {
            if (!pdfEstudio) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (user && pdfEstudio.name) {
                    const { data, error } = await sb.storage.from('documents').download(`${user.id}/anotaciones/${pdfEstudio.name}.json`);
                    if (!error && data) {
                        const obj = JSON.parse(await data.text());
                        if (obj && typeof obj === 'object') { pdfEstudio.anotaciones = obj; return; }
                    }
                }
            } catch (_) {}
            try {
                const raw = localStorage.getItem(pdfAnotarClaveLocal(pdfEstudio.name));
                if (raw) {
                    const obj = JSON.parse(raw);
                    if (obj && typeof obj === 'object') pdfEstudio.anotaciones = obj;
                }
            } catch (_) {}
        }

        async function pdfAnotarGuardar() {
            if (!pdfEstudio) return;
            const json = JSON.stringify(pdfEstudio.anotaciones || {});
            try { localStorage.setItem(pdfAnotarClaveLocal(pdfEstudio.name), json); } catch (_) {}
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (user && pdfEstudio.name) {
                    const blob = new Blob([json], { type: 'application/json' });
                    const { error } = await sb.storage.from('documents').upload(`${user.id}/anotaciones/${pdfEstudio.name}.json`, blob, { upsert: true, contentType: 'application/json' });
                    if (error) throw error;
                }
                showToast('Anotaciones guardadas (el PDF original sigue intacto)');
            } catch (e) {
                console.error(e);
                showToast('Anotaciones guardadas en este dispositivo');
            }
        }

        let pdfAnotarTrazoActual = null;
        // El lienzo de notas de una página solo existe si se está anotando o si ya tiene algo.
        function pdfAnotarPreparar(p) {
            const e = pdfEstudio, el = pdfPaginaEl(p), caja = e?.cajas?.[p - 1];
            if (!el || !caja) return;
            let c = el.querySelector('.pdf-anotar-canvas');
            if (!e.anotando && !e.anotaciones[p]?.length) { c?.remove(); return; }
            if (!c) {
                c = document.createElement('canvas');
                el.append(c);
                const normPt = ev => {
                    const r = c.getBoundingClientRect();
                    return [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
                };
                c.addEventListener('pointerdown', ev => {
                    if (!pdfEstudio?.anotando) return;
                    c.setPointerCapture(ev.pointerId);
                    if (!Array.isArray(pdfEstudio.anotaciones[p])) pdfEstudio.anotaciones[p] = [];
                    pdfAnotarTrazoActual = { tipo: pdfEstudio.modoAnotar || 'resaltar', puntos: [normPt(ev)] };
                    pdfEstudio.anotaciones[p].push(pdfAnotarTrazoActual);
                    pdfEstudio.ultimaAnotada = p;
                    pdfAnotarRedibujar(p);
                });
                c.addEventListener('pointermove', ev => {
                    if (!pdfAnotarTrazoActual) return;
                    pdfAnotarTrazoActual.puntos.push(normPt(ev));
                    pdfAnotarRedibujar(p);
                });
                const fin = () => { pdfAnotarTrazoActual = null; };
                c.addEventListener('pointerup', fin);
                c.addEventListener('pointercancel', fin);
            }
            c.className = `pdf-anotar-canvas${e.anotando ? ' activa' : ''}`;
            const d = pdfDensidad(caja.w, caja.h);
            c.width = Math.round(caja.w * d);
            c.height = Math.round(caja.h * d);
            pdfAnotarRedibujar(p);
        }

        function pdfAnotarPintarTrazos(ctx, w, h, trazos) {
            ctx.clearRect(0, 0, w, h);
            if (!Array.isArray(trazos) || !trazos.length) return;
            for (const tr of trazos) {
                const pts = tr.puntos || [];
                if (pts.length < 2) continue;
                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                if (tr.tipo === 'resaltar') {
                    ctx.strokeStyle = 'rgba(245, 208, 72, 0.42)';
                    ctx.lineWidth = Math.max(12, w * 0.024);
                } else {
                    ctx.strokeStyle = 'rgba(34, 68, 128, 0.92)';
                    ctx.lineWidth = Math.max(2, w * 0.004);
                }
                ctx.beginPath();
                ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
                ctx.stroke();
                ctx.restore();
            }
        }

        function pdfAnotarRedibujar(p) {
            const c = pdfPaginaEl(p)?.querySelector('.pdf-anotar-canvas');
            if (c) pdfAnotarPintarTrazos(c.getContext('2d'), c.width, c.height, pdfEstudio.anotaciones[p] || []);
        }

        // Con varias páginas a la vista, se deshace donde se ha dibujado por última vez.
        function pdfAnotarDeshacer() {
            if (!pdfEstudio) return;
            const { anotaciones, ultimaAnotada, pagina } = pdfEstudio, p = anotaciones[ultimaAnotada]?.length ? ultimaAnotada : pagina;
            if (anotaciones[p]?.length) { anotaciones[p].pop(); pdfAnotarRedibujar(p); }
        }

        function pdfAnotarLimpiarPagina() {
            if (!pdfEstudio) return;
            delete pdfEstudio.anotaciones[pdfEstudio.pagina];
            pdfAnotarRedibujar(pdfEstudio.pagina);
        }

        async function pdfAnotarExportar() {
            if (!pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const paginasConNotas = Object.entries(pdfEstudio.anotaciones || {}).filter(([, v]) => Array.isArray(v) && v.length);
                for (const [pagStr, trazos] of paginasConNotas) {
                    const idx = Number(pagStr) - 1;
                    if (idx < 0 || idx >= doc.getPageCount()) continue;
                    const page = doc.getPage(idx);
                    const { width, height } = page.getSize();
                    const off = document.createElement('canvas');
                    off.width = Math.round(width * 2);
                    off.height = Math.round(height * 2);
                    pdfAnotarPintarTrazos(off.getContext('2d'), off.width, off.height, trazos);
                    const img = await doc.embedPng(off.toDataURL('image/png'));
                    page.drawImage(img, { x: 0, y: 0, width, height });
                }
                const bytes = await doc.save();
                pdfDescargarBytes(bytes, `con-anotaciones-${pdfEstudio.nombreVisible}`);
                showToast('PDF exportado con anotaciones');
            } catch (e) {
                console.error(e);
                showToast('No se pudo exportar el PDF con anotaciones', true);
            }
        }

