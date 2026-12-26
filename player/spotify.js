// Login do Spotify Premium (OAuth com PKCE, sem senha nem segredo no código) e player de música inteira.
const Premium = (() => {
  const VOLTA = location.origin + location.pathname.replace(/index\.html$/, '');
  const ESCOPOS = 'streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state';
  const CHAVE = 'meu-hit-spotify', PEDIDO = 'meu-hit-login';
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const guardar = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* navegação privada */ } };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const sorteio = () => b64(crypto.getRandomValues(new Uint8Array(48)));

  let clientId = '', sessao = ler(CHAVE), player, aparelho, renovando, aoMudar = () => {};
  const falha = m => { throw new Error(m); };
  const prazo = (p, ms, m) => Promise.race([p, new Promise((_, n) => setTimeout(() => n(new Error(m)), ms))]);

  async function pedirToken(dados) {
    const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId, ...dados }) });
    if (!r.ok) { if (r.status < 500) { sessao = null; guardar(CHAVE); } falha('O login do Spotify não valeu. Entre de novo.'); }
    const j = await r.json();
    sessao = { token: j.access_token, renovar: j.refresh_token || sessao?.renovar, ate: Date.now() + (j.expires_in - 60) * 1000 };
    guardar(CHAVE, sessao); return sessao.token;
  }
  function token() {
    if (!sessao) return Promise.reject(new Error('Entre no Spotify de novo.'));
    if (Date.now() < sessao.ate) return Promise.resolve(sessao.token);
    renovando ||= pedirToken({ grant_type: 'refresh_token', refresh_token: sessao.renovar }).finally(() => renovando = null);
    return renovando;
  }

  async function entrar() {
    const verificador = sorteio(), estado = sorteio();
    guardar(PEDIDO, { verificador, estado });
    const desafio = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador)));
    location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: VOLTA, scope: ESCOPOS, state: estado, code_challenge_method: 'S256', code_challenge: desafio });
  }
  function sair() { if (player) player.disconnect(); player = aparelho = null; sessao = null; guardar(CHAVE); }

  /** Lê a configuração e termina o login quando o Spotify devolve para cá. */
  async function iniciar() {
    try { clientId = (await (await fetch('config.json')).json()).clientId || ''; } catch { /* sem configuração, fica na prévia */ }
    const q = new URLSearchParams(location.search), p = ler(PEDIDO);
    if (q.has('code') || q.has('error')) {
      history.replaceState(null, '', location.pathname); guardar(PEDIDO);
      if (q.has('error')) falha('Você não autorizou o Spotify.');
      if (!p || p.estado !== q.get('state')) falha('O login não foi concluído. Tente de novo.');
      await pedirToken({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: VOLTA, code_verifier: p.verificador });
    }
    if (sessao && clientId) carregar().catch(() => {});       // adianta o download do player
  }
  let sdk;
  function carregar() {
    return sdk ||= new Promise((ok, erro) => {
      window.onSpotifyWebPlaybackSDKReady = ok;
      const s = document.createElement('script'); s.src = 'https://sdk.scdn.co/spotify-player.js';
      s.onerror = () => { sdk = null; erro(new Error('Não consegui carregar o player do Spotify.')); }; document.head.append(s);
    });
  }
  let conexao;
  const conectar = () => aparelho ? Promise.resolve() : conexao ||= ligar().finally(() => conexao = null);
  async function ligar() {
    await prazo(carregar(), 12000, 'O player do Spotify demorou demais.');
    if (player) player.disconnect();
    player = new Spotify.Player({ name: 'Meu Hit', volume: 1, getOAuthToken: cb => token().then(cb, () => {}) });
    const pronto = new Promise((ok, erro) => {
      player.addListener('ready', e => { aparelho = e.device_id; ok(); });
      player.addListener('not_ready', () => aparelho = null);
      player.addListener('account_error', () => erro(new Error('Essa conta não é Premium.')));
      player.addListener('authentication_error', () => erro(new Error('O login do Spotify expirou. Entre de novo.')));
      player.addListener('initialization_error', () => erro(new Error('Este navegador não toca Spotify Premium.')));
    });
    player.addListener('player_state_changed', s => { soando = !!s && !s.paused; aoMudar(soando); });
    player.activateElement(); player.connect();               // precisa acontecer dentro do toque do dedo
    await prazo(pronto, 12000, 'O Spotify não conectou.');
  }
  // Transição rápida: a atual some e a próxima entra subindo, sem sobrepor (regra do Spotify). No iPhone o volume é travado pelo sistema e a troca é direta.
  let volume = 1, rampa = 0, soando = false;
  async function transicao(alvo, ms) {
    const minha = ++rampa, inicio = volume, t0 = performance.now();
    while (minha === rampa) {
      const p = Math.min(1, (performance.now() - t0) / ms);
      volume = inicio + (alvo - inicio) * p;
      player.setVolume(Math.max(volume, 0.0001)).catch(() => {});
      if (p === 1) return;
      await new Promise(ok => setTimeout(ok, 40));
    }
  }
  async function tocar(id) {
    if (player) player.activateElement();
    await conectar();
    if (soando) await transicao(0, 250);
    else { rampa++; volume = 0; await player.setVolume(0.0001).catch(() => {}); }
    try { await pedirMusica(id); soando = true; }
    finally { transicao(1, 350); }
  }
  async function pedirMusica(id) {
    const pedir = async () => fetch('https://api.spotify.com/v1/me/player/play?device_id=' + aparelho, { method: 'PUT', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ uris: ['spotify:track:' + id] }) });
    let r = await pedir();
    if (r.status === 404) { await new Promise(ok => setTimeout(ok, 1200)); r = await pedir(); }   // aparelho recém-criado demora a aparecer
    if (!r.ok) falha(r.status === 403 ? 'O Spotify recusou. Confira se a conta é Premium e está liberada no painel.' : 'O Spotify não tocou (erro ' + r.status + ').');
    // Repete a música até a próxima carta; se isso falhar, ela só toca uma vez
    fetch('https://api.spotify.com/v1/me/player/repeat?state=track&device_id=' + aparelho, { method: 'PUT', headers: { Authorization: 'Bearer ' + await token() } }).catch(() => {});
  }
  return {
    iniciar, entrar, sair, tocar,
    // Chamado no toque em Ler carta: libera o som para a música começar sozinha depois do scan
    preparar() { if (clientId && sessao) { if (player) player.activateElement(); conectar().catch(() => {}); } },
    alternar: () => player.togglePlay(), parar: () => player && aparelho && player.pause().catch(() => {}),
    set aoMudar(f) { aoMudar = f; }, get disponivel() { return !!clientId; }, get logado() { return !!(clientId && sessao); }
  };
})();
