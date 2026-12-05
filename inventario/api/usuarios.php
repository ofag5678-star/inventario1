<?php
function clave_valida(array $d): string {
    $c = (string)($d['clave'] ?? '');
    if (strlen($c) < 8) fallo('La contraseña debe tener al menos 8 caracteres.');
    return password_hash($c, PASSWORD_DEFAULT);
}
function hay_usuarios(): bool { return (int)sql('SELECT COUNT(*) FROM usuarios')->fetchColumn() > 0; }

switch ($accion) {
    case 'estado':
        if (!hay_usuarios()) responder(['instalar' => true, 'usuario' => null]);
        $u = sql('SELECT id,nombre,usuario,rol FROM usuarios WHERE id=? AND activo=1', [$_SESSION['uid'] ?? 0])->fetch();
        responder(['instalar' => false, 'usuario' => $u ?: null]);

    case 'instalar': // solo funciona mientras no exista ningún usuario
        if (hay_usuarios()) fallo('El sistema ya fue configurado.', 403);
        sql("INSERT INTO usuarios(nombre,usuario,clave,rol) VALUES(?,?,?,'admin')",
            [texto($datos,'nombre',100), texto($datos,'usuario',50), clave_valida($datos)]);
        responder(['ok' => true]);

    case 'login':
        $u = sql('SELECT * FROM usuarios WHERE usuario=? AND activo=1', [texto($datos,'usuario',50)])->fetch();
        if (!$u || !password_verify((string)($datos['clave'] ?? ''), $u['clave'])) {
            sleep(1);
            fallo('Usuario o contraseña incorrectos.', 401);
        }
        session_regenerate_id(true);
        $_SESSION['uid'] = $u['id'];
        responder(['ok' => true]);

    case 'logout':
        $_SESSION = [];
        session_destroy();
        responder(['ok' => true]);

    case 'usuarios':
        sesion(true);
        responder(sql('SELECT id,nombre,usuario,rol,activo FROM usuarios ORDER BY nombre')->fetchAll());

    case 'usuario_guardar':
        $yo = sesion(true);
        $id = (int)($datos['id'] ?? 0);
        $nombre = texto($datos,'nombre',100);
        $usuario = texto($datos,'usuario',50);
        $rol = ($datos['rol'] ?? '') === 'admin' ? 'admin' : 'operador';
        $activo = empty($datos['activo']) ? 0 : 1;
        if ($id === (int)$yo['id'] && ($rol !== 'admin' || !$activo))
            fallo('No puedes quitarte el rol de administrador ni desactivarte.');
        if ($id) {
            $hash = ($datos['clave'] ?? '') !== '' ? clave_valida($datos) : null;
            sql('UPDATE usuarios SET nombre=?,usuario=?,rol=?,activo=?,clave=COALESCE(?,clave) WHERE id=?',
                [$nombre,$usuario,$rol,$activo,$hash,$id]);
        } else {
            sql('INSERT INTO usuarios(nombre,usuario,clave,rol,activo) VALUES(?,?,?,?,?)',
                [$nombre,$usuario,clave_valida($datos),$rol,$activo]);
        }
        responder(['ok' => true]);
}
