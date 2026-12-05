<?php
require __DIR__ . '/config.php';
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict']);
session_name('INVENTARIO');
session_start();

function responder($datos, int $codigo = 200): void {
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}
function fallo(string $msg, int $codigo = 400): void { responder(['error' => $msg], $codigo); }

set_exception_handler(function (Throwable $e) {
    if ($e instanceof PDOException && $e->getCode() === '23000') fallo('Ese código o usuario ya existe.');
    error_log($e->getMessage());
    fallo('Error del servidor. Verifica que MySQL esté iniciado y que hayas importado database.sql.', 500);
});

$db = new PDO('mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4',
    DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

function sql(string $consulta, array $params = []): PDOStatement {
    global $db;
    $s = $db->prepare($consulta);
    $s->execute($params);
    return $s;
}
function texto(array $d, string $campo, int $max, bool $obligatorio = true): string {
    $v = trim((string)($d[$campo] ?? ''));
    if ($obligatorio && $v === '') fallo("El campo '$campo' es obligatorio.");
    if (preg_match_all('/./us', $v) > $max) fallo("El campo '$campo' admite máximo $max caracteres.");
    return $v;
}
function entero(array $d, string $campo, int $min = 0): int {
    $v = filter_var($d[$campo] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => 1000000000]]);
    if ($v === false) fallo("El campo '$campo' debe ser un número entero desde $min.");
    return $v;
}
function sesion(bool $soloAdmin = false): array {
    // Se consulta en cada petición para que desactivar un usuario tenga efecto inmediato
    $u = sql('SELECT id,nombre,usuario,rol FROM usuarios WHERE id=? AND activo=1', [$_SESSION['uid'] ?? 0])->fetch();
    if (!$u) fallo('Inicia sesión para continuar.', 401);
    if ($soloAdmin && $u['rol'] !== 'admin') fallo('Solo el administrador puede hacer esto.', 403);
    return $u;
}

$accion = (string)($_GET['accion'] ?? '');
$datos = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'inventario') fallo('Petición no permitida.', 403);
    $datos = json_decode(file_get_contents('php://input'), true) ?: [];
}
$escrituras = ['instalar','login','logout','producto_guardar','producto_eliminar','movimiento_crear','usuario_guardar'];
if (in_array($accion, $escrituras, true) && $_SERVER['REQUEST_METHOD'] !== 'POST') fallo('Método no permitido.', 405);

require __DIR__ . '/usuarios.php';
require __DIR__ . '/productos.php';
require __DIR__ . '/movimientos.php';
fallo('Acción no encontrada.', 404);
