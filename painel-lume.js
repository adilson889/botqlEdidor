/* Painel "Inteligencia Lume" do editor.
   Escreve o ficheiro lume.config(.txt) do bot, que o Lume le quando abre o bot (?id=).
   Nao mexe no app.js: usa as funcoes do proprio editor (mostrarNovoFicheiro, abrirBot...). */
(function () {
  "use strict";
  var LS_FICH = "botql_editor_online_ficheiros", LS_ATUAL = "botql_editor_online_atual";
  var NOME = "lume.config";                      /* o editor acrescenta .txt */
  var CORES = ["#8B0000", "#C2410C", "#B45309", "#15803D", "#0E7490", "#1D4ED8", "#6D28D9", "#BE185D", "#1F2937"];
  var MAX_FRASES = 12;
  var E = null;                                   /* estado do painel */

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function norm(t) { return String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); }

  /* ---------- dados do editor ---------- */
  function ficheiros() {
    try { return JSON.parse(localStorage.getItem(LS_FICH) || "{}") || {}; } catch (e) { return {}; }
  }
  function pastaAtual() {
    var a = localStorage.getItem(LS_ATUAL) || "";
    return a.indexOf("/") > 0 ? a.split("/")[0] : "";
  }
  function pastas(f) {
    var o = {};
    Object.keys(f).forEach(function (k) { if (k.indexOf("/") > 0) o[k.split("/")[0]] = 1; });
    return Object.keys(o);
  }
  function caminhoConfig(p) { return p + "/" + NOME + ".txt"; }
  function lerConfig(f, p) {
    var c = { usar_lume: false, ordem: "bot-primeiro", fallback_se: [], cor: CORES[0] };
    var t = f[caminhoConfig(p)] || f[p + "/" + NOME];
    if (!t) return c;
    try {
      var j = JSON.parse(t);
      c.usar_lume = j.usar_lume === true;
      if (j.ordem === "lume-primeiro") c.ordem = j.ordem;
      if (Array.isArray(j.fallback_se)) c.fallback_se = j.fallback_se.map(String).filter(Boolean).slice(0, MAX_FRASES);
      if (typeof j.cor === "string" && /^#[0-9a-f]{6}$/i.test(j.cor)) c.cor = j.cor;
      if (j.negocio && typeof j.negocio === "object") c.negocio = j.negocio;
    } catch (e) {}
    return c;
  }
  /* frases que o proprio bot usa quando nao percebe (OTHERWISE { REPLY "..." }) */
  function sugestoes(f, p) {
    var r = [];
    Object.keys(f).forEach(function (k) {
      if (k.indexOf(p + "/") !== 0 || !/\.sql$/i.test(k)) return;
      var re = /OTHERWISE\s*\{[^}]*?REPLY\s*"([^"]{3,120})"/gi, m;
      while ((m = re.exec(f[k]))) if (r.indexOf(m[1]) < 0) r.push(m[1]);
    });
    return r.slice(0, 4);
  }

  /* ---------- interface ---------- */
  function resumo() {
    if (!E.usar) return "O Lume está desligado: só as regras do teu bot respondem. Perguntas sem regra ficam sem resposta.";
    if (E.ordem === "lume-primeiro") return "O Lume tenta primeiro. Se não souber, o teu bot responde com as regras dele.";
    return "O teu bot responde primeiro. Se não houver regra" +
      (E.frases.length ? " (ou se responder uma das frases abaixo)" : "") + ", o Lume tenta ajudar.";
  }
  function previa() {
    var h = '<div class="pl-m u">Qual é o preço?</div>' +
      '<div class="pl-m b"><em>O teu bot</em>Resposta escrita nas regras do teu bot.</div>' +
      '<div class="pl-m u">Quanto é 2 + 2?</div>';
    h += E.usar ? '<div class="pl-m b"><em>Lume</em>Li a conta: 2 + 2 = 4.</div>'
      : '<div class="pl-m vazio">Sem regra para esta pergunta, não há resposta.</div>';
    return h;
  }
  function desenhar() {
    var f = ficheiros(), ps = pastas(f), sug = sugestoes(f, E.pasta).filter(function (s) {
      return !E.frases.some(function (x) { return norm(x) === norm(s); });
    });
    var h = '<div class="pl" style="--pl-cor:' + esc(E.cor) + '">';
    if (ps.length > 1) {
      h += '<label class="pl-bot">Bot <select id="pl-pasta">' + ps.map(function (p) {
        return '<option' + (p === E.pasta ? " selected" : "") + ">" + esc(p) + "</option>";
      }).join("") + "</select></label>";
    } else h += '<div class="pl-bot">Bot <b>' + esc(E.pasta) + "</b></div>";
    h += '<div class="pl-abas" role="tablist">' + [["ia", "Inteligência"], ["neg", "Negócio"]].map(function (a) {
      return '<button type="button" role="tab" class="pl-aba" data-aba="' + a[0] + '" aria-selected="' + (E.aba === a[0]) + '">' + a[1] + "</button>";
    }).join("") + "</div>";
    if (E.aba === "neg") { h += desenharNeg() + '<p class="pl-nota" id="pl-nota">O Lume mostra isto na sidebar do bot. O catálogo vem do ficheiro catalogo.txt.</p></div>';
      $("folha-corpo").innerHTML = h; ligar(); ligarNeg(); return; }

    h += '<div class="pl-card"><div class="pl-hero"><div class="pl-hero-texto"><strong>Usar a inteligência do Lume</strong>' +
      "<span>Quando o teu bot não souber responder, o Lume ajuda com cálculos, conhecimento e mais.</span></div>" +
      '<button type="button" class="pl-sw" id="pl-usar" role="switch" aria-label="Usar a inteligência do Lume" aria-checked="' + E.usar + '"></button></div>' +
      '<span class="pl-estado' + (E.usar ? " on" : "") + '"><i></i>' + (E.usar ? "Lume ligado" : "Só as regras do bot") + "</span></div>";

    h += '<div class="pl-card' + (E.usar ? "" : " pl-off") + '"><div class="pl-ctrl">' +
      '<p class="pl-titulo">Quem responde primeiro</p><div class="pl-ops" role="radiogroup" aria-label="Quem responde primeiro">' +
      op("bot-primeiro", "O meu bot primeiro", "Recomendado. As tuas regras têm prioridade e o Lume só entra quando elas não chegam.") +
      op("lume-primeiro", "O Lume primeiro", "O Lume tenta antes. Se não souber, o teu bot responde.") + "</div></div></div>";

    h += '<div class="pl-card' + (E.usar ? "" : " pl-off") + '"><div class="pl-ctrl">' +
      '<p class="pl-titulo">Quando o bot diz que não sabe</p>' +
      '<p class="pl-ajuda">Se o teu bot responder uma destas frases, o Lume tenta responder no lugar dele. Sem frases, o Lume só entra quando o bot não responde nada.</p>' +
      '<div class="pl-add"><input id="pl-frase" maxlength="80" placeholder="Ex.: Não percebi" autocomplete="off">' +
      '<button type="button" id="pl-mais" disabled>Adicionar</button></div>' +
      '<div class="pl-chips">' + E.frases.map(function (s, i) {
        return '<span class="pl-chip"><span>' + esc(s) + '</span><button type="button" data-rm="' + i + '" aria-label="Remover ' + esc(s) + '">×</button></span>';
      }).join("") + "</div>";
    if (sug.length && E.frases.length < MAX_FRASES) {
      h += '<div class="pl-sugs"><small>Encontrei no teu bot:</small>' + sug.map(function (s) {
        return '<button type="button" class="pl-sug" data-sug="' + esc(s) + '">+ ' + esc(s) + "</button>";
      }).join("") + "</div>";
    }
    h += "</div></div>";

    h += '<div class="pl-card"><p class="pl-titulo">Cor do bot</p><div class="pl-cores" role="radiogroup" aria-label="Cor do bot">' +
      CORES.map(function (c) {
        return '<button type="button" class="pl-cor" role="radio" data-cor="' + c + '" style="background:' + c +
          '" aria-label="Cor ' + c + '" aria-checked="' + (E.cor.toLowerCase() === c.toLowerCase()) + '"></button>';
      }).join("") + '<label class="pl-cor-outra" title="Outra cor"><input type="color" id="pl-cor-livre" value="' + esc(E.cor) +
      '" aria-label="Escolher outra cor"></label></div></div>';

    h += '<div class="pl-card"><p class="pl-titulo">Pré-visualização</p><div class="pl-prev">' + previa() + "</div>" +
      '<p class="pl-resumo">' + resumo() + "</p></div>";
    h += '<p class="pl-nota" id="pl-nota">As alterações chegam aos teus clientes quando partilhares o bot de novo.</p></div>';
    $("folha-corpo").innerHTML = h;
    ligar();
  }
  function op(v, t, d) {
    return '<button type="button" class="pl-op" role="radio" data-ordem="' + v + '" aria-checked="' + (E.ordem === v) +
      '"><span class="pl-radio"></span><span><strong>' + t + "</strong><small>" + d + "</small></span></button>";
  }

  function ligar() {
    $("folha-corpo").querySelectorAll("[data-aba]").forEach(function (b) { b.onclick = function () { E.aba = b.getAttribute("data-aba"); desenhar(); }; });
    if (E.aba === "neg") return;
    var c = $("folha-corpo");
    $("pl-usar").onclick = function () { E.usar = !E.usar; desenhar(); };
    c.querySelectorAll("[data-ordem]").forEach(function (b) {
      b.onclick = function () { E.ordem = b.getAttribute("data-ordem"); desenhar(); };
    });
    c.querySelectorAll("[data-cor]").forEach(function (b) {
      b.onclick = function () { E.cor = b.getAttribute("data-cor"); desenhar(); };
    });
    var livre = $("pl-cor-livre");
    livre.oninput = function () { E.cor = livre.value; c.querySelector(".pl").style.setProperty("--pl-cor", E.cor); };
    livre.onchange = function () { desenhar(); };
    var inp = $("pl-frase"), mais = $("pl-mais");
    function adicionar(t) {
      t = String(t || "").trim();
      if (!t || E.frases.length >= MAX_FRASES) return;
      if (E.frases.some(function (x) { return norm(x) === norm(t); })) return;
      E.frases.push(t); desenhar();
      var n = $("pl-frase"); if (n) n.focus();
    }
    inp.oninput = function () { mais.disabled = !inp.value.trim(); };
    inp.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); adicionar(inp.value); } };
    mais.onclick = function () { adicionar(inp.value); };
    c.querySelectorAll("[data-rm]").forEach(function (b) {
      b.onclick = function () { E.frases.splice(+b.getAttribute("data-rm"), 1); desenhar(); };
    });
    c.querySelectorAll("[data-sug]").forEach(function (b) {
      b.onclick = function () { adicionar(b.getAttribute("data-sug")); };
    });
    var sel = $("pl-pasta");
    if (sel) sel.onchange = function () { carregarPasta(sel.value); desenhar(); };
  }

  function carregarPasta(p) {
    var f = ficheiros(), c = lerConfig(f, p);
    E = { pasta: p, usar: c.usar_lume, ordem: c.ordem, frases: c.fallback_se, cor: c.cor, aba: "ia", neg: negInicial(c.negocio) };
  }


  /* ---------- aba Negocio ---------- */
  var SECOES = [["promocao", "Promoção"], ["catalogo", "Catálogo"], ["pagamento", "Pagamento"], ["entrega", "Entrega e trocas"], ["sobre", "Sobre nós"], ["contacto", "Contacto"], ["confianca", "Confiança"]];
  var PAGAMENTOS = ["Multicaixa", "Unitel Money", "Transferência", "Dinheiro", "Cartão", "PayPay"];
  var REDES = ["Instagram", "Facebook", "TikTok", "Site"];
  var DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  var CAMPOS = [["nome", "Nome do negócio", 40], ["slogan", "Frase curta", 80], ["logo", "Link do logótipo (https)", 500],
    ["promocao", "Promoção da semana", 200], ["sobre", "Sobre nós", 600, 1], ["morada", "Morada", 160], ["horarioTexto", "Horário (texto)", 120],
    ["whatsapp", "WhatsApp (com indicativo)", 20], ["telefone", "Telefone para ligar", 20], ["entrega", "Entrega", 300, 1], ["trocas", "Trocas e devoluções", 300, 1], ["nif", "NIF", 30]];
  function negInicial(n) {
    n = n && typeof n === "object" ? n : {};
    var o = { pagamentos: Array.isArray(n.pagamentos) ? n.pagamentos.map(String) : [], ocultar: Array.isArray(n.ocultar) ? n.ocultar : [],
      redes: {}, abre: "", fecha: "", dias: [1, 2, 3, 4, 5, 6], catalogo: typeof n.catalogo === "string" ? n.catalogo : "" };
    CAMPOS.forEach(function (c) { o[c[0]] = typeof n[c[0]] === "string" ? n[c[0]] : ""; });
    (Array.isArray(n.redes) ? n.redes : []).forEach(function (r) { if (r && r.nome) o.redes[r.nome] = r.url || ""; });
    if (n.horario && typeof n.horario === "object") { o.abre = n.horario.abre || ""; o.fecha = n.horario.fecha || ""; if (Array.isArray(n.horario.dias)) o.dias = n.horario.dias; }
    return o;
  }
  function negLimpo() {
    var g = E.neg, o = {}, tem = false;
    CAMPOS.forEach(function (c) { var v = String(g[c[0]] || "").trim(); if (v) { o[c[0]] = v; tem = true; } });
    if (g.catalogo && g.catalogo.trim()) o.catalogo = g.catalogo.trim();
    if (/^\d{1,2}:\d{2}$/.test(g.abre) && /^\d{1,2}:\d{2}$/.test(g.fecha)) { o.horario = { abre: g.abre, fecha: g.fecha, dias: g.dias.slice().sort() }; tem = true; }
    if (g.pagamentos.length) { o.pagamentos = g.pagamentos; tem = true; }
    var rs = REDES.filter(function (n) { return /^https:\/\//i.test(g.redes[n] || ""); }).map(function (n) { return { nome: n, url: g.redes[n].trim() }; });
    if (rs.length) { o.redes = rs; tem = true; }
    if (g.ocultar.length) o.ocultar = g.ocultar;
    return tem ? o : null;
  }
  /* Pre-visualizacao da abertura: mesmo desenho do Lume (banner na cor do bot + atalhos). */
  function bannerNeg() {
    var g = E.neg, nome = (g.nome || "").trim() || E.pasta, ini = nome.charAt(0).toUpperCase();
    var h = '<div class="pl-ab"><div class="pl-ab-banner"><div class="pl-ab-cab"><div class="pl-ab-logo">' + esc(ini) + '</div><div><div class="pl-ab-t">' + esc(nome) + "</div>";
    if (g.slogan) h += '<div class="pl-ab-s">' + esc(g.slogan) + "</div>";
    if (/^\d{1,2}:\d{2}$/.test(g.abre) && /^\d{1,2}:\d{2}$/.test(g.fecha)) h += '<div class="pl-ab-e"><i></i>Aberto até às ' + esc(g.fecha) + "</div>";
    h += "</div></div>";
    if (g.promocao && g.ocultar.indexOf("promocao") < 0) h += '<div class="pl-ab-p"><small>Promoção</small>' + esc(g.promocao) + "</div>";
    h += '</div><div class="pl-ab-q">Como posso ajudar?</div><div class="pl-ab-at">';
    ["Promoções", "Horário", "Entrega", "Pagamento"].forEach(function (t) { h += "<span>" + t + "</span>"; });
    if (g.whatsapp) h += '<span class="pri">WhatsApp</span>';
    return h + "</div></div>";
  }
  function atualizarBanner() { var b = $("pl-ab-host"); if (b) b.innerHTML = bannerNeg(); }
  function desenharNeg() {
    var g = E.neg, h = '<div class="pl-card"><p class="pl-titulo">Pré-visualização da abertura</p><div id="pl-ab-host">' + bannerNeg() + "</div></div>";
    h += '<div class="pl-card"><p class="pl-titulo">O teu negócio</p><div class="pl-form">' + CAMPOS.slice(0, 7).map(campo).join("") + "</div></div>";
    h += '<div class="pl-card"><p class="pl-titulo">Horário</p><div class="pl-hr"><label>Abre<input type="time" data-neg-hr="abre" value="' + esc(g.abre) + '"></label>' +
      '<label>Fecha<input type="time" data-neg-hr="fecha" value="' + esc(g.fecha) + '"></label></div><div class="pl-chips">' +
      DIAS.map(function (d, i) { return '<button type="button" class="pl-sug' + (g.dias.indexOf(i) >= 0 ? " pl-sel" : "") + '" data-dia="' + i + '" aria-pressed="' + (g.dias.indexOf(i) >= 0) + '">' + d + "</button>"; }).join("") +
      '</div><p class="pl-ajuda">Com horário, o bot mostra “Aberto até às…” ou “Fechado agora”.</p></div>';
    h += '<div class="pl-card"><p class="pl-titulo">Contacto</p><div class="pl-form">' + CAMPOS.slice(7, 9).map(campo).join("") +
      REDES.map(function (n) { return '<label class="pl-campo">' + n + grupo("link", '<input data-neg-rede="' + n + '" maxlength="300" placeholder="https://" value="' + esc(g.redes[n] || "") + '">') + "</label>"; }).join("") + "</div></div>";
    h += '<div class="pl-card"><p class="pl-titulo">Pagamento</p><div class="pl-chips">' + PAGAMENTOS.map(function (p) {
      var on = g.pagamentos.indexOf(p) >= 0; return '<button type="button" class="pl-sug' + (on ? " pl-sel" : "") + '" data-pag="' + esc(p) + '" aria-pressed="' + on + '">' + esc(p) + "</button>"; }).join("") + "</div></div>";
    h += '<div class="pl-card"><p class="pl-titulo">Entrega, trocas e confiança</p><div class="pl-form">' + CAMPOS.slice(9).map(campo).join("") + "</div></div>";
    h += '<div class="pl-card"><p class="pl-titulo">Secções visíveis na sidebar</p>' + SECOES.map(function (x) {
      var on = g.ocultar.indexOf(x[0]) < 0;
      return '<div class="pl-linha"><span>' + x[1] + '</span><button type="button" class="pl-sw" data-sec="' + x[0] + '" role="switch" aria-label="' + x[1] + '" aria-checked="' + on + '"></button></div>'; }).join("") +
      '<label class="pl-campo">Ficheiro do catálogo' + grupo("catalogo", '<input data-neg="catalogo" maxlength="60" placeholder="catalogo.txt" value="' + esc(g.catalogo) + '">') + '</label></div>';
    return h;
  }
  /* icones dos campos (desenhos fixos; o texto do dono entra sempre escapado) */
  var IC = {
    nome: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8"/>',
    slogan: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.5A8 8 0 1 1 21 12z"/>',
    logo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8"/>',
    promocao: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    sobre: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    morada: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    horarioTexto: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    whatsapp: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.5A8 8 0 1 1 21 12z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
    telefone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    entrega: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    trocas: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    nif: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
    catalogo: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'
  };
  function grupo(chave, interior) {
    return IC[chave] ? '<div class="pl-grupo"><span class="pl-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC[chave] + "</svg></span>" + interior + "</div>" : interior;
  }
  function campo(c) {
    var v = esc(E.neg[c[0]] || "");
    return '<label class="pl-campo">' + c[1] + grupo(c[0], c[3] ? '<textarea rows="3" data-neg="' + c[0] + '" maxlength="' + c[2] + '">' + v + "</textarea>" :
      '<input data-neg="' + c[0] + '" maxlength="' + c[2] + '" value="' + v + '">') + "</label>";
  }
  function ligarNeg() {
    var c = $("folha-corpo"), g = E.neg;
    c.querySelectorAll("[data-neg]").forEach(function (i) { i.oninput = function () { g[i.getAttribute("data-neg")] = i.value; atualizarBanner(); }; });
    c.querySelectorAll("[data-neg-hr]").forEach(function (i) { i.oninput = function () { g[i.getAttribute("data-neg-hr")] = i.value; atualizarBanner(); }; });
    c.querySelectorAll("[data-neg-rede]").forEach(function (i) { i.oninput = function () { g.redes[i.getAttribute("data-neg-rede")] = i.value; }; });
    function alt(l, v) { var k = l.indexOf(v); if (k >= 0) l.splice(k, 1); else l.push(v); }
    c.querySelectorAll("[data-dia]").forEach(function (b) { b.onclick = function () { alt(g.dias, +b.getAttribute("data-dia")); desenhar(); }; });
    c.querySelectorAll("[data-pag]").forEach(function (b) { b.onclick = function () { alt(g.pagamentos, b.getAttribute("data-pag")); desenhar(); }; });
    c.querySelectorAll("[data-sec]").forEach(function (b) { b.onclick = function () { alt(g.ocultar, b.getAttribute("data-sec")); desenhar(); }; });
  }

  /* ---------- guardar ---------- */
  function conteudo() {
    var o = { usar_lume: E.usar, ordem: E.ordem };
    if (E.frases.length) o.fallback_se = E.frases;
    o.cor = E.cor;
    var ng = negLimpo(); if (ng) o.negocio = ng;
    return JSON.stringify(o, null, 2);
  }
  /* Escreve o ficheiro pelo proprio editor, para o estado dele e o armazenamento ficarem iguais. */
  async function gravar() {
    var cam = caminhoConfig(E.pasta), atual = localStorage.getItem(LS_ATUAL) || "";
    var existe = ficheiros()[cam] !== undefined, espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    if (!existe) {
      mostrarNovoFicheiro();
      $("novo-ficheiro-input").value = NOME;
      var sel = $("novo-ficheiro-pasta"); if (sel) sel.value = E.pasta;
      confirmarNovoFicheiro();
      await espera(250);
    } else { abrirBot(cam); await espera(120); }
    var area = $("editor-area");
    area.value = conteudo();
    area.dispatchEvent(new Event("input", { bubbles: true }));
    await espera(500);
    if (atual && atual !== cam) { abrirBot(atual); await espera(150); }
    return ficheiros()[cam] !== undefined;
  }

  function abrirFolhaLume() {
    var f = ficheiros(), p = pastaAtual() || pastas(f)[0] || "";
    carregarPasta(p || "MeuBot");
    $("folha-titulo").textContent = "Inteligência Lume";
    $("folha-rodape").innerHTML =
      '<button class="primario" id="pl-guardar"><span class="modal-icone"><svg viewBox="0 0 24 24" fill="none"><path d="M4 12l5 5L20 6" ' +
      'stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>Guardar</button>' +
      '<button id="pl-cancelar">Cancelar</button>';
    $("pl-cancelar").onclick = function () { fecharFolha(); };
    $("pl-guardar").onclick = async function () {
      var b = $("pl-guardar"); b.disabled = true;
      var ok = false;
      try { ok = await gravar(); } catch (e) { ok = false; }
      var folha = $("folha-overlay");
      if (!ok) { b.disabled = false; var n = $("pl-nota"); if (n) n.textContent = "Não foi possível guardar. Tenta outra vez."; return; }
      folha.classList.add("show", "folha-cheia");
      var n2 = $("pl-nota");
      if (n2) { n2.className = "pl-nota pl-ok"; n2.textContent = "Guardado"; }
      setTimeout(function () { fecharFolha(); }, 650);
    };
    desenhar();
    var ov = $("folha-overlay");
    ov.classList.add("folha-cheia");
    ov.classList.add("show");
  }
  window.abrirPainelLume = function () {
    if (typeof fecharMenu === "function") fecharMenu();
    abrirFolhaLume();
  };
})();
