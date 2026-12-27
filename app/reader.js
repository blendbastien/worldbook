import { icon } from "./icons.js?v=2.0.0";
import { labels, chapters, indexAtlas, search } from "./index.js?v=2.0.0";

const $ = selector => document.querySelector(selector);
const stage = $("#stage");
const panel = $("#panel");
const gallery = $("#gallery");
const query = $("#query");
const results = $("#results");
const scope = $("#scope");
const legacy = $("#legacy");
const params = new URLSearchParams(location.search);
const version = encodeURIComponent(params.get("v") || "2.0.0");
const roman = ["I","II","III","IV","V","VI","VII","VIII","IX"];
const worlds = {};
const state = { world: "eos", section: null, images: {}, expanded: false };
let ids, index, atlas, marks, mode, found = [], limit;
const embedded = parent !== window;
const send = data => { if (embedded) parent.postMessage(data, location.origin); };
const text = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
const local = id => new URL(`./art/${id}.webp?v=${version}`, location.href).href;
const src = id => state.images[id] || local(id);
const art = (id, priority = "auto") => `<img data-art="${id}" alt="" src="${text(src(id))}" decoding="async" fetchpriority="${priority}">`;
const number = id => roman[ids.indexOf(id)];
const square = (action, glyph, hint) =>
  `<button class="square" data-action="${action}" title="${text(hint)}" aria-label="${text(hint)}">${icon(glyph)}</button>`;

function markKey() {
  let key = "worldbook.marks.v2";
  try {
    const game = parent.game;
    if (game?.user?.id) key += "." + game.world?.id + "." + game.user.id;
  } catch { /* Lecteur autonome. */ }
  return key;
}
function readMarks() {
  try {
    const list = JSON.parse(localStorage.getItem(markKey()));
    if (Array.isArray(list)) return new Set(list.filter(item => index.has(item)));
  } catch { /* Le navigateur peut interdire le stockage. */ }
  return new Set();
}
function markButton(key) {
  const hint = marks.has(key) ? "Retirer des signets" : "Ajouter aux signets";
  return `<button class="square" data-mark="${key}" aria-label="${hint}" title="${hint}" aria-pressed="${marks.has(key)}">${icon("mark")}</button>`;
}
function toggleMark(button) {
  const key = button.dataset.mark;
  if (marks.has(key)) marks.delete(key);
  else marks.add(key);
  try { localStorage.setItem(markKey(), JSON.stringify([...marks])); } catch { /* Session seule. */ }
  const active = document.activeElement === button;
  document.querySelectorAll(`[data-mark="${key}"]`).forEach(el => { el.outerHTML = markButton(key); });
  if (active) $(`[data-mark="${key}"]`)?.focus({ preventScroll: true });
}

function syncFull() {
  const on = document.fullscreenElement || state.expanded;
  const btn = $('[data-action="full"]');
  btn.title = on ? "Quitter le plein écran" : "Plein écran (F11)";
  btn.setAttribute("aria-label", btn.title);
  btn.innerHTML = icon(on ? "exit" : "full");
}
async function toggleFull() {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  else if (state.expanded) {
    state.expanded = false;
    send({ type: "wb-full", on: false });
  } else {
    try { await document.documentElement.requestFullscreen(); }
    catch {
      if (embedded) {
        state.expanded = true;
        send({ type: "wb-full", on: true });
      }
    }
  }
  syncFull();
}

function resetView() {
  stage.scrollTop = 0;
  $("#progress").style.transform = "scaleX(0)";
  stage.focus({ preventScroll: true });
}
function setWorld(id) {
  state.world = id;
  document.documentElement.style.setProperty("--accent", worlds[id].accent);
}

function cover(id) {
  setWorld(id);
  state.section = null;
  stage.className = "cover";
  stage.innerHTML = `
    <div class="landscape"></div>
    <div class="feature"></div>
    <section class="shelf" aria-label="Sélection des mondes">
      <div class="shelf-title"><span class="overline">Les neuf mondes</span><span class="rule"></span>
        ${square("prev","left","Monde précédent (←)")}<span class="count"></span>${square("next","right","Monde suivant (→)")}
      </div>
      <div class="sleeves">${ids.map(k => `
        <button class="sleeve" data-world="${k}" style="--tint:${worlds[k].accent}" aria-label="Sélectionner ${worlds[k].name}">
          ${art(k,k === id ? "high" : "low")}<small>${number(k)}</small>
          <span>${icon(k)}${worlds[k].name}</span>
        </button>`).join("")}</div>
    </section>`;
  resetView();
  feature(id);
}

