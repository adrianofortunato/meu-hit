const $ = id => document.getElementById(id);
let baralhos = {}, atual = null, marcadas = new Set(), ocupado = false;
let endereco = '';                                                // onde o player está publicado
let impressoes = [], porId = new Map(), porChave = new Set();   // o que já saiu em PDF

async function api(acao, dados = {}) {
  let r;
  try {
    r = await fetch('api.php?acao=' + acao, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Meu-Hit': '1' }, body: JSON.stringify(dados) });
  } catch { throw new Error('O app parou de responder. Abra o iniciar.bat de novo.'); }
  let j; try { j = await r.json(); } catch { throw new Error('Abra pelo iniciar.bat, o PHP não respondeu direito.'); }
  if (!r.ok) throw new Error(j.erro);
  return j;
}
function avisar(msg) { $('aviso').textContent = msg || ''; $('aviso').hidden = !msg; }

// Grava os baralhos em fila, um pouco depois da última mudança
let relogio, fila = Promise.resolve(); const sujos = new Set();
function gravar(slug = atual) { sujos.add(slug); clearTimeout(relogio); relogio = setTimeout(descarregar, 400); }
function descarregar() {
  clearTimeout(relogio);
  const lote = [...sujos]; sujos.clear();
  for (const s of lote) fila = fila.then(async () => {
    if (!baralhos[s]) return;
    try { await api('salvar', { slug: s, baralho: baralhos[s] }); avisar(''); }
    catch (e) { sujos.add(s); avisar('Não salvou: ' + e.message); }
  });
  return fila;
}
addEventListener('beforeunload', e => { if (sujos.size || ocupado) e.preventDefault(); });

function indexar() {
  porId = new Map(); porChave = new Set();
  for (const i of impressoes) for (const c of i.cartas) { porId.set(c.id, { quando: i.quando, ano: c.ano }); porChave.add(Cartas.chave(c)); }
  $('hist').querySelector('summary').textContent = `Histórico de impressões (${impressoes.length})`;
  $('impressoes').replaceChildren(...[...impressoes].reverse().map(i => {
    const li = document.createElement('li'), s = document.createElement('span'), x = document.createElement('button');
    const nomes = [...new Set(i.cartas.map(c => c.baralho))].join(', ');
    s.textContent = `${dia(i.quando)}, ${i.quando.slice(11)}: ${i.cartas.length} ${i.cartas.length === 1 ? 'carta' : 'cartas'} (${nomes})`;
    x.className = 'txt'; x.textContent = 'Desfazer'; x.setAttribute('aria-label', 'Desfazer registro de ' + s.textContent);
    x.onclick = async () => {
      if (!confirm('Tirar este PDF do registro? As cartas dele voltam a contar como novas.')) return;
      try { await api('desfazer', { id: i.id }); impressoes = impressoes.filter(o => o !== i); indexar(); $('feito').textContent = ''; tabela(); }
      catch (e) { avisar('Não desfez: ' + e.message); }
    };
    li.append(s, x); return li;
  }));
}
const dia = q => q.slice(0, 10).split('-').reverse().join('/');
const jaSaiu = m => porId.has(m.id) || ($('unicas').checked && porChave.has(Cartas.chave(m)));

function menu() {
  $('lista').replaceChildren(...Object.entries(baralhos).map(([s, b]) => {
    const bt = document.createElement('button'), i = document.createElement('i'), n = document.createElement('span'), q = document.createElement('b');
    i.style.background = b.cor; n.textContent = b.nome; q.textContent = b.musicas.length;
    bt.append(i, n, q); bt.setAttribute('aria-current', s === atual); bt.onclick = () => abrir(s);
    return bt;
  }));
}
function abrir(s) {
  atual = s; marcadas.clear(); $('busca').value = ''; $('soconf').checked = false;
  $('tela').hidden = !s; menu();
  if (!s) return;
  $('nome').value = baralhos[s].nome; $('cor').value = baralhos[s].cor;
  tabela();
}
function visiveis() {
  const t = $('busca').value.trim().toLowerCase();
  return baralhos[atual].musicas.filter(m => (!$('soconf').checked || m.conferir || !Cartas.valida(m)) && (!t || (m.musica + ' ' + m.artista + ' ' + m.ano).toLowerCase().includes(t)));
}
function linha(m) {
  const tr = document.createElement('tr');
  const pintar = () => tr.className = !Cartas.valida(m) ? 'ruim' : m.conferir ? 'conf' : '';
  const ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = marcadas.has(m); ck.setAttribute('aria-label', 'Marcar ' + m.musica);
  ck.onchange = () => { ck.checked ? marcadas.add(m) : marcadas.delete(m); contar(); };
  tr.insertCell().append(ck);
  for (const c of ['ano', 'musica', 'artista']) {
    const td = tr.insertCell(), inp = document.createElement('input');
    td.className = c; inp.value = m[c]; inp.setAttribute('aria-label', c === 'musica' ? 'música' : c);
    inp.onchange = () => { m[c] = inp.value.trim(); if (c === 'ano') { m.conferir = ''; td.querySelector('small')?.remove(); } pintar(); contar(); gravar(); };
    td.append(inp);
    if (c === 'musica' && m.conferir) {
      const s = document.createElement('small'), ok = document.createElement('button');
      ok.textContent = 'Ano certo'; ok.onclick = () => { m.conferir = ''; s.remove(); pintar(); contar(); gravar(); };
      s.append(m.conferir + '. ', ok); td.append(s);
    }
  }
  if (porId.has(m.id)) {
    const p = porId.get(m.id), s = document.createElement('small');
    s.textContent = 'Impressa em ' + dia(p.quando) + (p.ano !== m.ano ? `, com o ano ${p.ano}` : ''); tr.cells[2].append(s);
  }
  const fim = tr.insertCell(), a = document.createElement('a'), x = document.createElement('button'); fim.className = 'fim';
  a.href = 'https://open.spotify.com/track/' + m.id; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Ouvir';
  x.className = 'txt'; x.textContent = 'Tirar'; x.setAttribute('aria-label', 'Tirar ' + m.musica);
  x.onclick = () => { const l = baralhos[atual].musicas; l.splice(l.indexOf(m), 1); marcadas.delete(m); tr.remove(); contar(); menu(); gravar(); };
  fim.append(a, x); pintar();
  return tr;
}
function tabela() { $('tb').replaceChildren(...visiveis().map(linha)); $('todas').checked = false; contar(); }

function escolhidas() {
  const o = $('oque').value;
  const pegar = b => b.musicas.map(m => ({ ...m, nome: b.nome, cor: b.cor, original: m }));
  let l = o === 'tudo' || o === 'novas' ? Object.values(baralhos).flatMap(pegar) : pegar(baralhos[atual]);
  if (o === 'novas') l = l.filter(m => !jaSaiu(m));
  if (o === 'marcadas') l = l.filter(m => marcadas.has(m.original));
  return $('unicas').checked ? Cartas.semRepetidas(l) : l;
}
function contar() {
  if (!atual) return;
  const conf = baralhos[atual].musicas.filter(m => m.conferir || !Cartas.valida(m)).length;
  $('nconf').textContent = `Só anos a conferir (${conf})`;
  const l = escolhidas(), ruins = l.filter(m => !Cartas.valida(m)).length, f = Math.ceil(l.length / Cartas.grade(+$('tam').value).porFolha);
  $('conta').textContent = l.length ? `${l.length} ${l.length === 1 ? 'carta' : 'cartas'} em ${f} ${f === 1 ? 'folha' : 'folhas'} A4, frente e verso.` + (ruins ? ` Falta completar ${ruins}, em vermelho na tabela do baralho.` : '')
    : $('oque').value === 'novas' ? 'Nenhuma música nova: tudo já foi impresso.' : $('oque').value === 'marcadas' ? 'Marque na tabela as músicas que quer imprimir.' : 'Este baralho está vazio.';
  $('pdf').disabled = $('teste').disabled = !l.length || ruins > 0;
}
function imprimir(teste) {
  if (!teste && !endereco && !confirm('O endereço do app no celular está vazio. Se alguém ler essas cartas com a câmera comum, o Spotify abre e mostra o nome da música. Gerar mesmo assim?')) return;
  let l = escolhidas(); const b = baralhos[atual], tam = +$('tam').value;
  if (teste) l = l.slice(0, Cartas.grade(tam).porFolha);
  $('conta').textContent = 'Gerando o PDF…'; $('pdf').disabled = $('teste').disabled = true;
  $('feito').textContent = '';
  setTimeout(async () => {
    let erro = '', d = new Date(); const z = n => String(n).padStart(2, '0');
    const quando = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
    const o = $('oque').value, arquivo = teste ? 'folha-de-teste.pdf' : `cartas-${o === 'novas' ? 'novas' : o === 'tudo' ? 'todos' : atual}-${quando.replace(' ', '-').replace(':', 'h')}.pdf`;
    try {
      Cartas.pdf(l, { nome: b.nome, cor: b.cor, tam, endereco, virar: $('virar').value, dx: +$('dx').value || 0, dy: +$('dy').value || 0 })
        .save(arquivo);
    } catch (e) { erro = 'Não gerou o PDF: ' + e.message; }
    if (!erro && !teste) try {
      impressoes.push(await api('registrar', { quando, arquivo, cartas: l.map(m => ({ id: m.id, ano: m.ano, musica: m.musica, artista: m.artista, baralho: m.nome })) }));
      indexar(); $('feito').textContent = `PDF gerado e ${l.length} ${l.length === 1 ? 'carta registrada' : 'cartas registradas'}. Se não for imprimir, desfaça no histórico.`; $('hist').open = true;
    } catch (e) { erro = 'O PDF saiu, mas não ficou registrado: ' + e.message; }
    tabela(); avisar(erro);
  }, 30);
}

async function adicionar(e) {
  e.preventDefault(); if (ocupado) return;
  const linhas = $('links').value.split(/\s+/).filter(Boolean); if (!linhas.length) return;
  const slug = atual, b = baralhos[slug], falhas = [], sobra = []; let novas = 0, repetidas = 0;
  ocupado = true; $('add').disabled = true; $('falhas').replaceChildren(); $('andamento').textContent = 'Lendo os links…';
  const ids = [];
  for (const l of linhas) {
    try {
      const r = await api('link', { link: l });
      if (r.tipo === 'track') ids.push([r.id, l]);
      else {
        const p = await api('playlist', { id: r.id }); p.ids.forEach(i => ids.push([i, null]));
        if (p.cortada) falhas.push(`"${p.nome}": o Spotify só entrega as 100 primeiras músicas de cada playlist. Para o resto, selecione as músicas no Spotify do computador, copie com Ctrl+C e cole aqui.`);
      }
    } catch (err) { falhas.push(l + ': ' + err.message); sobra.push(l); }
  }
  for (let k = 0; k < ids.length; k++) {
    const [id, l] = ids[k];
    if (b.musicas.some(m => m.id === id)) { repetidas++; continue; }
    $('andamento').textContent = `Buscando ${k + 1} de ${ids.length}…`;
    try {
      const m = await api('musica', { id }); b.musicas.unshift(m); novas++; gravar(slug);
      if (slug === atual) { marcadas.add(m); $('tb').prepend(linha(m)); contar(); } menu();
      if (k < ids.length - 1) await new Promise(r => setTimeout(r, 700));
    } catch (err) { const u = l || 'https://open.spotify.com/track/' + id; falhas.push(u + ': ' + err.message); sobra.push(u); }
  }
  $('andamento').textContent = `${novas} ${novas === 1 ? 'música adicionada' : 'músicas adicionadas'}.` + (repetidas ? ` ${repetidas} já ${repetidas === 1 ? 'estava' : 'estavam'} no baralho.` : '') + (novas ? ' Para imprimir, escolha "Só as novas".' : '');
  $('falhas').replaceChildren(...falhas.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('links').value = sobra.join('\n'); ocupado = false; $('add').disabled = false;
}

function mostrarEndereco() {
  $('endereco').value = endereco;
  $('dicaend').textContent = endereco ? 'O QR das cartas abre o app direto, sem mostrar o nome da música. Se mudar esse endereço depois, as cartas já impressas só funcionam pelo botão Ler carta.'
    : 'Publique a pasta player e cole o endereço dela aqui antes de imprimir. Sem ele, o QR abre o Spotify e entrega o nome da música.';
}
$('endereco').onchange = async () => {
  try { endereco = (await api('config', { endereco: $('endereco').value })).endereco; avisar(''); mostrarEndereco(); }
  catch (e) { avisar(e.message); $('endereco').value = endereco; }
};
$('fadd').onsubmit = adicionar;
$('nome').onchange = () => { baralhos[atual].nome = $('nome').value.trim() || 'Sem nome'; menu(); gravar(); };
$('cor').onchange = () => { baralhos[atual].cor = $('cor').value; menu(); gravar(); };
$('busca').oninput = $('soconf').onchange = tabela;
$('oque').onchange = $('tam').onchange = $('unicas').onchange = contar;
$('todas').onchange = e => { visiveis().forEach(m => e.target.checked ? marcadas.add(m) : marcadas.delete(m)); const v = e.target.checked; tabela(); $('todas').checked = v; };
$('pdf').onclick = () => imprimir(false);
$('teste').onclick = () => imprimir(true);
$('novo').onclick = () => {
  const nome = prompt('Nome do novo baralho:')?.trim().slice(0, 24); if (!nome) return;
  const base = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'baralho';
  let s = base; for (let i = 2; baralhos[s]; i++) s = base + '-' + i;
  baralhos[s] = { nome, cor: '#c8431c', musicas: [] }; abrir(s); gravar(); $('links').focus();
};
$('excluir').onclick = async () => {
  if (ocupado) return avisar('Espere terminar de adicionar as músicas.');
  const s = atual; if (!confirm(`Excluir o baralho "${baralhos[s].nome}" com ${baralhos[s].musicas.length} músicas?`)) return;
  try { await descarregar(); await api('excluir', { slug: s }); delete baralhos[s]; abrir(Object.keys(baralhos)[0] || null); }
  catch (e) { avisar('Não excluiu: ' + e.message); }
};
(async () => {
  try {
    impressoes = await api('impressoes'); indexar();
    endereco = (await api('config')).endereco; mostrarEndereco();
    const r = await api('listar'), ordem = ['original', 'rock', 'summer', 'ladob'];
    const pos = s => (ordem.indexOf(s) + 1) || 99;
    baralhos = Object.fromEntries(Object.entries(r).sort(([a], [b]) => pos(a) - pos(b) || a.localeCompare(b)));
    abrir(Object.keys(baralhos)[0] || null);
  } catch (e) { avisar(location.protocol === 'file:' ? 'Abra pelo iniciar.bat, não direto pelo arquivo.' : e.message); }
})();
