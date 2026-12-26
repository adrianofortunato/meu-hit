<?php
// Busca de dados no Spotify e no MusicBrainz, e leitura/gravação dos baralhos.

const PASTA = __DIR__ . '/dados';
const REGISTRO = __DIR__ . '/impressas.json';
const CONFIG = __DIR__ . '/config.json';

class Aviso extends Exception {}

if (!function_exists('baixar')) {
    /** Baixa uma URL. Devolve [corpo, url final]. */
    function baixar(string $url): array {
        $c = curl_init($url);
        curl_setopt_array($c, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5,
            CURLOPT_TIMEOUT => 20, CURLOPT_ENCODING => '', CURLOPT_CAINFO => __DIR__ . '/libs/cacert.pem',
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_USERAGENT => 'MeuHit/1.0 (jogo caseiro; uso pessoal)',
        ]);
        $corpo = curl_exec($c);
        $erro = curl_error($c);
        $http = curl_getinfo($c, CURLINFO_HTTP_CODE);
        $final = curl_getinfo($c, CURLINFO_EFFECTIVE_URL);
        if ($corpo === false) throw new Aviso('Sem conexão com ' . parse_url($url, PHP_URL_HOST) . ': ' . $erro);
        if ($http >= 400) throw new Aviso(parse_url($url, PHP_URL_HOST) . " respondeu com erro $http", $http);
        return [$corpo, $final];
    }
}

/** Entende link de música ou playlist. Devolve ['track'|'playlist', id]. */
function lerLink(string $link): array {
    $link = trim($link);
    if (preg_match('~^https://(spotify\.link|spotify\.app\.link)/~', $link)) $link = baixar($link)[1];
    if (preg_match('~^(?:https?://open\.spotify\.com/(?:intl-[\w-]+/)?(?:embed/)?|spotify:)(track|playlist)[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])~', $link, $m)) return [$m[1], $m[2]];
    throw new Aviso('Isso não parece link de música ou playlist do Spotify');
}

function entidade(string $tipo, string $id): array {
    [$html] = baixar("https://open.spotify.com/embed/$tipo/$id");
    if (!preg_match('~<script id="__NEXT_DATA__"[^>]*>(.*?)</script>~s', $html, $m)) throw new Aviso('O Spotify mudou a página e não consegui ler os dados');
    $j = json_decode($m[1], true);
    $e = $j['props']['pageProps']['state']['data']['entity'] ?? null;
    if (!$e) throw new Aviso('O Spotify não encontrou esse link (pode ser privado ou ter saído do ar)');
    return $e;
}

/** Tira "Remastered 2011", "feat.", "Radio Edit" e parecidos do título. */
function limparTitulo(string $t): string {
    $t = preg_replace('~\s+-\s+(?=[^-]*(remaster|version|vers[aã]o|edit\b|mix|remix|mono|stereo|from |soundtrack|rerecorded|deluxe|ao vivo|live\b)).*$~iu', '', $t);
    $t = preg_replace('~\s*[(\[][^)\]]*(remaster|version|mono|stereo|edition)[^)\]]*[)\]]~iu', '', $t);
    $t = preg_replace('~\s*[(\[](feat\.|part\.|with |from )[^)\]]*[)\]]~iu', '', $t);
    return trim($t);
}

function normal(string $s): string {
    $s = mb_strtolower($s, 'UTF-8');
    $s = str_replace(['’', '‘', '´'], "'", $s);
    return preg_replace('~[^\p{L}\p{N}]~u', '', $s);
}

/** Ano da primeira gravação lançada, segundo o MusicBrainz. null se não achar. */
function anoMusicBrainz(string $titulo, string $artista): ?int {
    $limpo = fn($s) => str_replace(['\\', '"'], ['', ''], $s);
    $q = 'recording:"' . $limpo($titulo) . '" AND artist:"' . $limpo($artista) . '"';
    $url = 'https://musicbrainz.org/ws/2/recording?fmt=json&limit=100&query=' . rawurlencode($q);
    $corpo = null;
    for ($i = 0; $i < 3 && $corpo === null; $i++) {          // limite deles: 1 consulta por segundo
        try { [$corpo] = baixar($url); } catch (Aviso $e) { sleep(2); }
    }
    $anos = [];
    foreach (json_decode($corpo ?? '', true)['recordings'] ?? [] as $r) {
        $ano = (int) substr($r['first-release-date'] ?? '', 0, 4);
        if ($ano >= 1900 && normal(limparTitulo($r['title'] ?? '')) === normal($titulo)) $anos[] = $ano;
    }
    return $anos ? min($anos) : null;
}

function buscarMusica(string $id): array {
    $e = entidade('track', $id);
    $artistas = array_column($e['artists'] ?? [], 'name');
    $titulo = limparTitulo($e['name'] ?? $e['title'] ?? '');
    $spotify = (int) substr($e['releaseDate']['isoString'] ?? '', 0, 4) ?: null;
    $mb = $artistas ? anoMusicBrainz($titulo, $artistas[0]) : null;
    $ano = $spotify && $mb ? min($spotify, $mb) : ($spotify ?: $mb);
    $conferir = '';
    if (!$mb) $conferir = 'Ano só do Spotify, pode ser de coletânea ou remaster';
    elseif ($spotify && $mb !== $spotify) $conferir = "Spotify diz $spotify, MusicBrainz diz $mb";
    return ['id' => $id, 'musica' => $titulo, 'artista' => implode(', ', $artistas), 'ano' => (string) $ano, 'conferir' => $conferir];
}