function feature(id) {
  setWorld(id);
  const w = worlds[id];
  const image = $(".landscape");
  image.innerHTML = art(id, "high");
  $(".feature").innerHTML = `<div class="intro">
    <div class="overline"><span class="diamond">${icon(id)}</span> Monde ${number(id)} <em></em> ${w.motif}</div>
    <h1 class="${w.name.length > 8 ? "long" : ""}">${w.name}</h1>
    <p>${text(w.hook)}</p>
    <div class="actions">
      <button class="primary" data-action="read">Consulter la fiche ${icon("go")}</button>
      ${square("art","images","Voir le panorama")}
    </div>
  </div>`;
  $(".count").textContent = String(ids.indexOf(id)+1).padStart(2,"0") + " / 09";
  for (const b of stage.querySelectorAll("[data-world]")) {
    const selected = b.dataset.world === id;
    b.setAttribute("aria-pressed", selected);
    if (selected) centerTab(b);
  }
  document.title = w.name + " · Atlas des mondes";
}

function centerTab(node) {
  const parent = node.parentElement;
  if (parent.scrollWidth > parent.clientWidth) {
    parent.scrollLeft = node.offsetLeft - (parent.clientWidth - node.clientWidth) / 2;
  }
}
function link(key) {
  const item = index.get(key);
  return `<button class="link" data-key="${key}"><span>${text(item.entry.title)}</span>${icon("right")}</button>`;
}

function readingRoom(id) {
  const w = worlds[id];
  setWorld(id);
  stage.className = "reading";
  stage.innerHTML = `
    <section class="banner">
      ${art(id,"high")}
      <div class="banner-actions">
        <button data-action="home" class="back">${icon("back")} Atlas</button>
        ${square("art","images","Voir le panorama")}
      </div>
      <div class="caption">
        <div class="overline">${icon(id)} Monde ${number(id)} <em></em> ${w.motif}</div>
        <h1>${w.name}</h1>
      </div>
      <div class="arrows">${square("prev","left","Monde précédent (←)")}${square("next","right","Monde suivant (→)")}</div>
    </section>
    <nav aria-label="Chapitres de ${w.name}">
      ${Object.keys(w.chapters).map(s => `<button data-section="${s}">${s === "archive" ? icon("archive") : ""}${labels[s]}</button>`).join("")}
    </nav>
    <article></article>`;
}

function prose(entry) {
  return entry.body.split(/\n+/).map(para => `<p>${text(para)}</p>`).join("");
}

function opening(id, section) {
  const w = worlds[id];
  const entry = w.chapters[section][0];
  const overview = section === "overview";
  return `<div class="spread">
    <section class="passage ${section}">
      <div class="kicker"><span class="overline">${w.code}</span>
        ${markButton(id+"/"+section+"/0")}</div>
      <h2>${text(entry.title)}</h2>
      ${prose(entry)}
    </section>
    <aside>
      <div class="overline">${icon("star")} Notices liées</div>
      <div class="related">${w.links.map(ref => link(id+"/"+ref)).join("")}</div>
      <button class="next-section" data-section="${overview ? "context" : "geography"}">
        ${overview ? "Enjeux actuels" : "Géographie"} ${icon("go")}
      </button>
    </aside>
  </div>`;
}

function notice(key, section, entry, i) {
  const badge = entry.badge ? `<span class="badge ${entry.badge.startsWith("NON") ? "npc" : ""}">${text(entry.badge)}</span>` : "";
  return `<section class="notice" id="entry-${i}">
    <details ${section === "archive" ? "" : "open"}>
      <summary>${icon("down")}<span>${text(entry.title)}</span>${badge}</summary>
      ${prose(entry)}
    </details>${markButton(key)}
  </section>`;
}

function list(id, section) {
  const entries = worlds[id].chapters[section];
  const archive = section === "archive";
  let category;
  const content = entries.map((entry,i) => {
    let head = "";
    if (entry.category !== category) {
      category = entry.category;
      head = `<h3 class="overline">${text(category)}</h3>`;
    }
    return head + notice(id+"/"+section+"/"+i,section,entry,i);
  }).join("");
  return `<div class="entries ${section}">
    <div class="list-title"><h2>${labels[section]}</h2><button data-action="fold"></button></div>
    ${archive ? `<p>Fonds cartographique · ${worlds[id].code} · Textes d’origine, édition 1.11.0</p>
    <p class="census">Recensement de l’atlas · ${atlas.galaxies} galaxies · ${atlas.systems} systèmes · ${atlas.planets} planètes · ${atlas.population.toLocaleString("fr-FR")} habitants</p>` : ""}
    ${section === "origins" ? '<label class="filter"><input type="checkbox" id="playable"> Origines jouables uniquement</label>' : ""}
    ${content}
  </div>`;
}

