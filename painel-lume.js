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
    E = { pasta: p, usar: c.usar_lume, ordem: c.ordem, frases: c.fallback_se, cor: c.cor };
  }

  /* ---------- guardar ---------- */
  function conteudo() {
    var o = { usar_lume: E.usar, ordem: E.ordem };
    if (E.frases.length) o.fallback_se = E.frases;
    o.cor = E.cor;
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
      if (n2) { n2.className = "pl-nota pl-ok"; n2.textContent = "Guardado ✓"; }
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