function buscarPlaylist(string $id): array {
    $e = entidade('playlist', $id);
    $ids = [];
    foreach ($e['trackList'] ?? [] as $t) if (preg_match('~^spotify:track:([A-Za-z0-9]{22})$~', $t['uri'] ?? '', $m)) $ids[] = $m[1];
    return ['nome' => $e['name'] ?? '', 'ids' => array_values(array_unique($ids)), 'cortada' => count($e['trackList'] ?? []) >= 100];
}

function arquivo(string $slug): string {
    if (!preg_match('~^[a-z0-9-]{1,60}$~', $slug)) throw new Aviso('Nome de baralho inválido');
    return PASTA . "/$slug.json";
}

function listar(): array {
    $r = [];
    foreach (glob(PASTA . '/*.json') as $f) $r[basename($f, '.json')] = json_decode(file_get_contents($f), true);
    return $r;
}

function salvar(string $slug, array $b): void {
    $b = [
        'nome' => mb_substr(trim((string) ($b['nome'] ?? '')), 0, 24, 'UTF-8') ?: 'Sem nome',
        'cor' => preg_match('~^#[0-9a-f]{6}$~i', $b['cor'] ?? '') ? $b['cor'] : '#e4572e',
        'musicas' => array_map(fn($m) => [
            'id' => (string) ($m['id'] ?? ''), 'musica' => (string) ($m['musica'] ?? ''), 'artista' => (string) ($m['artista'] ?? ''),
            'ano' => (string) ($m['ano'] ?? ''), 'conferir' => (string) ($m['conferir'] ?? ''),
        ], array_values($b['musicas'] ?? [])),
    ];
    $f = arquivo($slug);
    $tmp = $f . '.tmp';                                       // grava num temporário para nunca deixar o arquivo pela metade
    if (file_put_contents($tmp, json_encode($b, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)) === false || !rename($tmp, $f)) throw new Aviso('Não consegui gravar na pasta dados');
}

/** Registro de impressões: um item por PDF gerado, com as cartas que saíram nele. */
function impressoes(): array {
    if (!is_file(REGISTRO)) return [];
    $j = json_decode(file_get_contents(REGISTRO), true);
    if (!is_array($j)) throw new Aviso('O arquivo impressas.json está com erro de formato. Corrija ou volte a versão anterior dele');
    return $j;
}

/** Grava com uma carta por linha, para o histórico do Git ficar legível. */
function gravarImpressoes(array $lista): void {
    $j = fn($v) => json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    $itens = array_map(fn($i) => " {\n  \"id\": " . $j($i['id']) . ",\n  \"quando\": " . $j($i['quando']) . ",\n  \"arquivo\": " . $j($i['arquivo'])
        . ",\n  \"cartas\": [\n   " . implode(",\n   ", array_map($j, $i['cartas'])) . "\n  ]\n }", $lista);
    $tmp = REGISTRO . '.tmp';
    if (file_put_contents($tmp, "[\n" . implode(",\n", $itens) . "\n]\n") === false || !rename($tmp, REGISTRO)) throw new Aviso('Não consegui gravar o impressas.json');
}

function registrarImpressao(array $p): array {
    $cartas = [];
    foreach ($p['cartas'] ?? [] as $c) {
        if (!preg_match('~^[A-Za-z0-9]{22}$~', $c['id'] ?? '')) throw new Aviso('Carta sem link do Spotify, não registrei a impressão');
        $cartas[] = ['id' => $c['id'], 'ano' => (string) ($c['ano'] ?? ''), 'musica' => (string) ($c['musica'] ?? ''), 'artista' => (string) ($c['artista'] ?? ''), 'baralho' => (string) ($c['baralho'] ?? '')];
    }
    if (!$cartas) throw new Aviso('Nenhuma carta para registrar');
    $quando = (string) ($p['quando'] ?? '');
    if (!preg_match('~^\d{4}-\d\d-\d\d \d\d:\d\d$~', $quando)) throw new Aviso('Data inválida');
    $item = ['id' => bin2hex(random_bytes(4)), 'quando' => $quando, 'arquivo' => (string) ($p['arquivo'] ?? ''), 'cartas' => $cartas];
    $lista = impressoes();
    $lista[] = $item;
    gravarImpressoes($lista);
    return $item;
}

function desfazerImpressao(string $id): void {
    gravarImpressoes(array_values(array_filter(impressoes(), fn($i) => $i['id'] !== $id)));
}

function config(): array {
    return (is_file(CONFIG) ? json_decode(file_get_contents(CONFIG), true) : null) ?: ['endereco' => ''];
}

/** Endereço onde o player está publicado. Os QR das cartas apontam para ele. */
function salvarConfig(string $endereco): array {
    $endereco = trim($endereco);
    if ($endereco !== '') {
        $endereco = rtrim(preg_replace('~(index\.html)?([?#].*)?$~', '', $endereco), '/') . '/';
        if (!preg_match('~^https://[^\s/]+\.[^\s]+/$~', $endereco)) throw new Aviso('O endereço precisa começar com https://');
    }
    $c = ['endereco' => $endereco];
    if (file_put_contents(CONFIG, json_encode($c, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n") === false) throw new Aviso('Não consegui gravar o config.json');
    return $c;
}

/** Atualiza a lista que o app do celular usa para achar a música no modo 30 segundos. */
function exportarPlayer(): void {
    $r = [];
    foreach (listar() as $b) foreach ($b['musicas'] as $m) $r[$m['id']] = [$m['ano'], $m['musica'], $m['artista']];
    file_put_contents(__DIR__ . '/player/cartas.json', json_encode((object) $r, JSON_UNESCAPED_UNICODE));
}
