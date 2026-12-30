/*!
 * Quién me sigue — lectura de seguidores para Instagram web
 * Licencia MIT
 *
 * - Corre en tu navegador, con tu sesión ya abierta, y solo sobre TU cuenta.
 * - Solo lee: no sigue, no deja de seguir y no publica nada.
 * - Solo se comunica con instagram.com. No envía tus datos a terceros.
 * - Guarda el último escaneo en este navegador. Se borra desde el panel.
 */
(async () => {
  'use strict';

  const CONFIG = {
    porPagina: 50,
    pausaMin: 1500, // ms entre pedidos: bajarla aumenta el riesgo de bloqueo
    pausaMax: 3000,
    esperasFreno: [30, 60, 90], // segundos antes de cada reintento si Instagram pide frenar
    esperasRed: [5, 10, 15], // segundos antes de cada reintento si falla la conexión
    porTanda: 100, // cuentas que se dibujan por vez en el panel
    appId: '936619743392459', // id público de la web de Instagram
  };
  const ID_PANEL = 'quien-me-sigue';

  // ---------- Comprobaciones ----------
  if (!/(^|\.)instagram\.com$/.test(location.hostname)) {
    alert('Abrí instagram.com y pegá el código ahí.');
    return;
  }
  const idSesion = () => document.cookie.match(/(?:^|;\s*)ds_user_id=(\d+)/)?.[1];
  const miId = idSesion();
  if (!miId) {
    alert('Primero iniciá sesión en Instagram.');
    return;
  }
  if (document.getElementById(ID_PANEL)) {
    alert('El panel ya está abierto. Cerralo antes de volver a pegar el código.');
    return;
  }

  // ---------- Lectura de datos ----------
  const control = new AbortController();

  // Espera que se corta enseguida si se cierra el panel.
  const esperar = (ms) =>
    new Promise((listo, cortar) => {
      const cancelar = () => {
        clearTimeout(reloj);
        cortar(new DOMException('Cancelado', 'AbortError'));
      };
      const reloj = setTimeout(() => {
        control.signal.removeEventListener('abort', cancelar);
        listo();
      }, ms);
      if (control.signal.aborted) cancelar();
      else control.signal.addEventListener('abort', cancelar, { once: true });
    });

  const pausa = () => esperar(CONFIG.pausaMin + Math.random() * (CONFIG.pausaMax - CONFIG.pausaMin));

  // Si el error trae "esperas", se puede reintentar. Si no, hay que detenerse.
  class ErrorLectura extends Error {
    constructor(mensaje, esperas = []) {
      super(mensaje);
      this.esperas = esperas;
    }
  }

  async function pedirUnaVez(ruta) {
    if (idSesion() !== miId) {
      throw new ErrorLectura('Se cerró la sesión o cambió la cuenta. Recargá la página y volvé a empezar.');
    }
    let r, texto;
    try {
      r = await fetch(ruta, {
        headers: { 'X-IG-App-ID': CONFIG.appId },
        credentials: 'same-origin',
        signal: control.signal,
      });
      texto = await r.text();
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new ErrorLectura('Falló la conexión.', CONFIG.esperasRed);
    }

    let datos = null;
    try {
      datos = JSON.parse(texto);
    } catch {
      // Sin JSON válido, se resuelve más abajo.
    }
    const mensaje = String(datos?.message ?? '');

    if (/feedback_required|checkpoint|challenge/i.test(mensaje)) {
      throw new ErrorLectura('Instagram bloqueó la acción o pide verificar la cuenta. Revisalo antes de seguir.');
    }
    if (r.status === 429 || /please wait|rate limit|esper[aá]/i.test(mensaje)) {
      throw new ErrorLectura('Instagram pidió una pausa.', CONFIG.esperasFreno);
    }
    if (r.status === 401 || r.status === 403 || datos?.require_login) {
      throw new ErrorLectura('Instagram no reconoce tu sesión. Recargá la página e iniciá sesión de nuevo.');
    }
    if (r.status >= 500) throw new ErrorLectura('Instagram tuvo un problema.', CONFIG.esperasRed);
    if (!r.ok || !datos) {
      throw new ErrorLectura(`Instagram devolvió una respuesta inesperada (${r.status}). Recargá la página y probá de nuevo.`);
    }
    return datos;
  }

  async function pedir(ruta) {
    for (let intento = 0; ; intento++) {
      try {
        const datos = await pedirUnaVez(ruta);
        aviso.hidden = true;
        return datos;
      } catch (e) {
        if (!e.esperas?.length) throw e;
        if (intento >= e.esperas.length) {
          throw new ErrorLectura(`${e.message} Reintenté ${intento} veces sin suerte: probá más tarde.`);
        }
        for (let s = e.esperas[intento]; s > 0; s--) {
          avisar(`${e.message} Reintento en ${s} s (${intento + 1} de ${e.esperas.length}).`);
          await esperar(1000);
        }
      }
    }
  }

  // tipo: 'followers' (te siguen) | 'following' (seguís)
  async function leerLista(tipo, avisar) {
    const cuentas = new Map();
    const cursores = new Set();
    let cursor = '';
    do {
      const q = new URLSearchParams({ count: CONFIG.porPagina });
      if (cursor) q.set('max_id', cursor);
      const datos = await pedir(`/api/v1/friendships/${miId}/${tipo}/?${q}`);
      if (!Array.isArray(datos.users)) {
        throw new Error('Instagram cambió el formato de sus datos: hay que actualizar el script.');
      }
      for (const u of datos.users) {
        const id = String(u.pk ?? u.id);
        cuentas.set(id, {
          id,
          usuario: u.username,
          nombre: u.full_name || '',
          verificada: Boolean(u.is_verified),
          privada: Boolean(u.is_private),
          foto: u.profile_pic_url || '',
        });
      }
      avisar(cuentas.size);
      cursor = datos.next_max_id ? String(datos.next_max_id) : '';
      if (cursor && cursores.has(cursor)) throw new Error('Instagram repitió una página. Probá más tarde.');
      cursores.add(cursor);
      await pausa();
    } while (cursor);
    return cuentas;
  }

  // ---------- Último escaneo ----------
  // Queda en el localStorage de este navegador, separado por cuenta y sin las fotos (sus enlaces vencen).
  const CLAVE = `${ID_PANEL}:${miId}`;

  function guardar(escaneo) {
    const sinFoto = (cuentas) => cuentas.map(({ foto, ...resto }) => resto);
    try {
      localStorage.setItem(
        CLAVE,
        JSON.stringify({ ...escaneo, siguiendo: sinFoto(escaneo.siguiendo), seguidores: sinFoto(escaneo.seguidores) })
      );
      return true;
    } catch {
      return false;
    }
  }

  function leerGuardado() {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE));
      return Array.isArray(g?.siguiendo) && Array.isArray(g?.seguidores) && Number.isFinite(g.fecha) ? g : null;
    } catch {
      return null;
    }
  }

  // ---------- Interfaz ----------
  // Se arma nodo por nodo (sin innerHTML), así un nombre de usuario nunca se ejecuta como código.
  function el(tag, props = {}, ...hijos) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k in n) n[k] = v;
      else n.setAttribute(k, v);
    }
    n.append(...hijos);
    return n;
  }

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; margin: 0; font-family: system-ui, sans-serif; }
    .panel { position: fixed; z-index: 2147483647; top: 0; right: 0; width: min(420px, 100vw);
      height: 100vh; display: flex; flex-direction: column; background: #14151a; color: #f3f3f0;
      font-size: 14px; line-height: 1.4; box-shadow: -8px 0 40px #0008; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 20px 20px 12px; }
    h1 { font-size: 20px; font-weight: 650; }
    button, input { font: inherit; color: inherit; }
    button { cursor: pointer; border: 1px solid #4a4c57; border-radius: 8px; background: none; padding: 8px 12px; }
    button:hover { background: #262831; }
    :focus-visible { outline: 2px solid #d8f26e; outline-offset: 2px; }
    .estado { padding: 0 20px 12px; color: #b9bbc6; }
    .aviso { margin: 0 20px 12px; padding: 10px 12px; border-radius: 8px; background: #453312; color: #ffe2a8; }
    .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 0 20px 12px; }
    .tabs button { text-align: left; padding: 10px 12px; }
    .tabs b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; }
    .tabs [aria-pressed=true] { background: #d8f26e; border-color: #d8f26e; color: #14151a; }
    .filtros { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 0 20px 12px; }
    .filtros input[type=search] { flex: 1 1 100%; min-width: 0; padding: 9px 12px; border-radius: 8px;
      border: 1px solid #4a4c57; background: #1d1f26; }
    label { display: flex; gap: 8px; align-items: center; flex: 1; cursor: pointer; }
    label input { accent-color: #d8f26e; width: 16px; height: 16px; }
    ul { list-style: none; padding: 0 12px 20px; overflow-y: auto; flex: 1; }
    li a { display: flex; gap: 12px; align-items: center; padding: 8px; border-radius: 8px;
      color: inherit; text-decoration: none; }
    li a:hover { background: #262831; }
    .foto { position: relative; width: 40px; height: 40px; border-radius: 50%; background: #343641; flex: none;
      display: grid; place-items: center; overflow: hidden; font-weight: 600; text-transform: uppercase; }
    .foto img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .acciones { display: flex; gap: 8px; padding: 0 20px 12px; }
    .txt { min-width: 0; }
    .txt div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nombre { color: #b9bbc6; font-size: 13px; }
    .ver { color: #7cc4ff; font-size: 12px; margin-left: 6px; }
    .vacio, .mas { padding: 16px 8px; color: #b9bbc6; }
    .mas button { width: 100%; }
    [hidden] { display: none !important; }
  `;

  const anfitrion = el('div', { id: ID_PANEL });
  const raiz = anfitrion.attachShadow({ mode: 'open' });
  const hoja = new CSSStyleSheet();
  hoja.replaceSync(CSS);
  raiz.adoptedStyleSheets = [hoja];

  const estado = el('p', { className: 'estado', role: 'status', textContent: 'Empezando…' });
  const aviso = el('p', { className: 'aviso', hidden: true });
  const cuerpo = el('div', { hidden: true });
  const lista = el('ul');
  const cerrar = el('button', { type: 'button', textContent: 'Cancelar' });
  cerrar.onclick = () => {
    control.abort();
    anfitrion.remove();
  };
  raiz.append(
    el(
      'section',
      { className: 'panel', 'aria-label': 'Quién me sigue' },
      el('header', {}, el('h1', { textContent: 'Quién me sigue' }), cerrar),
      estado,
      aviso,
      cuerpo,
      lista
    )
  );
  document.body.append(anfitrion);

  function avisar(texto) {
    aviso.textContent = texto;
    aviso.hidden = false;
  }

  function fila(c) {
    const usuario = el('div', { textContent: c.usuario });
    if (c.verificada) usuario.append(el('span', { className: 'ver', textContent: '✓ verificada' }));
    const foto = el('div', { className: 'foto', 'aria-hidden': 'true', textContent: c.usuario[0] });
    if (c.foto) {
      const img = el('img', { alt: '', loading: 'lazy' });
      img.onerror = () => img.remove(); // queda la inicial
      img.src = c.foto;
      foto.append(img);
    }
    return el(
      'li',
      {},
      el(
        'a',
        { href: `/${encodeURIComponent(c.usuario)}/`, target: '_blank', rel: 'noopener' },
        foto,
        el('div', { className: 'txt' }, usuario, el('div', { className: 'nombre', textContent: c.nombre }))
      )
    );
  }

  function descargarCSV(cuentas, nombre) {
    // El apóstrofo evita que Excel tome un nombre que empieza con = + - @ como fórmula.
    const celda = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const filas = [
      ['usuario', 'nombre', 'verificada', 'privada'],
      ...cuentas.map((c) => [c.usuario, c.nombre, c.verificada ? 'sí' : 'no', c.privada ? 'sí' : 'no']),
    ];
    const blob = new Blob(['\ufeff' + filas.map((f) => f.map(celda).join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: `${nombre}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function mostrarGrupos(grupos) {
    let actual = grupos[0];
    let limite = CONFIG.porTanda;

    const buscador = el('input', {
      type: 'search',
      placeholder: 'Buscar por usuario o nombre',
      'aria-label': 'Buscar por usuario o nombre',
    });
    const soloVerif = el('input', { type: 'checkbox' });
    const textoVerif = el('span');
    const csv = el('button', { type: 'button', textContent: 'Descargar CSV' });

    const filtradas = () => {
      const t = buscador.value.trim().toLowerCase();
      return actual.cuentas.filter(
        (c) => (!soloVerif.checked || c.verificada) && `${c.usuario} ${c.nombre}`.toLowerCase().includes(t)
      );
    };

    const botones = grupos.map((g) => {
      const b = el('button', { type: 'button' }, el('b', { textContent: g.cuentas.length }), g.titulo);
      b.onclick = () => {
        actual = g;
        reiniciar();
      };
      return b;
    });

    function dibujar() {
      const visibles = filtradas();
      botones.forEach((b, i) => b.setAttribute('aria-pressed', String(grupos[i] === actual)));
      textoVerif.textContent = `Solo verificadas (${actual.cuentas.filter((c) => c.verificada).length})`;
      lista.replaceChildren(...visibles.slice(0, limite).map(fila));
      if (!visibles.length) lista.append(el('li', { className: 'vacio', textContent: 'No hay cuentas para mostrar.' }));
      if (visibles.length > limite) {
        const mas = el('button', { type: 'button', textContent: `Ver más (${visibles.length - limite})` });
        mas.onclick = () => {
          limite += CONFIG.porTanda;
          dibujar();
        };
        lista.append(el('li', { className: 'mas' }, mas));
      }
    }
    function reiniciar() {
      limite = CONFIG.porTanda;
      lista.scrollTop = 0;
      dibujar();
    }

    buscador.oninput = reiniciar;
    soloVerif.onchange = reiniciar;
    csv.onclick = () => descargarCSV(filtradas(), actual.archivo);

    const otraVez = el('button', { type: 'button', textContent: 'Escanear de nuevo' });
    otraVez.onclick = escanear;
    const borrar = el('button', { type: 'button', textContent: 'Borrar guardado', hidden: !leerGuardado() });
    borrar.onclick = () => {
      localStorage.removeItem(CLAVE);
      borrar.hidden = true;
    };

    cuerpo.replaceChildren(
      el('div', { className: 'acciones' }, otraVez, borrar),
      el('div', { className: 'tabs' }, ...botones),
      el('div', { className: 'filtros' }, buscador, el('label', {}, soloVerif, textoVerif), csv)
    );
    cuerpo.hidden = false;
    dibujar();
  }

  // ---------- Programa ----------
  function mostrar({ fecha, siguiendo, seguidores, incompleto }) {
    const idsSigo = new Set(siguiendo.map((c) => c.id));
    const idsMeSiguen = new Set(seguidores.map((c) => c.id));
    const cuando = new Date(fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', hour12: false });

    estado.textContent = `Seguís a ${siguiendo.length} y te siguen ${seguidores.length}. Escaneo del ${cuando}.`;
    if (incompleto) {
      avisar(
        'Instagram entregó menos cuentas que las que figuran en tu perfil. ' +
          'Puede haber errores: verificá en el perfil antes de sacar conclusiones.'
      );
    }
    mostrarGrupos([
      { titulo: 'No te siguen', archivo: 'no-te-siguen', cuentas: siguiendo.filter((c) => !idsMeSiguen.has(c.id)) },
      { titulo: 'Se siguen', archivo: 'se-siguen', cuentas: siguiendo.filter((c) => idsMeSiguen.has(c.id)) },
      { titulo: 'No seguís', archivo: 'no-seguis', cuentas: seguidores.filter((c) => !idsSigo.has(c.id)) },
    ]);
    cerrar.textContent = 'Cerrar';
  }

  async function escanear() {
    cerrar.textContent = 'Cancelar';
    estado.textContent = 'Empezando…';
    aviso.hidden = true;
    cuerpo.hidden = true;
    lista.replaceChildren();

    try {
      // Totales oficiales: solo sirven para avisar si una lista llegó incompleta.
      let totales = {};
      try {
        totales = (await pedirUnaVez(`/api/v1/users/${miId}/info/`)).user ?? {};
      } catch (e) {
        if (e.name === 'AbortError') throw e;
      }
      const de = (n) => (Number.isFinite(n) ? ` de ${n}` : '');

      const sigo = await leerLista('following', (n) => {
        estado.textContent = `Leyendo a quiénes seguís: ${n}${de(totales.following_count)}`;
      });
      const meSiguen = await leerLista('followers', (n) => {
        estado.textContent = `Leyendo quiénes te siguen: ${n}${de(totales.follower_count)}`;
      });

      const orden = (a, b) => a.usuario.localeCompare(b.usuario);
      const escaneo = {
        fecha: Date.now(),
        siguiendo: [...sigo.values()].sort(orden),
        seguidores: [...meSiguen.values()].sort(orden),
        incompleto: sigo.size < totales.following_count || meSiguen.size < totales.follower_count,
      };
      const guardado = guardar(escaneo);
      mostrar(escaneo);
      if (!guardado) estado.textContent += ' No se pudo guardar en este navegador.';
    } catch (e) {
      if (e.name === 'AbortError') return;
      // Con una lista a medias la comparación daría resultados falsos: se muestra el último escaneo completo, si hay.
      const anterior = leerGuardado();
      if (anterior) mostrar(anterior);
      else estado.textContent = 'No se pudo completar la lectura.';
      avisar(anterior ? `${e.message} Abajo ves el escaneo anterior.` : e.message);
      cerrar.textContent = 'Cerrar';
    }
  }

  const guardado = leerGuardado();
  if (guardado) mostrar(guardado);
  else await escanear();
})();
