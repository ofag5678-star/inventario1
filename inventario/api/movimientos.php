<?php
switch ($accion) {
    case 'movimiento_crear':
        $yo = sesion();
        $pid = entero($datos,'producto_id',1);
        $cant = entero($datos,'cantidad',1);
        $tipo = $datos['tipo'] ?? '';
        if (!in_array($tipo, ['entrada','salida'], true)) fallo('Tipo de movimiento no válido.');
        $nota = texto($datos,'nota',200,false);
        $db->beginTransaction();
        // FOR UPDATE bloquea la fila: evita que dos salidas simultáneas dejen stock negativo
        $p = sql('SELECT stock FROM productos WHERE id=? AND activo=1 FOR UPDATE', [$pid])->fetch();
        if (!$p) fallo('Producto no encontrado.', 404);
        $nuevo = (int)$p['stock'] + ($tipo === 'entrada' ? $cant : -$cant);
        if ($nuevo < 0) fallo("Stock insuficiente. Disponible: {$p['stock']}.");
        if ($nuevo > 2000000000) fallo('La cantidad supera el máximo permitido.');
        sql('UPDATE productos SET stock=? WHERE id=?', [$nuevo,$pid]);
        sql('INSERT INTO movimientos(producto_id,usuario_id,tipo,cantidad,stock_resultante,nota,fecha) VALUES(?,?,?,?,?,?,?)',
            [$pid,$yo['id'],$tipo,$cant,$nuevo,$nota,date('Y-m-d H:i:s')]);
        $db->commit();
        responder(['ok' => true, 'stock' => $nuevo]);

    case 'movimientos':
        sesion();
        $where = []; $params = [];
        foreach (['desde' => ['>=', ' 00:00:00'], 'hasta' => ['<=', ' 23:59:59']] as $k => [$op, $hora]) {
            $f = (string)($_GET[$k] ?? '');
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $f)) { $where[] = "m.fecha $op ?"; $params[] = $f . $hora; }
        }
        if (in_array($_GET['tipo'] ?? '', ['entrada','salida'], true)) { $where[] = 'm.tipo=?'; $params[] = $_GET['tipo']; }
        $filtro = $where ? 'WHERE ' . implode(' AND ', $where) : '';
        responder(sql("SELECT m.fecha,p.codigo,p.nombre AS producto,m.tipo,m.cantidad,m.stock_resultante,u.usuario,m.nota
                       FROM movimientos m JOIN productos p ON p.id=m.producto_id JOIN usuarios u ON u.id=m.usuario_id
                       $filtro ORDER BY m.id DESC", $params)->fetchAll());
}
