'use strict';
const $ = s => document.querySelector(s);
let yo = null, productos = [], instalar = false, reporte = null;

const dinero = n => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(n);
const esBajo = p => Number(p.stock) <= Number(p.stock_minimo);

async function api(accion, datos, params = {}) {
  const url = 'api/index.php?' + new URLSearchParams({ accion, ...params });
  const op = datos ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'inventario' },
    body: JSON.stringify(datos)
  } : {};
  const r = await fetch(url, op);
  const j = await r.json().catch(() => ({ error: 'Respuesta no válida. Abre el sistema desde http://localhost/inventario/' }));
  if (!r.ok || j.error) {
    if (r.status === 401 && yo) { yo = null; await iniciar(); }
    throw new Error(j.error || 'Error inesperado');
  }
  return j;
}

let reloj;
function aviso(msg, error = false) {
  const a = $('#aviso');
  a.textContent = msg;
  a.className = error ? 'error' : '';
  a.hidden = false;
  clearTimeout(reloj);
  reloj = setTimeout(() => a.hidden = true, 4000);
}
window.addEventListener('unhandledrejection', e => aviso(e.reason.message, true));

// Tablas construidas con textContent: los datos nunca se interpretan como HTML
function tabla(destino, columnas, filas, claseFila) {
  const cont = $(destino);
  cont.replaceChildren();
  if (!filas.length) {
    const p = document.createElement('p');
    p.className = 'vacio';
    p.textContent = 'Sin registros.';
    cont.append(p);
    return;
  }
  const t = document.createElement('table');
  const cab = t.createTHead().insertRow();
  columnas.forEach(([titulo]) => cab.append(Object.assign(document.createElement('th'), { textContent: titulo })));
  const cuerpo = t.createTBody();
  filas.forEach(f => {
    const tr = cuerpo.insertRow();
    if (claseFila) tr.className = claseFila(f);
    columnas.forEach(([, valor]) => tr.insertCell().append(valor(f)));
  });
  cont.append(t);
}
function botones(...lista) {
  const d = document.createElement('div');
  d.className = 'acciones';
  lista.forEach(([texto, fn, clase = '']) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: texto, className: clase });
    b.onclick = fn;
    d.append(b);
  });
  return d;
}

const colProductos = [
  ['Código', p => p.codigo], ['Nombre', p => p.nombre], ['Categoría', p => p.categoria],
  ['Precio', p => dinero(p.precio)], ['Stock', p => String(p.stock)], ['Mínimo', p => String(p.stock_minimo)]
];
const colMovimientos = [
  ['Fecha', m => m.fecha], ['Código', m => m.codigo], ['Producto', m => m.producto], ['Tipo', m => m.tipo],
  ['Cantidad', m => String(m.cantidad)], ['Stock', m => String(m.stock_resultante)],
  ['Usuario', m => m.usuario], ['Nota', m => m.nota]
];

/* ---------- Acceso ---------- */
async function iniciar() {
  const e = await api('estado');
  instalar = e.instalar;
  yo = e.usuario;
  $('#acceso').hidden = !!yo;
  $('#app').hidden = !yo;
  if (!yo) {
    $('#textoAcceso').textContent = instalar ? 'Primer uso: crea la cuenta de administrador (contraseña de 8 caracteres o más).' : 'Inicia sesión para continuar.';
    $('#campoNombre').hidden = !instalar;
    $('#botonAcceso').textContent = instalar ? 'Crear administrador' : 'Ingresar';
    return;
  }
  $('#quien').textContent = `${yo.nombre} (${yo.rol})`;
  document.querySelectorAll('.solo-admin').forEach(el => el.hidden = yo.rol !== 'admin');
  await mostrar('panel');
}

$('#formAcceso').onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  const datos = Object.fromEntries(new FormData(f));
  if (instalar) await api('instalar', datos);
  await api('login', datos);
  f.reset();
  await iniciar();
};
$('#salir').onclick = async () => { await api('logout', {}); location.reload(); };

/* ---------- Navegación ---------- */
async function mostrar(vista) {
  document.querySelectorAll('.vista').forEach(v => v.hidden = v.id !== vista);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('activo', b.dataset.vista === vista));
  if (vista === 'usuarios') return cargarUsuarios();
  productos = await api('productos');
  if (vista === 'panel') pintarPanel();
  if (vista === 'productos') pintarProductos();
  if (vista === 'movimientos') await pintarMovimientos();
  if (vista === 'reportes') await generarReporte();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => mostrar(b.dataset.vista));

function pintarPanel() {
  const bajos = productos.filter(esBajo);
  const datos = [
    ['Productos', productos.length],
    ['Unidades en stock', productos.reduce((s, p) => s + Number(p.stock), 0)],
    ['Valor del inventario', dinero(productos.reduce((s, p) => s + p.stock * p.precio, 0))],
    ['Con stock bajo', bajos.length]
  ];
  $('#resumen').replaceChildren(...datos.map(([titulo, valor]) => {
    const d = document.createElement('div');
    d.className = 'tarjeta';
    d.append(titulo, Object.assign(document.createElement('b'), { textContent: valor }));
    return d;
  }));
  tabla('#tablaBajos', colProductos, bajos, () => 'bajo');
}

