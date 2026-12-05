'use strict';
// MODO DEMOSTRACIÓN: solo se activa en GitHub Pages (o con ?demo=1).
// Reemplaza la API de PHP/MySQL por datos guardados en este navegador.
// En XAMPP (localhost) este archivo no hace nada.
(() => {
  if (!location.hostname.endsWith('.github.io') && !new URLSearchParams(location.search).has('demo')) return;

  const CLAVE = 'inventario_demo';
  const db = JSON.parse(localStorage.getItem(CLAVE) || 'null') || { usuarios: [], productos: [], movimientos: [], sesion: 0 };
  const guardar = () => localStorage.setItem(CLAVE, JSON.stringify(db));
  const error = (msg, codigo = 400) => { throw { msg, codigo }; };
  const nuevoId = lista => lista.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const publico = u => u && { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol, activo: u.activo };
  const actual = () => db.usuarios.find(u => u.id === db.sesion && u.activo);
  const admin = () => actual()?.rol === 'admin' || error('Solo el administrador puede hacer esto.', 403);
  const ahora = () => new Date().toLocaleString('sv-SE');
  const mover = (p, tipo, cantidad, nota) => {
    const stock = p.stock + (tipo === 'entrada' ? cantidad : -cantidad);
    if (stock < 0) error(`Stock insuficiente. Disponible: ${p.stock}.`);
    p.stock = stock;
    db.movimientos.unshift({ fecha: ahora(), codigo: p.codigo, producto: p.nombre, producto_id: p.id, tipo, cantidad,
      stock_resultante: stock, usuario: actual().usuario, nota });
    return stock;
  };

  // Nota: es una simulación; las contraseñas quedan sin cifrar en el navegador.
  function responder(accion, d, q) {
    if (accion === 'estado') return { instalar: !db.usuarios.length, usuario: publico(actual()) || null };
    if (accion === 'instalar') {
      if (db.usuarios.length) error('El sistema ya fue configurado.', 403);
      if (d.clave.length < 8) error('La contraseña debe tener al menos 8 caracteres.');
      db.usuarios.push({ id: 1, nombre: d.nombre, usuario: d.usuario, clave: d.clave, rol: 'admin', activo: 1 });
      return { ok: true };
    }
    if (accion === 'login') {
      const u = db.usuarios.find(x => x.usuario === d.usuario && x.clave === d.clave && x.activo);
      if (!u) error('Usuario o contraseña incorrectos.', 401);
      db.sesion = u.id;
      return { ok: true };
    }
    if (accion === 'logout') { db.sesion = 0; return { ok: true }; }
    if (!actual()) error('Inicia sesión para continuar.', 401);

    if (accion === 'productos') return db.productos.filter(p => !p.eliminado);
    if (accion === 'producto_guardar') {
      admin();
      const id = Number(d.id);
      if (db.productos.some(p => p.codigo.toLowerCase() === d.codigo.toLowerCase() && p.id !== id)) error('Ese código o usuario ya existe.');
      const campos = { codigo: d.codigo, nombre: d.nombre, categoria: d.categoria, precio: Number(d.precio), stock_minimo: Number(d.stock_minimo) };
      if (id) Object.assign(db.productos.find(p => p.id === id), campos);
      else {
        const p = { id: nuevoId(db.productos), ...campos, stock: 0 };
        db.productos.push(p);
        if (Number(d.stock) > 0) mover(p, 'entrada', Number(d.stock), 'Inventario inicial');
      }
      return { ok: true };
    }
    if (accion === 'producto_eliminar') {
      admin();
      db.productos.find(p => p.id === Number(d.id)).eliminado = true;
      return { ok: true };
    }
    if (accion === 'movimiento_crear') {
      const p = db.productos.find(x => x.id === Number(d.producto_id) && !x.eliminado);
      if (!p) error('Producto no encontrado.', 404);
      return { ok: true, stock: mover(p, d.tipo, Number(d.cantidad), d.nota) };
    }
    if (accion === 'movimientos') {
      const desde = q.get('desde'), hasta = q.get('hasta'), tipo = q.get('tipo');
      return db.movimientos.filter(m => (!desde || m.fecha.slice(0, 10) >= desde) &&
        (!hasta || m.fecha.slice(0, 10) <= hasta) && (!tipo || m.tipo === tipo))
        .map(m => { const p = db.productos.find(x => x.id === m.producto_id); return { ...m, codigo: p.codigo, producto: p.nombre }; });
    }
    if (accion === 'usuarios') { admin(); return db.usuarios.map(publico); }
    if (accion === 'usuario_guardar') {
      admin();
      const id = Number(d.id), activo = d.activo ? 1 : 0;
      if (db.usuarios.some(u => u.usuario.toLowerCase() === d.usuario.toLowerCase() && u.id !== id)) error('Ese código o usuario ya existe.');
      if (id === db.sesion && (d.rol !== 'admin' || !activo)) error('No puedes quitarte el rol de administrador ni desactivarte.');
      if ((!id || d.clave) && d.clave.length < 8) error('La contraseña debe tener al menos 8 caracteres.');
      const campos = { nombre: d.nombre, usuario: d.usuario, rol: d.rol, activo };
      if (d.clave) campos.clave = d.clave;
      if (id) Object.assign(db.usuarios.find(u => u.id === id), campos);
      else db.usuarios.push({ id: nuevoId(db.usuarios), ...campos });
      return { ok: true };
    }
    error('Acción no encontrada.', 404);
  }

  const fetchReal = window.fetch.bind(window);
  window.fetch = async (url, op = {}) => {
    if (!String(url).startsWith('api/')) return fetchReal(url, op);
    const q = new URLSearchParams(String(url).split('?')[1]);
    try {
      const r = responder(q.get('accion'), op.body ? JSON.parse(op.body) : {}, q);
      guardar();
      return new Response(JSON.stringify(r));
    } catch (e) {
      return new Response(JSON.stringify({ error: e.msg || 'Error inesperado' }), { status: e.codigo || 500 });
    }
  };

  const banner = document.createElement('p');
  banner.textContent = 'Modo demostración: los datos se guardan solo en este navegador (sin MySQL). No uses contraseñas reales.';
  banner.style.cssText = 'margin:0;padding:8px;text-align:center;background:#fde68a;color:#000';
  document.body.prepend(banner);
})();
