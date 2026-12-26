/* Desenho das cartas no PDF. Medidas em milímetros. */
const Cartas = (() => {
  const A4 = { l: 210, a: 297 };
  // Cor do verso por década
  const DECADAS = { 1950: '#f2b8a0', 1960: '#f6c667', 1970: '#e8a04c', 1980: '#f29bb5', 1990: '#8fc9b9', 2000: '#93b7e3', 2010: '#b9a5e2', 2020: '#c5d86d' };

  const valida = m => /^(19|20)\d\d$/.test(m.ano) && m.musica && m.artista && m.id.length === 22;

  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)| - .*$/g, '').replace(/[^\p{L}\p{N}]/gu, '');
  // Mesma música em outra versão ou outro baralho dá a mesma chave
  const chave = m => { const t = norm(m.musica); return t ? t + '|' + norm(m.artista.split(',')[0]) : m.id; };
  function semRepetidas(l) {
    const vistas = new Set();
    return l.filter(m => { const k = chave(m); if (vistas.has(k)) return false; vistas.add(k); return true; });
  }

  function grade(t) {
    const cols = Math.floor((A4.l - 10) / t), lins = Math.floor((A4.a - 10) / t);
    return { cols, lins, porFolha: cols * lins, mx: (A4.l - cols * t) / 2, my: (A4.a - lins * t) / 2 };
  }

  // Quebra o texto e reduz a fonte até caber
  function texto(doc, s, x, y, larg, maxLinhas, corpo, minimo, ancora) {
    let ls;
    for (; ; corpo -= 0.5) {
      doc.setFontSize(corpo); ls = doc.splitTextToSize(s, larg);
      if ((ls.length <= maxLinhas && ls.every(l => doc.getTextWidth(l) <= larg)) || corpo <= minimo) break;
    }
    const alt = corpo * 0.3528 * 1.18;
    const y0 = ancora === 'base' ? y - (ls.length - 1) * alt : y + corpo * 0.3528 * 0.75;
    ls.forEach((l, i) => doc.text(l, x, y0 + i * alt, { align: 'center' }));
  }

  function guias(doc, g, t) {
    doc.setDrawColor(150); doc.setLineWidth(0.1);
    const x2 = g.mx + g.cols * t, y2 = g.my + g.lins * t;
    for (let c = 0; c <= g.cols; c++) { const x = g.mx + c * t; doc.line(x, Math.max(0, g.my - 6), x, g.my - 1); doc.line(x, y2 + 1, x, Math.min(A4.a, y2 + 6)); }
    for (let r = 0; r <= g.lins; r++) { const y = g.my + r * t; doc.line(Math.max(0, g.mx - 6), y, g.mx - 1, y); doc.line(x2 + 1, y, Math.min(A4.l, x2 + 6), y); }
    doc.setDrawColor(225);
    for (let c = 0; c <= g.cols; c++) doc.line(g.mx + c * t, g.my, g.mx + c * t, y2);
    for (let r = 0; r <= g.lins; r++) doc.line(g.mx, g.my + r * t, x2, g.my + r * t);
  }

  // Com o endereço do app, o QR abre o app; sem ele, abre o Spotify
  const link = (id, endereco) => endereco ? endereco + '#' + id : 'https://open.spotify.com/track/' + id;

  function frente(doc, m, x, y, t, o) {
    const qr = qrcode(0, 'M'); qr.addData(link(m.id, o.endereco)); qr.make();
    const n = qr.getModuleCount(), lado = t * 0.7, px = lado / n, qx = x + (t - lado) / 2, qy = y + (t - lado) / 2;
    doc.setFillColor('#000000');
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      let k = c; while (k + 1 < n && qr.isDark(r, k + 1)) k++;     // junta módulos vizinhos
      doc.rect(qx + c * px, qy + r * px, (k - c + 1) * px + 0.02, px + 0.02, 'F'); c = k;
    }
  }

  function verso(doc, m, x, y, t, o) {
    const e = t / 65, meio = x + t / 2;
    doc.setFillColor(DECADAS[Math.floor(m.ano / 10) * 10] || '#d8d4c8');
    doc.roundedRect(x + 3, y + 3, t - 6, t - 6, 4 * e, 4 * e, 'F');
    doc.setTextColor('#1d1a2b');
    doc.setFont('bold'); texto(doc, m.artista, meio, y + 7 * e, t - 12, 2, 12 * e, 6.5 * e);
    doc.setFont('black'); doc.setFontSize(42 * e); doc.text(m.ano, meio, y + 32 * e, { align: 'center' });
    doc.setFont('medium'); texto(doc, m.musica, meio, y + 49.5 * e, t - 12, 3, 12 * e, 6.5 * e, 'base');
    // etiqueta com o nome do baralho
    doc.setFont('bold'); doc.setFontSize(8 * e);
    const larg = doc.getTextWidth(o.nome) + 6 * e, [R, G, B] = [1, 3, 5].map(i => parseInt(o.cor.substr(i, 2), 16));
    doc.setFillColor(o.cor); doc.roundedRect(meio - larg / 2, y + 53.8 * e, larg, 5 * e, 2.5 * e, 2.5 * e, 'F');
    doc.setTextColor(R * .299 + G * .587 + B * .114 > 160 ? '#1d1a2b' : '#ffffff');
    doc.text(o.nome, meio, y + 57.3 * e, { align: 'center' });
  }

  function pdf(lista, o) {
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (const f of ['black', 'medium', 'bold']) { doc.addFileToVFS(f + '.ttf', FONTES[f]); doc.addFont(f + '.ttf', f, 'normal'); }
    const t = o.tam, g = grade(t);
    for (let p = 0; p < lista.length; p += g.porFolha) {
      const folha = lista.slice(p, p + g.porFolha);
      if (p) doc.addPage();
      guias(doc, g, t);
      folha.forEach((m, i) => frente(doc, m, g.mx + (i % g.cols) * t, g.my + Math.floor(i / g.cols) * t, t, o));
      doc.addPage();                                               // verso espelhado
      folha.forEach((m, i) => {
        let c = i % g.cols, r = Math.floor(i / g.cols);
        if (o.virar === 'curta') r = g.lins - 1 - r; else c = g.cols - 1 - c;
        verso(doc, m, g.mx + c * t + o.dx, g.my + r * t + o.dy, t, { nome: m.nome || o.nome, cor: m.cor || o.cor });
      });
    }
    return doc;
  }
  return { valida, chave, semRepetidas, grade, pdf };
})();
