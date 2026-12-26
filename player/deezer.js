// Modo 30 segundos: acha a música no Deezer pelo nome e artista e toca a prévia num player próprio.
const Trecho = (() => {
  const norm = s => s.toLowerCase().replace(/я/g, 'r').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '');
  const base = s => s.replace(/\s*\(.*?\)|\s*\[.*?\]/g, '').replace(/\s+-\s.*$/, '').trim() || s;
  const OUTRA = /\b(live|ao vivo|acoustic|remix|mix|re-?record(ed|ing)?|karaoke|cover|tribute|instrumental|sped|slowed|demo|version|edit|orchestral|session)\b/i;
  let n = 0;

  // A busca do Deezer não aceita fetch de outro site; o jeito oficial é JSONP
  const pedir = q => new Promise((ok, erro) => {
    const nome = 'deezer' + ++n, s = document.createElement('script');
    const fim = () => { clearTimeout(t); s.remove(); window[nome] = () => {}; };
    const t = setTimeout(() => { fim(); erro(new Error('O Deezer demorou demais.')); }, 9000);
    window[nome] = d => { fim(); d.error ? erro(new Error('O Deezer não respondeu.')) : ok(d.data || []); };
    s.onerror = () => { fim(); erro(new Error('Sem conexão com o Deezer.')); };
    s.src = 'https://api.deezer.com/search?limit=50&output=jsonp&callback=' + nome + '&q=' + encodeURIComponent(q);
    document.head.append(s);
  });

  function nota(x, musica, artista) {
    const t = norm(base(x.title)), alvo = norm(base(musica)), a = norm(x.artist.name), b = norm(artista);
    if (!x.preview || !(t === alvo || (alvo.length > 4 && t.startsWith(alvo)) || (t.length > 4 && alvo.startsWith(t)))) return -1;
    if (!(a === b || (b.length > 2 && a.includes(b)) || (a.length > 2 && b.includes(a)))) return -1;
    if (/tribute|karaoke|cover|made famous/i.test(x.artist.name) && a !== b) return -1;      // banda cover não vale
    const extra = x.title + ' ' + (x.title_version || '');
    return (t === alvo ? 20 : 5) + (a === b ? 10 : 0) - (OUTRA.test(extra) && !OUTRA.test(musica) ? 15 : 0) - (/\blive\b|ao vivo|karaoke|tribute/i.test(x.album?.title || '') ? 8 : 0);
  }
  async function achar(musica, artistas) {
    const artista = artistas.split(',')[0], t = base(musica); let melhor = null, pontos = -1, falha;
    for (const q of [`artist:"${artista}" track:"${t}"`, artista + ' ' + t, t]) {
      let l; try { l = await pedir(q); } catch (e) { falha = e; continue; }
      for (const x of l) { const p = nota(x, musica, artista); if (p > pontos) { pontos = p; melhor = x; } }
      if (pontos >= 30) break;                                 // título e artista exatos, versão original
    }
    if (!melhor && falha) throw falha;
    return melhor;
  }

  // Dois tocadores: um sai enquanto o outro entra
  const MUDO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  const sons = [new Audio(), new Audio()]; let ativo = 0, aoMudar = () => {}, liberado = false;
  sons.forEach((s, i) => { s.loop = true; s.preload = 'auto'; for (const e of ['playing', 'pause']) s.addEventListener(e, () => { if (i === ativo) aoMudar(!s.paused); }); });
  function rampa(s, de, ate, ms) {
    const minha = s.rampa = (s.rampa || 0) + 1, t0 = performance.now();
    return new Promise(ok => { const p = () => {
      if (minha !== s.rampa) return ok(false);
      const k = Math.min(1, (performance.now() - t0) / ms); s.volume = de + (ate - de) * k;
      k < 1 ? setTimeout(p, 30) : ok(true);
    }; p(); });
  }
  return {
    achar,
    /** No toque em Ler carta: libera o som, para a música começar sozinha depois do scan. */
    liberar() {
      if (liberado) return; liberado = true;
      for (const s of sons) if (!s.src) { s.src = MUDO; s.play().catch(() => { liberado = false; }); }
    },
    async tocar(url) {
      const sai = sons[ativo], entra = sons[ativo = 1 - ativo], tinha = !sai.paused && sai.src !== MUDO;
      entra.src = url; entra.volume = tinha ? 0 : 1; entra.rampa = (entra.rampa || 0) + 1;
      try { await entra.play(); } finally { rampa(sai, sai.volume, 0, 500).then(f => { if (f) sai.pause(); }); }
      if (tinha) rampa(entra, 0, 1, 500);
    },
    alternar() { const s = sons[ativo]; if (s.paused) { s.volume = 1; return s.play(); } s.pause(); },
    parar() { sons.forEach(s => { s.rampa = (s.rampa || 0) + 1; s.pause(); }); },
    get tocando() { return !sons[ativo].paused && sons[ativo].src !== MUDO; },
    set aoMudar(f) { aoMudar = f; }
  };
})();