/* ---------- Productos ---------- */
function pintarProductos() {
  const q = $('#buscar').value.toLowerCase();
  const lista = productos.filter(p => `${p.codigo} ${p.nombre} ${p.categoria}`.toLowerCase().includes(q));
  const cols = [...colProductos];
  if (yo.rol === 'admin') cols.push(['Acciones', p => botones(
    ['Editar', () => editarProducto(p)],
    ['Eliminar', () => eliminarProducto(p), 'peligro']
  )]);
  tabla('#tablaProductos', cols, lista, p => esBajo(p) ? 'bajo' : '');
}
$('#buscar').oninput = pintarProductos;

const fp = $('#formProducto');
function editarProducto(p) {
  ['id', 'codigo', 'nombre', 'categoria', 'precio', 'stock', 'stock_minimo'].forEach(c => fp.elements[c].value = p[c]);
  fp.elements.stock.disabled = true;
  fp.scrollIntoView({ behavior: 'smooth' });
}
// El id es un campo oculto: reset() no lo limpia, hay que hacerlo a mano
fp.onreset = () => { fp.elements.id.value = ''; fp.elements.stock.disabled = false; };
fp.onsubmit = async e => {
  e.preventDefault();
  await api('producto_guardar', Object.fromEntries(new FormData(fp)));
  fp.reset();
  aviso('Producto guardado.');
  await mostrar('productos');
};
async function eliminarProducto(p) {
  if (!confirm(`¿Eliminar "${p.nombre}"?`)) return;
  await api('producto_eliminar', { id: p.id });
  fp.reset();
  aviso('Producto eliminado.');
  await mostrar('productos');
}

/* ---------- Movimientos ---------- */
async function pintarMovimientos() {
  const sel = $('#formMovimiento').elements.producto_id;
  sel.replaceChildren(new Option('Selecciona…', ''), ...productos.map(p => new Option(`${p.codigo} - ${p.nombre} (stock: ${p.stock})`, p.id)));
  tabla('#tablaRecientes', colMovimientos, (await api('movimientos')).slice(0, 20));
}
$('#formMovimiento').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, boton = f.querySelector('button');
  boton.disabled = true; // evita registros duplicados por doble clic
  try {
    const r = await api('movimiento_crear', Object.fromEntries(new FormData(f)));
    f.reset();
    aviso(`Movimiento registrado. Stock actual: ${r.stock}`);
    await mostrar('movimientos');
  } finally { boton.disabled = false; }
};

/* ---------- Reportes ---------- */
async function generarReporte() {
  const d = Object.fromEntries(new FormData($('#formReporte')));
  let titulo, columnas, filas, total;
  if (d.reporte === 'movimientos') {
    titulo = `Movimientos (${d.desde || 'inicio'} a ${d.hasta || 'hoy'})`;
    columnas = colMovimientos;
    filas = await api('movimientos', null, { desde: d.desde, hasta: d.hasta, tipo: d.tipo });
    const suma = t => filas.filter(m => m.tipo === t).reduce((s, m) => s + Number(m.cantidad), 0);
    total = `Unidades que entraron: ${suma('entrada')} · Unidades que salieron: ${suma('salida')}`;
  } else {
    filas = d.reporte === 'bajos' ? productos.filter(esBajo) : productos;
    titulo = d.reporte === 'bajos' ? 'Productos con stock bajo' : 'Inventario valorizado';
    columnas = [...colProductos, ['Valor total', p => dinero(p.stock * p.precio)]];
    total = `Valor total: ${dinero(filas.reduce((s, p) => s + p.stock * p.precio, 0))}`;
  }
  reporte = { nombre: d.reporte, columnas, filas };
  $('#tituloReporte').textContent = titulo;
  $('#totalReporte').textContent = total;
  tabla('#tablaReporte', columnas, filas);
}
$('#formReporte').onsubmit = async e => { e.preventDefault(); productos = await api('productos'); await generarReporte(); };
$('#formReporte').onchange = generarReporte;
$('#imprimir').onclick = () => window.print();
$('#exportar').onclick = () => {
  const celda = v => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas maliciosas en Excel
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lineas = [reporte.columnas.map(c => celda(c[0])), ...reporte.filas.map(f => reporte.columnas.map(c => celda(c[1](f))))];
  const blob = new Blob(['\ufeff' + lineas.map(l => l.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `reporte_${reporte.nombre}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
};

/* ---------- Usuarios ---------- */
const fu = $('#formUsuario');
async function cargarUsuarios() {
  tabla('#tablaUsuarios', [
    ['Nombre', u => u.nombre], ['Usuario', u => u.usuario], ['Rol', u => u.rol],
    ['Estado', u => Number(u.activo) ? 'Activo' : 'Inactivo'],
    ['Acciones', u => botones(['Editar', () => {
      ['id', 'nombre', 'usuario', 'rol'].forEach(c => fu.elements[c].value = u[c]);
      fu.elements.clave.value = '';
      fu.elements.activo.checked = !!Number(u.activo);
    }])]
  ], await api('usuarios'));
}
fu.onreset = () => fu.elements.id.value = '';
fu.onsubmit = async e => {
  e.preventDefault();
  await api('usuario_guardar', { ...Object.fromEntries(new FormData(fu)), activo: fu.elements.activo.checked });
  fu.reset();
  aviso('Usuario guardado.');
  await cargarUsuarios();
};

iniciar().catch(e => aviso(e.message, true));
