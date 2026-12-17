/* Painel "Os meus produtos" do editor.
   O dono nao escreve codigo: preenche nome, preco, categoria e escolhe a foto da galeria.
   Gera o catalogo.txt do bot e guarda cada foto (comprimida no telemovel) como ficheiro de texto
   "foto-xxxxx.txt" com a imagem em data URI. O Lume le isso no modo bot (IMAGE "foto-xxxxx.txt").
   Nao mexe no app.js: usa as variaveis e funcoes do proprio editor (ficheiros, salvarFicheirosNoDisco...). */
(function () {
  "use strict";
  var CONFIG = "lume.config";
  var CAT_PADRAO = "catalogo.txt";
  var MAX_FOTOS = 20, MAX_PRODUTOS = 60;
  var ALVO_CHARS = 24000, LIMITE_CHARS = 40000;   /* data URI: ~18 KB alvo, ~30 KB maximo */
  var E = null;                                    /* estado: { pasta, itens[], edit } */

  function $(id) { return document.getElementById(id); }
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function limpo(t, max) { return String(t || "").replace(/[{}"\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 60); }
  function toast(m) { try { if (typeof mostrarToast === "function") mostrarToast(m); else alert(m); } catch (e) { alert(m); } }

  /* ---------- dados do editor ---------- */
  function F() { return typeof ficheiros !== "undefined" ? ficheiros : {}; }
  function pastas() {
    var o = {};
    Object.keys(F()).forEach(function (k) { if (k.indexOf("/") > 0) o[k.split("/")[0]] = 1; });
    return Object.keys(o);
  }
  function pastaAtual() {
    var a = typeof ficheiroAtual !== "undefined" ? ficheiroAtual || "" : "";
    return a.indexOf("/") > 0 ? a.split("/")[0] : "";
  }
  function caminhoConfig(p) {
    var f = F();
    return f[p + "/" + CONFIG + ".txt"] !== undefined ? p + "/" + CONFIG + ".txt" : f[p + "/" + CONFIG] !== undefined ? p + "/" + CONFIG : p + "/" + CONFIG + ".txt";
  }
  function nomeCatalogo(p) {
    try {
      var j = JSON.parse(F()[caminhoConfig(p)] || "{}");
      var n = j && j.negocio && typeof j.negocio.catalogo === "string" ? j.negocio.catalogo.trim() : "";
      if (/^[\w.\-]{1,60}$/.test(n)) return n;
    } catch (e) {}
    return CAT_PADRAO;
  }
  function escrever(cam, texto) {
    F()[cam] = texto;
    try {
      if (typeof ficheiroAtual !== "undefined" && ficheiroAtual === cam) {
        var a = $("editor-area"); if (a) { a.value = texto; if (typeof atualizarHighlight === "function") atualizarHighlight(); }
      }
    } catch (e) {}
  }
  function guardarTudo() {
    try { if (typeof salvarFicheirosNoDisco === "function") salvarFicheirosNoDisco(); } catch (e) {}
    try { if (typeof renderizarListaBots === "function") renderizarListaBots(); } catch (e) {}
  }

  /* ---------- catalogo.txt <-> lista de produtos ---------- */
  function lerCatalogo(txt) {
    var itens = [], re = /([^{}]+?)\{([^}]*)\}/g, m;
    while ((m = re.exec(txt || ""))) {
      var cat = limpo(m[1], 40), ri = /ITEM\s+"([^"]*)"((?:\s+(?:PRICE|COLOR|IMAGE|DESC)\s+"[^"]*")*)/g, x;
      while ((x = ri.exec(m[2]))) {
        var it = { cat: cat, nome: limpo(x[1], 60), preco: "", cor: "", img: "", desc: "" }, rm = /(PRICE|COLOR|IMAGE|DESC)\s+"([^"]*)"/g, y;
        while ((y = rm.exec(x[2]))) {
          if (y[1] === "PRICE") it.preco = limpo(y[2], 30);
          if (y[1] === "COLOR") it.cor = limpo(y[2], 9);
          if (y[1] === "IMAGE") it.img = limpo(y[2], 500);
          if (y[1] === "DESC") it.desc = limpo(y[2], 300);
        }
        if (it.nome) itens.push(it);
      }
    }
    return itens;
  }
  function escreverCatalogo(itens) {
    var ordem = [], por = {};
    itens.forEach(function (it) {
      var c = it.cat || "Produtos";
      if (!por[c]) { por[c] = []; ordem.push(c); }
      por[c].push(it);
    });
    return ordem.map(function (c) {
      return limpo(c, 40) + " {\n" + por[c].map(function (it) {
        return '  ITEM "' + limpo(it.nome, 60) + '"' + (it.preco ? ' PRICE "' + limpo(it.preco, 30) + '"' : "") +
          (it.cor ? ' COLOR "' + limpo(it.cor, 9) + '"' : "") + (it.img ? ' IMAGE "' + limpo(it.img, 500) + '"' : "") + (it.desc ? ' DESC "' + limpo(it.desc, 300) + '"' : "");
      }).join("\n") + "\n}";
    }).join("\n\n") + "\n";
  }

  /* ---------- fotos ---------- */
  function ehFoto(nome) { return /^foto-[a-z0-9]{4,12}\.txt$/.test(nome || ""); }
  function dadosFoto(p, nome) {
    var v = F()[p + "/" + nome];
    return typeof v === "string" && /^data:image\//.test(v.trim()) ? v.trim() : "";
  }
  function nFotos(p) { return Object.keys(F()).filter(function (k) { return k.indexOf(p + "/foto-") === 0; }).length; }
  function novoNomeFoto(p) {
    var n; do { n = "foto-" + Math.random().toString(36).slice(2, 8) + ".txt"; } while (F()[p + "/" + n] !== undefined);
    return n;
  }
  function comprimir(file) {
    return new Promise(function (ok, falha) {
      var r = new FileReader();
      r.onerror = function () { falha(new Error("Não foi possível ler a foto.")); };
      r.onload = function () {
        var im = new Image();
        im.onerror = function () { falha(new Error("Esta imagem não pode ser usada. Tenta outra foto.")); };
        im.onload = function () {
          var passos = [[560, 0.72], [480, 0.62], [400, 0.52], [320, 0.45]], melhor = "";
          for (var i = 0; i < passos.length; i++) {
            var m = passos[i][0], e = Math.min(1, m / Math.max(im.width, im.height));
            var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.width * e)); c.height = Math.max(1, Math.round(im.height * e));
            var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
            var d = c.toDataURL("image/webp", passos[i][1]);
            if (d.indexOf("data:image/webp") !== 0) d = c.toDataURL("image/jpeg", passos[i][1]);
            if (!melhor || d.length < melhor.length) melhor = d;
            if (d.length <= ALVO_CHARS) break;
          }
          if (melhor.length > LIMITE_CHARS) falha(new Error("Esta foto é muito pesada. Escolhe outra mais simples."));
          else ok(melhor);
        };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* ---------- ligar o catalogo ao Lume (lume.config) ---------- */
  function ligarCatalogo(p, nome) {
    var cam = caminhoConfig(p), j = {};
    try { j = JSON.parse(F()[cam] || "{}") || {}; } catch (e) { j = {}; }
    if (F()[cam] === undefined) { j.usar_lume = false; j.ordem = "bot-primeiro"; }
    j.negocio = j.negocio && typeof j.negocio === "object" ? j.negocio : {};
    var mudou = false;
    if (!j.negocio.catalogo) { j.negocio.catalogo = nome; mudou = true; }
    if (!j.negocio.nome) { j.negocio.nome = p; mudou = true; }
    if (mudou || F()[cam] === undefined) escrever(cam, JSON.stringify(j, null, 2));
  }

  /* ---------- guardar ---------- */
  function gravar() {
    var nome = nomeCatalogo(E.pasta), cam = E.pasta + "/" + nome;
    escrever(cam, escreverCatalogo(E.itens));
    ligarCatalogo(E.pasta, nome);
    guardarTudo();
  }

  /* ---------- interface ---------- */
  function css() {
    if ($("pp-css")) return;
    var s = document.createElement("style"); s.id = "pp-css";
    s.textContent =
      ".pp{display:flex;flex-direction:column;gap:12px;font-weight:normal}.pp *{box-sizing:border-box}" +
      ".pp-bot{font-size:14px;color:var(--muted);display:flex;gap:10px;align-items:center}.pp-bot b{color:var(--text);font-size:16px}" +
      ".pp-bot select{flex:1;min-width:0;padding:8px 10px;font:inherit;font-weight:bold;color:var(--text);background:var(--bg2);border:1px solid var(--border);border-radius:8px}" +
      ".pp-item{display:flex;gap:12px;align-items:center;background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:10px}" +
      ".pp-img{width:56px;height:56px;border-radius:10px;background:var(--bg3);overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;font-weight:bold;color:var(--muted);font-size:22px}" +
      ".pp-img img{width:100%;height:100%;object-fit:cover}" +
      ".pp-info{flex:1;min-width:0}.pp-info b{display:block;font-size:15px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pp-info small{color:var(--muted)}" +
      ".pp-acoes{display:flex;flex-direction:column;gap:6px}.pp-acoes button{padding:6px 12px;border:1px solid var(--border);border-radius:999px;background:none;color:var(--text);font:inherit;font-size:13px;cursor:pointer}" +
      ".pp-vazio{text-align:center;color:var(--muted);padding:26px 10px;line-height:1.5}" +
      ".pp label{display:block;font-size:13px;color:var(--muted);margin:2px 0 4px}" +
      ".pp input[type=text]{width:100%;padding:11px 12px;font:inherit;font-size:16px;color:var(--text);background:var(--bg2);border:1px solid var(--border);border-radius:10px}" +
      ".pp-foto{display:flex;gap:12px;align-items:center}.pp-foto .pp-img{width:84px;height:84px}" +
      ".pp-foto .pp-bts{display:flex;flex-direction:column;gap:6px}.pp-foto button{padding:8px 14px;border:1px solid var(--border);border-radius:999px;background:var(--bg2);color:var(--text);font:inherit;font-size:14px;cursor:pointer}" +
      ".pp-nota{font-size:13px;color:var(--muted);line-height:1.45}.pp-err{color:#c0392b}";
    document.head.appendChild(s);
  }
  function abrirTela(titulo, corpo, rodape) {
    $("folha-titulo").textContent = titulo;
    $("folha-corpo").innerHTML = corpo;
    $("folha-rodape").innerHTML = rodape || "";
    var ov = $("folha-overlay"); ov.classList.add("folha-cheia"); ov.classList.add("show");
  }
  function miniatura(it) {
    if (/^https:\/\//i.test(it.img)) return '<img alt="" referrerpolicy="no-referrer" src="' + esc(it.img) + '">';
    var d = dadosFoto(E.pasta, it.img);
    return d ? '<img alt="" src="' + esc(d) + '">' : esc((it.nome || "?").charAt(0).toUpperCase());
  }
  function seletorBot() {
    var ps = pastas();
    if (ps.length > 1) {
      return '<label class="pp-bot">Bot <select id="pp-pasta">' + ps.map(function (p) {
        return "<option" + (p === E.pasta ? " selected" : "") + ">" + esc(p) + "</option>";
      }).join("") + "</select></label>";
    }
    return '<div class="pp-bot">Bot <b>' + esc(E.pasta) + "</b></div>";
  }

  function carregar(p) {
    var nome = nomeCatalogo(p);
    E = { pasta: p, itens: lerCatalogo(F()[p + "/" + nome] || ""), edit: -1, foto: null, removerFoto: false };
  }

  function lista() {
    var h = '<div class="pp">' + seletorBot();
    if (!E.itens.length) {
      h += '<div class="pp-vazio">Ainda não tens produtos.<br>Toca em "Adicionar produto" para começar.</div>';
    } else {
      E.itens.forEach(function (it, i) {
        h += '<div class="pp-item"><div class="pp-img">' + miniatura(it) + '</div><div class="pp-info"><b>' + esc(it.nome) + "</b><small>" +
          esc([it.preco, it.cat].filter(Boolean).join(" · ")) + '</small></div><div class="pp-acoes"><button data-ed="' + i + '">Editar</button><button data-ap="' + i + '">Apagar</button></div></div>';
      });
    }
    h += '<p class="pp-nota">As fotos ficam guardadas no próprio bot (' + nFotos(E.pasta) + " de " + MAX_FOTOS + "). Depois de mexer, toca em Atualizar no menu Meus bots para o cliente ver.</p></div>";
    abrirTela("Os meus produtos", h,
      '<button class="primario" id="pp-novo"><span class="modal-icone"><svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"></path></svg></span>Adicionar produto</button>' +
      '<button id="pp-fechar">Fechar</button>');
    var c = $("folha-corpo");
    c.querySelectorAll("[data-ed]").forEach(function (b) { b.onclick = function () { formulario(+b.getAttribute("data-ed")); }; });
    c.querySelectorAll("[data-ap]").forEach(function (b) { b.onclick = function () { apagar(+b.getAttribute("data-ap")); }; });
    var sel = $("pp-pasta"); if (sel) sel.onchange = function () { carregar(sel.value); lista(); };
    $("pp-novo").onclick = function () { formulario(-1); };
    $("pp-fechar").onclick = function () { if (typeof fecharFolha === "function") fecharFolha(); };
  }

  function apagar(i) {
    var it = E.itens[i]; if (!it) return;
    if (!confirm('Apagar "' + it.nome + '"?')) return;
    if (ehFoto(it.img)) delete F()[E.pasta + "/" + it.img];
    E.itens.splice(i, 1);
    gravar(); lista();
  }

  function formulario(i) {
    var novo = i < 0, it = novo ? { cat: "", nome: "", preco: "", cor: "", img: "", desc: "" } : E.itens[i];
    if (!it) return;
    E.edit = i; E.foto = null; E.removerFoto = false;
    var cats = []; E.itens.forEach(function (x) { if (x.cat && cats.indexOf(x.cat) < 0) cats.push(x.cat); });
    var h = '<div class="pp"><div><label>Nome do produto</label><input type="text" id="pp-nome" maxlength="60" placeholder="ex.: Sumo de manga" value="' + esc(it.nome) + '"></div>' +
      '<div><label>Preço</label><input type="text" id="pp-preco" maxlength="30" placeholder="ex.: 450 Kz" value="' + esc(it.preco) + '"></div>' +
      '<div><label>Categoria</label><input type="text" id="pp-cat" maxlength="40" list="pp-cats" placeholder="ex.: Bebidas" value="' + esc(it.cat) + '"><datalist id="pp-cats">' +
      cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("") + "</datalist></div>" +
      '<div><label>Descrição (opcional, o bot usa-a para convencer o cliente)</label><input type="text" id="pp-desc" maxlength="300" placeholder="ex.: Algodão macio, tamanhos S a XL" value="' + esc(it.desc) + '"></div>' +
      '<div><label>Foto</label><div class="pp-foto"><div class="pp-img" id="pp-prev">' + miniatura(it) + '</div><div class="pp-bts">' +
      '<button type="button" id="pp-esc">Escolher da galeria</button><button type="button" id="pp-rem">Tirar foto</button></div></div>' +
      '<input type="file" id="pp-file" accept="image/*" style="display:none"></div>' +
      '<p class="pp-nota pp-err" id="pp-msg"></p></div>';
    abrirTela(novo ? "Novo produto" : "Editar produto", h,
      '<button class="primario" id="pp-ok"><span class="modal-icone"><svg viewBox="0 0 24 24" fill="none"><path d="M4 12l5 5L20 6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>Guardar</button>' +
      '<button id="pp-cancel">Cancelar</button>');
    var msg = function (t) { $("pp-msg").textContent = t || ""; };
    $("pp-esc").onclick = function () { $("pp-file").click(); };
    $("pp-rem").onclick = function () { E.foto = null; E.removerFoto = true; $("pp-prev").textContent = (($("pp-nome").value || "?").charAt(0) || "?").toUpperCase(); };
    $("pp-file").onchange = async function () {
      var f = this.files && this.files[0]; this.value = ""; if (!f) return;
      msg("A preparar a foto...");
      try { var d = await comprimir(f); E.foto = d; E.removerFoto = false; $("pp-prev").innerHTML = '<img alt="" src="' + esc(d) + '">'; msg(""); }
      catch (e) { msg(e.message || "Não foi possível usar esta foto."); }
    };
    $("pp-cancel").onclick = function () { lista(); };
    $("pp-ok").onclick = function () {
      var nome = limpo($("pp-nome").value, 60);
      if (!nome) { msg("Escreve o nome do produto."); return; }
      if (novo && E.itens.length >= MAX_PRODUTOS) { msg("Chegaste ao máximo de " + MAX_PRODUTOS + " produtos."); return; }
      var temFotoAntiga = ehFoto(it.img) && dadosFoto(E.pasta, it.img);
      if (E.foto && !temFotoAntiga && nFotos(E.pasta) >= MAX_FOTOS) { msg("Chegaste ao máximo de " + MAX_FOTOS + " fotos. Tira a foto de outro produto primeiro."); return; }
      var img = it.img;
      if (E.foto) {
        if (ehFoto(img)) delete F()[E.pasta + "/" + img];
        img = novoNomeFoto(E.pasta); F()[E.pasta + "/" + img] = E.foto;
      } else if (E.removerFoto) {
        if (ehFoto(img)) delete F()[E.pasta + "/" + img];
        img = "";
      }
      var novoIt = { cat: limpo($("pp-cat").value, 40) || "Produtos", nome: nome, preco: limpo($("pp-preco").value, 30), cor: it.cor, img: img, desc: limpo($("pp-desc").value, 300) };
      if (novo) E.itens.push(novoIt); else E.itens[i] = novoIt;
      gravar(); lista();
    };
  }

  window.abrirPainelProdutos = function () {
    if (typeof fecharMenu === "function") fecharMenu();
    var ps = pastas();
    if (!ps.length) {
      try { if (typeof modalAviso === "function") { modalAviso("Os meus produtos", 'Cria primeiro um bot em "+ Novo bot".'); return; } } catch (e) {}
      alert('Cria primeiro um bot em "+ Novo bot".'); return;
    }
    css();
    var p = pastaAtual(); if (ps.indexOf(p) < 0) p = ps[0];
    carregar(p); lista();
  };
})();