function syncFold() {
  const btn = $('[data-action="fold"]');
  if (!btn) return;
  const closed = !stage.querySelector(".notice:not([hidden]) details[open]");
  const label = closed ? "Tout déplier" : "Tout replier";
  if (btn.textContent !== label) btn.innerHTML = icon(closed ? "expand" : "collapse") + label;
}

function read(id, section = "overview", i = null) {
  const w = worlds[id];
  if (!w?.chapters[section]) return;
  if (state.world !== id || !state.section) readingRoom(id);
  state.section = section;
  const article = $("article");
  const isOpening = section === "overview" || section === "context";
  article.innerHTML = isOpening ? opening(id,section) : list(id,section);
  document.title = w.name + " · " + labels[section];
  for (const tab of stage.querySelectorAll("nav button")) {
    const active = tab.dataset.section === section;
    tab.setAttribute("aria-current", active ? "page" : "false");
    if (active) centerTab(tab);
  }
  resetView();
  syncFold();
  if (i !== null && !isOpening) {
    const target = $("#entry-"+i);
    if (target) {
      target.querySelector("details").open = true;
      target.scrollIntoView({ block: "center" });
      target.classList.add("target");
    }
  }
}

function openPanel(type) {
  mode = type;
  const lookup = type === "find";
  $("#modal-heading").textContent = lookup ? "Rechercher dans l’atlas" : "Mes signets";
  $("#searchbar").hidden = !lookup;
  panel.showModal();
  refreshResults();
  if (lookup) { query.focus(); query.select(); }
}
function refreshResults() {
  found = mode === "find" ? search(index, query.value, scope.value, legacy.checked)
    : [...marks].reverse().map(key => index.get(key));
  const size = found.length;
  $("#summary").textContent = size ? `${size} ${mode === "find" ? "résultat" : "signet"}${size === 1 ? "" : "s"}` :
    mode === "marks" ? "Ajoutez un signet depuis une notice pour le retrouver ici." : "Aucune entrée. Essayez un autre terme ou incluez les archives.";
  limit = 0;
  results.replaceChildren();
  results.scrollTop = 0;
  showMore();
}
function showMore() {
  results.querySelector("[data-action=more]")?.remove();
  const start = limit;
  limit += 30;
  results.insertAdjacentHTML("beforeend", found.slice(start,limit).map(item => {
    const { world, entry, key, section } = item;
    const excerpt = entry.body.slice(0,125);
    return `<div class="hit" style="--tint:${worlds[world].accent}">
      <button data-key="${key}">
        <small>${worlds[world].name} · ${labels[section]}${entry.category ? " · "+text(entry.category) : ""}</small>
        <strong>${text(entry.title)}</strong><span>${text(excerpt)}${entry.body.length > 125 ? "…" : ""}</span>
      </button>
      ${mode === "marks" ? markButton(key) : ""}
    </div>`;
  }).join("") + (found.length > limit ? '<button data-action="more">Voir la suite</button>' : ""));
}

function cycle(direction) {
  const n = ids.length;
  const id = ids[(ids.indexOf(state.world) + direction + n) % n];
  if (state.section) read(id);
  else feature(id);
}
function closeDialogs() {
  if (gallery.open) gallery.close();
  if (panel.open) panel.close();
}

const actions = {
  home: () => cover(state.world),
  read: () => read(state.world),
  next: () => cycle(1), prev: () => cycle(-1),
  find: () => openPanel("find"), marks: () => openPanel("marks"),
  more: showMore, close: closeDialogs, full: toggleFull,
  images: async () => {
    if (document.fullscreenElement || state.expanded) await toggleFull();
    send({ type: "wb-settings" });
  },
  art: () => {
    const img = gallery.querySelector("img");
    img.dataset.art = state.world;
    img.src = src(state.world);
    img.alt = "Panorama · " + worlds[state.world].name;
    gallery.showModal();
  },
  fold: () => {
    const open = !stage.querySelector(".notice:not([hidden]) details[open]");
    for (const d of stage.querySelectorAll(".notice:not([hidden]) details")) d.open = open;
    syncFold();
  }
};

function onClick(event) {
  const b = event.target.closest("button");
  if (!b) return;
  const { action, section, world, key, mark } = b.dataset;
  if (action) actions[action]?.();
  if (world) {
    if (world === state.world) read(world);
    else feature(world);
  }
  if (section) read(state.world,section);
  if (key) {
    closeDialogs();
    const [id,part,i] = key.split("/");
    read(id,part,Number(i));
  }
  if (mark) {
    toggleMark(b);
    if (panel.open) refreshResults();
  }
}

