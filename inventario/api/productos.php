<?php
switch ($accion) {
    case 'productos':
        sesion();
        responder(sql('SELECT id,codigo,nombre,categoria,precio,stock,stock_minimo FROM productos WHERE activo=1 ORDER BY nombre')->fetchAll());

    case 'producto_guardar':
        $yo = sesion(true);
        $id = (int)($datos['id'] ?? 0);
        $precio = filter_var($datos['precio'] ?? null, FILTER_VALIDATE_FLOAT);
        if ($precio === false || $precio < 0 || $precio > 9999999999) fallo('Precio no válido.');
        $campos = [texto($datos,'codigo',30), texto($datos,'nombre',120), texto($datos,'categoria',60,false),
                   $precio, entero($datos,'stock_minimo')];
        if ($id) { // el stock solo cambia mediante entradas y salidas
            sql('UPDATE productos SET codigo=?,nombre=?,categoria=?,precio=?,stock_minimo=? WHERE id=? AND activo=1',
                array_merge($campos, [$id]));
        } else {
            $inicial = entero($datos,'stock');
            $db->beginTransaction();
            sql('INSERT INTO productos(codigo,nombre,categoria,precio,stock_minimo,stock) VALUES(?,?,?,?,?,?)',
                array_merge($campos, [$inicial]));
            if ($inicial > 0) {
                sql("INSERT INTO movimientos(producto_id,usuario_id,tipo,cantidad,stock_resultante,nota,fecha)
                     VALUES(?,?,'entrada',?,?,'Inventario inicial',?)",
                    [$db->lastInsertId(), $yo['id'], $inicial, $inicial, date('Y-m-d H:i:s')]);
            }
            $db->commit();
        }
        responder(['ok' => true]);

    case 'producto_eliminar':
        sesion(true);
        $id = entero($datos,'id',1);
        $usado = sql('SELECT 1 FROM movimientos WHERE producto_id=? LIMIT 1', [$id])->fetch();
        // Con historial se oculta (para no dañar reportes); sin historial se borra
        sql($usado ? 'UPDATE productos SET activo=0 WHERE id=?' : 'DELETE FROM productos WHERE id=?', [$id]);
        responder(['ok' => true]);
}
