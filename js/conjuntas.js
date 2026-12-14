        // ============================================================
        //  CUENTAS CONJUNTAS ENTRE AMIGOS (Supabase + RLS, Fase 4)
        //  Saldo vivo compartido entre amigos de Bitácora. Cada miembro elige si
        //  el saldo suma al 100 % (por defecto), al 50 %, a un porcentaje o 0 %.
        // ============================================================
        let cuentasConjuntas = [];
        let cuentasConjuntasCargadas = false;
        let cuentasConjuntasDisponible = true;

        function conjuntaMiembroActual(c) {
            const uid = typeof currentUser !== 'undefined' ? currentUser?.id : null;
            return (c?.miembros || []).find(m => m.user_id && m.user_id === uid) || null;
        }

        function conjuntaSaldo(c) {
            const base = Number(c?.saldo_inicial) || 0;
            const movs = (c?.movimientos || []).reduce((s, m) => {
                const imp = Number(m.importe) || 0;
                return s + (m.tipo === 'income' ? imp : -imp);
            }, 0);
            return finRedondo(base + movs);
        }

        function conjuntaMiParte(c) {
            const total = conjuntaSaldo(c);
            const yo = conjuntaMiembroActual(c);
            const modo = yo?.modo_saldo || 'total';
            if (modo === 'oculto') return 0;
            if (modo === 'mitad') return finRedondo(total / 2);
            if (modo === 'porcentaje') return finRedondo(total * Math.max(0, Math.min(100, Number(yo?.porcentaje) || 0)) / 100);
            return total;
        }

        function saldoConjuntasTotal() {
            return finRedondo((cuentasConjuntas || []).filter(c => !c.archivada).reduce((s, c) => s + conjuntaMiParte(c), 0));
        }

        async function cargarCuentasConjuntas(forzar) {
            if (typeof sb === 'undefined' || !sb || typeof currentUser === 'undefined' || !currentUser || (typeof modoSinConexion !== 'undefined' && modoSinConexion)) return;
            if (cuentasConjuntasCargadas && !forzar) return;
            cuentasConjuntasCargadas = true;
            try {
                const { data: cs, error } = await sb.from('cuentas_conjuntas').select('*').eq('archivada', false).order('creado_en');
                if (error) {
                    if (error.code === '42P01' || error.code === 'PGRST205' || String(error.message || '').includes('does not exist')) {
                        cuentasConjuntasDisponible = false;
                        cuentasConjuntas = [];
                        return;
                    }
                    throw error;
                }
                cuentasConjuntasDisponible = true;
                const ids = (cs || []).map(c => c.id);
                if (!ids.length) { cuentasConjuntas = []; return; }
                const [{ data: ms }, { data: mvs }] = await Promise.all([
                    sb.from('cuentas_conjuntas_miembros').select('*').in('cuenta_id', ids),
                    sb.from('cuentas_conjuntas_movimientos').select('*').in('cuenta_id', ids).order('fecha', { ascending: false }).limit(400)
                ]);
                cuentasConjuntas = (cs || []).map(c => ({
                    ...c,
                    miembros: (ms || []).filter(m => m.cuenta_id === c.id),
                    movimientos: (mvs || []).filter(m => m.cuenta_id === c.id)
                }));
                invalidarCachesDerivadas();
                if (currentView === 'finances' && !modalEnPantalla()) render();
            } catch (e) {
                console.error('Cuentas conjuntas:', e);
            }
        }

        async function openNuevaCuentaConjunta() {
            if (!sb || !currentUser) { showToast('Inicia sesión para crear una cuenta conjunta', true); return; }
            let amigos = [];
            try {
                if (typeof friendsList !== 'undefined' && Array.isArray(friendsList) && friendsList.length) amigos = friendsList;
                else {
                    const { data } = await sb.from('amistades').select('friend_id, friend_email, friend_name').eq('user_id', currentUser.id);
                    amigos = (data || []).map(a => ({ id: a.friend_id, name: a.friend_name || a.friend_email || 'amigo' }));
                }
            } catch (_) { /* sin amigos cargados */ }
            const avisoSql = !cuentasConjuntasDisponible && document.body.classList.contains('dev-mode')
                ? '<div class="inv-aviso" style="margin-bottom:10px">Falta ejecutar el archivo SQL de cuentas conjuntas en Supabase para activar esta función.</div>'
                : '';
            showModal(`
                <div class="modal-title">nueva cuenta conjunta.</div>
                ${avisoSql}
                <div class="finance-modal-note" style="margin-bottom:12px">Una cuenta compartida con un amigo de Bitácora: ambos veis y apuntáis los movimientos en vivo, y cada uno decide si el saldo suma al 100 %, al 50 % o queda oculto en su patrimonio.</div>
                <div class="modal-label">nombre de la cuenta.</div>
                <input class="modal-input" id="conj-nombre" placeholder="ej. cuenta común, piso, viaje...">
                <div class="modal-label">saldo inicial (€).</div>
                <input class="modal-input" id="conj-saldo0" type="number" step="0.01" value="0">
                <div class="modal-label">Amigo con quien compartirla</div>
                ${amigos.length ? `<select class="modal-input" id="conj-amigo">${amigos.map(a => `<option value="${escapeHtml(a.id || a.friend_id || '')}">${escapeHtml(a.name || a.email || 'amigo')}</option>`).join('')}</select>`
                    : '<div class="finance-modal-note">Aún no tienes amigos añadidos en Social. Puedes crearla ahora y añadir amigos después.</div>'}
                <div class="modal-label">Cómo cuenta en tu patrimonio</div>
                <select class="modal-input" id="conj-modo">
                    <option value="total">100 % del saldo (saldo unido para ambos)</option>
                    <option value="mitad">50 % del saldo (mi mitad)</option>
                    <option value="oculto">0 % (no sumar en mi patrimonio personal)</option>
                </select>
                <button class="btn-modal-primary" style="margin-top:10px" onclick="crearCuentaConjunta(this)">crear cuenta conjunta.</button>
            `);
            enfocarSiTeclado(() => document.getElementById('conj-nombre'));
        }

        async function crearCuentaConjunta(boton) {
            const nombre = (document.getElementById('conj-nombre')?.value || '').trim();
            if (!nombre) { showToast('Ponle un nombre a la cuenta conjunta', true); return; }
            const saldo_inicial = Number(document.getElementById('conj-saldo0')?.value) || 0;
            const amigoId = document.getElementById('conj-amigo')?.value || '';
            const amigoNombre = document.getElementById('conj-amigo')?.selectedOptions?.[0]?.textContent || 'amigo';
            const modo_saldo = document.getElementById('conj-modo')?.value || 'total';
            if (boton) boton.disabled = true;
            try {
                const { data: cuenta, error } = await sb.from('cuentas_conjuntas').insert({ nombre, saldo_inicial, creador_id: currentUser.id }).select().single();
                if (error) throw error;
                const miNombre = currentUser.user_metadata?.name || currentUser.email?.split('@')[0] || 'yo';
                const filasM = [{ cuenta_id: cuenta.id, user_id: currentUser.id, nombre: miNombre, modo_saldo, porcentaje: modo_saldo === 'mitad' ? 50 : modo_saldo === 'oculto' ? 0 : 100 }];
                if (amigoId) filasM.push({ cuenta_id: cuenta.id, user_id: amigoId, nombre: amigoNombre, modo_saldo: 'total', porcentaje: 100 });
                const { error: errM } = await sb.from('cuentas_conjuntas_miembros').insert(filasM);
                if (errM) throw errM;
                await cargarCuentasConjuntas(true);
                closeModal();
                render();
                showToast(`Cuenta conjunta «${nombre}» creada`);
            } catch (e) {
                console.error(e);
                showToast('No se pudo crear la cuenta conjunta (revisa supabase/sql/cuentas_conjuntas.sql)', true);
            } finally {
                if (boton) boton.disabled = false;
            }
        }

        function openCuentaConjunta(id) {
            const c = cuentasConjuntas.find(x => x.id === id);
            if (!c) return;
            const saldo = conjuntaSaldo(c);
            const miParte = conjuntaMiParte(c);
            const yo = conjuntaMiembroActual(c);
            const modo = yo?.modo_saldo || 'total';
            const nombres = (c.miembros || []).map(m => m.nombre).join(', ');
            showModal(`<div class="inv-ficha">
                <div class="inv-cab">
                    <div class="modal-title">${escapeHtml(c.nombre.toLowerCase())}.</div>
                    <button class="lt-icon-circle" title="Cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                </div>
                <div class="inv-cifras">
                    <div><span>saldo conjunto.</span><b>${financeMoney(saldo)}</b><small>${escapeHtml(nombres)}</small></div>
                    <div><span>en tu patrimonio.</span><b>${financeMoney(miParte)}</b><small>${modo === 'total' ? '100 % del saldo' : modo === 'mitad' ? '50 % del saldo' : modo === 'oculto' ? 'oculto' : (yo?.porcentaje || 0) + ' %'}</small></div>
                </div>
                <div class="inv-ajustes">
                    <select class="inv-ajuste" onchange="conjuntaCambiarModo('${jsAttr(c.id)}',this.value)" aria-label="Cómo cuenta en tu patrimonio">
                        <option value="total" ${modo === 'total' ? 'selected' : ''}>sumar 100 % en mi patrimonio</option>
                        <option value="mitad" ${modo === 'mitad' ? 'selected' : ''}>sumar 50 % (mi mitad)</option>
                        <option value="oculto" ${modo === 'oculto' ? 'selected' : ''}>no sumar en mi patrimonio</option>
                    </select>
                    <button class="vista-btn" onclick="openMovCuentaConjunta('${jsAttr(c.id)}')"><i class='ico ico-mas' aria-hidden=true></i>movimiento.</button>
                    <button class="vista-btn" style="color:var(--c-dc2626)" onclick="salirCuentaConjunta('${jsAttr(c.id)}')">salir.</button>
                </div>
                <section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>movimientos.</h3><span class="inv-sub">${(c.movimientos || []).length} registrados.</span></div>
                    ${(c.movimientos || []).length ? `<div class="inv-tabla-caja"><table class="inv-tabla">
                        <thead><tr><th>fecha.</th><th>concepto.</th><th>importe.</th><th></th></tr></thead>
                        <tbody>${(c.movimientos || []).slice(0, 60).map(m => `<tr>
                            <td>${invFechaCorta(m.fecha)}</td>
                            <td><b>${escapeHtml(m.concepto)}</b>${m.categoria ? `<small>${escapeHtml(m.categoria)}</small>` : ''}</td>
                            <td class="${m.tipo === 'income' ? 'finance-positive' : ''}"><b>${m.tipo === 'income' ? '+' : '−'}${financeMoney(m.importe)}</b></td>
                            <td><button class="vista-icono-btn" title="Borrar" onclick="borrarMovCuentaConjunta('${jsAttr(c.id)}','${jsAttr(m.id)}')"><i class='ico ico-x' aria-hidden=true></i></button></td>
                        </tr>`).join('')}</tbody>
                    </table></div>` : '<div class="finance-empty-line">Todavía no hay movimientos en esta cuenta conjunta.</div>'}
                </section>
            </div>`);
            if (typeof modoCapa === 'function') modoCapa('detalle');
        }

        async function conjuntaCambiarModo(cuentaId, modo) {
            const c = cuentasConjuntas.find(x => x.id === cuentaId);
            const yo = conjuntaMiembroActual(c);
            if (!yo) return;
            try {
                const porcentaje = modo === 'mitad' ? 50 : modo === 'oculto' ? 0 : 100;
                const { error } = await sb.from('cuentas_conjuntas_miembros').update({ modo_saldo: modo, porcentaje }).eq('id', yo.id);
                if (error) throw error;
                yo.modo_saldo = modo;
                yo.porcentaje = porcentaje;
                invalidarCachesDerivadas();
                openCuentaConjunta(cuentaId);
                showToast('Modo de saldo actualizado');
            } catch (e) { console.error(e); showToast('No se pudo actualizar', true); }
        }

        function openMovCuentaConjunta(cuentaId) {
            const c = cuentasConjuntas.find(x => x.id === cuentaId);
            if (!c) return;
            showModal(`
                <div class="modal-title">movimiento en ${escapeHtml(c.nombre.toLowerCase())}.</div>
                <div class="modal-label">Tipo</div>
                <select class="modal-input" id="conj-mov-tipo">
                    <option value="expense">gasto / salida</option>
                    <option value="income">ingreso / aportación</option>
                </select>
                <div class="modal-label">Importe (€)</div>
                <input class="modal-input" id="conj-mov-imp" type="number" min="0.01" step="0.01" placeholder="0,00">
                <div class="modal-label">Concepto</div>
                <input class="modal-input" id="conj-mov-con" placeholder="Ej. Compra supermercado, Aportación mes...">
                <div class="modal-label">Fecha</div>
                <input class="modal-input" id="conj-mov-fecha" type="date" value="${todayISO()}">
                <button class="btn-modal-primary" style="margin-top:10px" onclick="guardarMovCuentaConjunta('${jsAttr(cuentaId)}',this)">guardar.</button>
            `);
            enfocarSiTeclado(() => document.getElementById('conj-mov-imp'));
        }

        async function guardarMovCuentaConjunta(cuentaId, boton) {
            const tipo = document.getElementById('conj-mov-tipo')?.value || 'expense';
            const importe = Math.abs(Number(document.getElementById('conj-mov-imp')?.value) || 0);
            const concepto = (document.getElementById('conj-mov-con')?.value || '').trim();
            const fecha = document.getElementById('conj-mov-fecha')?.value || todayISO();
            if (!(importe > 0) || !concepto) { showToast('Pon importe y concepto', true); return; }
            if (boton) boton.disabled = true;
            try {
                const { error } = await sb.from('cuentas_conjuntas_movimientos').insert({ cuenta_id: cuentaId, tipo, importe, concepto, fecha, creado_por: currentUser.id });
                if (error) throw error;
                await cargarCuentasConjuntas(true);
                openCuentaConjunta(cuentaId);
                showToast('Movimiento guardado');
            } catch (e) { console.error(e); showToast('No se pudo guardar', true); }
            finally { if (boton) boton.disabled = false; }
        }

        async function borrarMovCuentaConjunta(cuentaId, movId) {
            if (!confirm('¿Borrar este movimiento de la cuenta conjunta?')) return;
            try {
                const { error } = await sb.from('cuentas_conjuntas_movimientos').delete().eq('id', movId);
                if (error) throw error;
                await cargarCuentasConjuntas(true);
                openCuentaConjunta(cuentaId);
                showToast('Movimiento borrado');
            } catch (e) { console.error(e); showToast('No se pudo borrar', true); }
        }

        async function salirCuentaConjunta(cuentaId) {
            if (!confirm('¿Salir de esta cuenta conjunta? Tus movimientos pasados conservarán tu nombre para no descuadrar al resto.')) return;
            try {
                const { error } = await sb.rpc('salir_cuenta_conjunta', { p_cuenta: cuentaId });
                if (error) throw error;
                await cargarCuentasConjuntas(true);
                closeModal();
                render();
                showToast('Has salido de la cuenta conjunta');
            } catch (e) { console.error(e); showToast('No se pudo salir', true); }
        }