function onKey(event) {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const k = event.key;
  if (gallery.open) return;
  if (panel.open) {
    if (k === "Enter" && event.target === query) {
      event.preventDefault();
      results.querySelector("[data-key]")?.click();
    }
    if ((k === "ArrowDown" || k === "ArrowUp") && (event.target === query || event.target.matches("[data-key]"))) {
      event.preventDefault();
      const buttons = [...results.querySelectorAll("[data-key]")];
      const i = buttons.indexOf(event.target) + (k === "ArrowDown" ? 1 : -1);
      (buttons[i] ?? query).focus();
    }
    return;
  }
  if (k === "Escape" && state.expanded) toggleFull();
  else if (k === "Escape" && state.section && !document.fullscreenElement) cover(state.world);
  else if (k === "F11") toggleFull();
  else if (k === "/") openPanel("find");
  else if (k === "ArrowRight" || k === "ArrowLeft") cycle(k === "ArrowRight" ? 1 : -1);
  else return;
  event.preventDefault();
}

function receive(event) {
  if (!embedded || event.source !== parent || event.origin !== location.origin) return;
  const data = event.data;
  if (data?.type === "wb-show") {
    closeDialogs();
    if (data.w === "cover") cover(state.world);
    else if (ids.includes(data.w)) read(data.w);
  } else if (data?.type === "wb-images" && data.images) {
    $('[data-action="images"]').hidden = data.gm !== true;
    for (const id of ids) {
      const url = data.images[id];
      if (typeof url !== "string" || url === state.images[id]) continue;
      state.images[id] = url;
      for (const img of document.querySelectorAll(`[data-art="${id}"]`)) {
        if (img.src !== url) img.src = url;
      }
    }
  }
}

async function start() {
  const load = async name => {
    const response = await fetch(`data/${name}.json?v=${version}`);
    if (!response.ok) throw new Error(name + " " + response.status);
    return response.json();
  };
  const [catalog, archive, ...volumes] = await Promise.all(
    ["worlds","archives","volume-1","volume-2","volume-3"].map(load)
  );
  atlas = archive.eos.atlas;
  ids = Object.keys(catalog);
  scope.add(new Option("Tous les mondes",""));
  const notices = Object.assign({}, ...volumes);
  for (const id of ids) {
    const w = catalog[id];
    worlds[id] = { ...w, code: archive[id].code, chapters: chapters(w,notices[id],archive[id]) };
    scope.add(new Option(w.name,id));
  }
  index = indexAtlas(worlds);
  marks = readMarks();
  document.querySelectorAll("[data-icon]").forEach(node => { node.outerHTML = icon(node.dataset.icon); });
  document.addEventListener("click",onClick);
  document.addEventListener("keydown",onKey);
  document.addEventListener("fullscreenchange",syncFull);
  window.addEventListener("message",receive);
  document.addEventListener("error", event => {
    const img = event.target;
    const id = img.dataset?.art;
    if (!id || img.src === local(id)) return;
    state.images[id] = local(id);
    img.src = local(id);
    send({ type: "wb-missing", w: id });
  }, true);
  query.addEventListener("input",refreshResults);
  for (const field of [scope,legacy]) field.addEventListener("change",refreshResults);
  for (const dlg of [panel,gallery]) dlg.addEventListener("click",event => {
    if (event.target !== dlg) return;
    const rect = dlg.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dlg.close();
  });
  stage.addEventListener("change", e => {
    if (e.target.id !== "playable") return;
    const entries = worlds[state.world].chapters.origins;
    stage.querySelectorAll(".notice").forEach((el,i) => {
      el.hidden = e.target.checked && !entries[i].badge?.startsWith("JOUABLE");
    });
    syncFold();
  });
  stage.addEventListener("toggle",syncFold,true);
  const progress = $("#progress");
  stage.addEventListener("scroll", () => {
    const fraction = stage.scrollTop / Math.max(1,stage.scrollHeight - stage.clientHeight);
    progress.style.transform = "scaleX(" + fraction + ")";
  }, { passive: true });
  const requested = params.get("w");
  if (ids.includes(requested)) read(requested);
  else cover("eos");
  send({ type:"wb-ready" });
}

start().catch(error => {
  console.error("Worldbook",error);
  stage.innerHTML = '<p role="alert">La bibliothèque de l’atlas n’a pas pu être chargée. <button>Réessayer</button></p>';
  stage.querySelector("button").onclick = () => location.reload();
});
