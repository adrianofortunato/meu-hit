<?php
require __DIR__ . '/lib.php';
ini_set('display_errors', '0');
set_time_limit(90);
header('Content-Type: application/json; charset=utf-8');

try {
    // Este cabeçalho só o próprio app consegue mandar; bloqueia outros sites abertos no navegador.
    if (($_SERVER['HTTP_X_MEU_HIT'] ?? '') !== '1') throw new Aviso('Pedido recusado');
    $p = json_decode(file_get_contents('php://input'), true) ?: [];
    switch ($_GET['acao'] ?? '') {
        case 'listar':   $r = (object) listar(); break;
        case 'link':     [$tipo, $id] = lerLink($p['link'] ?? ''); $r = ['tipo' => $tipo, 'id' => $id]; break;
        case 'musica':   $r = buscarMusica(lerLink('spotify:track:' . ($p['id'] ?? ''))[1]); break;
        case 'playlist': $r = buscarPlaylist(lerLink('spotify:playlist:' . ($p['id'] ?? ''))[1]); break;
        case 'salvar':   salvar($p['slug'] ?? '', $p['baralho'] ?? []); exportarPlayer(); $r = ['ok' => true]; break;
        case 'config': $r = isset($p['endereco']) ? salvarConfig((string) $p['endereco']) : config(); break;
        case 'impressoes': $r = impressoes(); break;
        case 'registrar': $r = registrarImpressao($p); break;
        case 'desfazer': desfazerImpressao((string) ($p['id'] ?? '')); $r = ['ok' => true]; break;
        case 'excluir':  $f = arquivo($p['slug'] ?? ''); if (is_file($f)) rename($f, $f . '.excluido'); exportarPlayer(); $r = ['ok' => true]; break;
        default: throw new Aviso('Ação desconhecida');
    }
    echo json_encode($r, JSON_UNESCAPED_UNICODE);
} catch (Aviso $e) {
    http_response_code(422);
    echo json_encode(['erro' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['erro' => 'Erro interno: ' . $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
