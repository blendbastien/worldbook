/** The Last Horizon · Worldbook — intégration Foundry VTT 13. */
const MOD = "last-horizon-worldbook";
const { ApplicationV2, DialogV2 } = foundry.applications.api;
const FORGE = "https://assets.forge-vtt.com/60e4dffbb82972fb6fff0ea8/RE%3AWRITE/Commun/CSS%20%26%20Template/Liens/";
const WORLDS = {
  eos: "Éos", andromeda: "Andromeda", clockwork: "Clockwork", cordelia: "Cordelia",
  eryndor: "Eryndor", hyperion: "Hyperion", inertia: "Inertia", nova: "Nova", triangulum: "Triangulum"
};
const IDS = Object.keys(WORLDS);
const FORGE_FILES = { inertia: "inertia.png", nova: "novastella.jpg" };
const DEFAULT_IMAGES = Object.fromEntries(IDS.map(id => [id, FORGE + (FORGE_FILES[id] ?? `${id}.jpg`)]));
const get = key => game.settings.get(MOD, key);
const canOpen = () => !!(game.user?.isGM || get("playersCanOpen"));
const warned = new Map();

function asset(path) {
  const url = new URL(`modules/${MOD}/app/${path}`, document.baseURI);
  url.searchParams.set("v", game.modules.get(MOD).version);
  return url;
}

// La Bibliothèque répare les adresses de ce réglage historique. On conserve
// les chemins relatifs et les clés inconnues, même en mode illustré.
function imagesNow() {
  const images = { ...get("images") };
  for (const id of IDS) {
    if (typeof images[id] !== "string" || !images[id].trim()) images[id] = DEFAULT_IMAGES[id];
  }
  return images;
}

function imageURL(id, path, source) {
  const local = asset(`art/${id}.webp`).href;
  if (source === "local" || (source === "auto" && path === DEFAULT_IMAGES[id])) return local;
  // Le chemin choisi par FilePicker est relatif à Foundry, pas à l'iframe.
  try {
    const url = new URL(path, document.baseURI);
    if (["https:", "http:", "blob:"].includes(url.protocol) || /^data:image\//i.test(path)) return url.href;
  } catch { /* L'aperçu reste lisible même avec une ancienne adresse invalide. */ }
  return local;
}

function reportMissing(id) {
  if (!game.user.isGM || !Object.hasOwn(WORLDS, id)) return;
  const path = imagesNow()[id];
  if (warned.get(id) === path) return;
  warned.set(id, path);
  ui.notifications.warn(`Worldbook — Image introuvable pour ${WORLDS[id]}. Vérifiez « Images des mondes » dans les paramètres.`);
}

// Le sélecteur n'insère jamais le texte fourni par le MJ dans du HTML.
function imageFields() {
  const content = document.createElement("div");
  content.innerHTML = `
    <label class="lh-source">Illustrations
      <select name="source">
        <option value="auto">Illustrations du module et images personnalisées</option>
        <option value="local">Illustrations du module uniquement</option>
        <option value="forge">Images Forge et personnalisées</option>
      </select>
    </label>
    <p class="lh-imhint">Le choix des illustrations conserve les adresses enregistrées. La flèche restaure l’adresse Forge d’origine.</p>
    <div class="lh-imlist">${IDS.map(id => `
      <div class="lh-imrow" data-key="${id}">
        <img alt="" loading="lazy">
        <label><b>${WORLDS[id]}</b><input type="text" name="${id}" spellcheck="false"></label>
        <button type="button" data-pick title="Choisir un fichier" aria-label="Choisir une image pour ${WORLDS[id]}"><i class="fa-solid fa-folder-open"></i></button>
        <button type="button" data-reset title="Adresse Forge d’origine" aria-label="Restaurer l’adresse de ${WORLDS[id]}"><i class="fa-solid fa-rotate-left"></i></button>
      </div>`).join("")}</div>`;
  return content;
}

function setupPreview(root, images, mode) {
  const select = root.querySelector('select[name="source"]');
  select.value = mode;
  for (const row of root.querySelectorAll(".lh-imrow")) {
    const id = row.dataset.key;
    const input = row.querySelector("input");
    const preview = row.querySelector("img");
    const pick = row.querySelector("[data-pick]");
    const reset = row.querySelector("[data-reset]");
    input.value = images[id];

    function refresh() {
      input.disabled = pick.disabled = reset.disabled = select.value === "local";
      row.classList.remove("lh-unavailable");
      const url = imageURL(id, input.value.trim() || DEFAULT_IMAGES[id], select.value);
      if (preview.src !== url) preview.src = url;
    }

    preview.addEventListener("error", () => {
      row.classList.add("lh-unavailable");
      const fallback = asset(`art/${id}.webp`).href;
      if (preview.src !== fallback) preview.src = fallback;
    });
    input.addEventListener("change", refresh);
    select.addEventListener("change", refresh);
    reset.addEventListener("click", () => {
      input.value = DEFAULT_IMAGES[id];
      refresh();
    });
    pick.addEventListener("click", () => {
      const Picker = foundry.applications.apps.FilePicker.implementation;
      new Picker({
        type: "image", current: input.value,
        callback: path => { input.value = path; refresh(); }
      }).render(true);
    });
    refresh();
  }
}

async function editImages() {
  const before = imagesNow();
  const mode = get("imageSource");
  const result = await DialogV2.wait({
    window: { title: "Worldbook — Images des mondes", icon: "fa-solid fa-image" },
    position: { width: Math.min(680, window.innerWidth - 16) },
    classes: ["lh-imdlg"], modal: false, rejectClose: false, content: imageFields(),
    render: (_event, dialog) => setupPreview(dialog.element, before, mode),
    buttons: [
      {
        action: "save", label: "Enregistrer", icon: "fa-solid fa-check", default: true,
        callback: (_event, button) => {
          const fields = button.form.elements;
          const changes = {};
          for (const id of IDS) {
            const value = fields[id].value.trim() || DEFAULT_IMAGES[id];
            if (value !== before[id]) changes[id] = value;
          }
          return { source: fields.source.value, changes };
        }
      },
      { action: "cancel", label: "Annuler", icon: "fa-solid fa-xmark" }
    ]
  });
  if (!game.user.isGM || !result?.changes) return;
  // Une réparation de la Bibliothèque peut avoir eu lieu pendant la saisie.
  if (Object.keys(result.changes).length) {
    await game.settings.set(MOD, "images", { ...imagesNow(), ...result.changes });
  }
  if (result.source !== mode) await game.settings.set(MOD, "imageSource", result.source);
}

let editor;
function imagesDialog() {
  if (!game.user.isGM) return;
  editor ??= editImages().catch(error => {
    console.error(MOD, error);
    ui.notifications.error("Worldbook — Impossible de modifier les images des mondes.");
  }).finally(() => { editor = null; });
  return editor;
}

class ImageSettings extends ApplicationV2 {
  render() { imagesDialog(); return this; }
}

class WorldbookApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "lh-worldbook",
    classes: ["lh-frame", "ms-fsable", "ms-fs-band"],
    window: {
      title: "Worldbook", subtitle: "Atlas des mondes",
      icon: "fa-solid fa-globe", resizable: true, minimizable: true
    },
    position: { width: 1400, height: 880 }
  };

  #frame;
  #ready = false;
  #pending;
  #position;

  async _prepareContext() { return {}; }

  async _renderHTML() {
    const frame = document.createElement("iframe");
    const url = asset("worldbook.html");
    if (this.#pending) url.searchParams.set("w", this.#pending);
    this.#pending = null;
    this.#ready = false;
    frame.className = "lh-iframe";
    frame.title = "Atlas des mondes";
    frame.allow = "clipboard-write; fullscreen";
    frame.src = url.href;
    return frame;
  }

  _replaceHTML(frame, content) {
    this.#frame = frame;
    content.replaceChildren(frame);
  }

  #post(data) {
    if (this.#ready) this.#frame.contentWindow?.postMessage(data, location.origin);
  }

  showWorld(id) {
    if (!Object.hasOwn(WORLDS, id) && id !== "cover") return;
    if (this.#ready) this.#post({ type: "wb-show", w: id });
    else this.#pending = id;
  }

  syncImages() {
    if (!this.#ready) return;
    const paths = imagesNow();
    const mode = get("imageSource");
    const images = Object.fromEntries(IDS.map(id => [id, imageURL(id, paths[id], mode)]));
    this.#post({ type: "wb-images", images, gm: !!game.user.isGM });
  }

  // Repli lorsque le plein écran natif de l'iframe est refusé.
  #expand(on) {
    if (on && !this.#position) {
      this.#position = { ...this.position };
      this.element.classList.add("lh-maxi");
      this.bringToFront();
    } else if (!on && this.#position) {
      this.element.classList.remove("lh-maxi");
      this.setPosition(this.#position);
      this.#position = null;
    }
  }

  receive({ origin, source, data }) {
    if (!data || origin !== location.origin || !this.#frame?.isConnected ||
        source !== this.#frame.contentWindow || !canOpen()) return;
    switch (data.type) {
      case "wb-ready":
        this.#ready = true;
        this.syncImages();
        if (this.#pending) this.showWorld(this.#pending);
        this.#pending = null;
        break;
      case "wb-full":
        if (typeof data.on === "boolean") this.#expand(data.on);
        break;
      case "wb-missing":
        if (typeof data.w === "string") reportMissing(data.w);
        break;
      case "wb-settings":
        if (game.user.isGM) imagesDialog();
        break;
    }
  }

  _onClose(options) {
    this.#ready = false;
    this.#frame = null;
    if (app === this) app = null;
    return super._onClose(options);
  }
}

let app;
window.addEventListener("message", event => app?.receive(event));

// La Carte Stellaire peut demander un autre monde avant le premier affichage.
function openWorldbook(world) {
  if (!canOpen()) return null;
  const id = typeof world === "string" ? world.trim().toLowerCase().replace(/^éos$/, "eos") : "";
  if (!app) {
    const instance = app = new WorldbookApp({
      position: { width: Math.min(1400, innerWidth - 16), height: Math.min(880, innerHeight - 16) }
    });
    instance.showWorld(id);
    instance.render({ force: true }).catch(error => {
      if (app === instance) app = null;
      console.error(MOD, error);
      ui.notifications.error("Impossible d’ouvrir le Worldbook.");
    });
  } else {
    app.showWorld(id);
    if (app.minimized) app.maximize();
    if (app.rendered) app.bringToFront();
  }
  return app;
}

function refreshDirectories() {
  ui.journal?.render();
  ui.items?.render();
}

Hooks.once("init", () => {
  game.settings.register(MOD, "playersCanOpen", {
    name: "Les joueurs peuvent ouvrir le Worldbook",
    hint: "Désactivez ce réglage pour réserver l’atlas au MJ.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => {
      if (!canOpen()) app?.close();
      refreshDirectories();
      ui.controls?.render();
    }
  });
  game.settings.register(MOD, "sidebarButtons", {
    name: "Boutons dans la barre latérale",
    hint: "Le bouton des contrôles de scène reste disponible.",
    scope: "world", config: true, type: String, default: "none",
    choices: { none: "Masqués", journal: "Journal", items: "Objets", both: "Journal et Objets" },
    onChange: refreshDirectories
  });
  game.settings.register(MOD, "images", {
    scope: "world", config: false, type: Object, default: {}, onChange: () => app?.syncImages()
  });
  game.settings.register(MOD, "imageSource", {
    scope: "world", config: false, type: String, default: "auto", onChange: () => app?.syncImages()
  });
  game.settings.registerMenu(MOD, "imagesMenu", {
    name: "Images des mondes", label: "Choisir les images",
    hint: "Choisissez les illustrations de l’atlas et des fiches de monde.",
    icon: "fa-solid fa-image", restricted: true, type: ImageSettings
  });
  game.modules.get(MOD).api = { open: openWorldbook, canOpen, images: imagesNow, imagesDialog };
});

// Initialiser seulement les adresses manquantes, une fois pour le MJ actif.
Hooks.once("ready", async () => {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const saved = get("images");
  if (IDS.every(id => typeof saved?.[id] === "string" && saved[id].trim())) return;
  try { await game.settings.set(MOD, "images", imagesNow()); }
  catch (error) { console.warn(MOD, error); }
});

Hooks.on("getSceneControlButtons", controls => {
  if (!canOpen()) return;
  const tool = {
    name: "lh-worldbook", title: "Worldbook — The Last Horizon", icon: "fa-solid fa-globe",
    button: true, order: 99, onChange: () => openWorldbook()
  };
  if (Array.isArray(controls)) {
    const notes = controls.find(control => control.name === "notes") ?? controls[0];
    notes?.tools.push({ ...tool, onClick: tool.onChange });
    return;
  }
  const notes = controls.notes ?? controls.tokens;
  if (notes) notes.tools[tool.name] = tool;
});

function sidebarButton(html, where) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  const existing = root.querySelector(".lh-wb-btn");
  const mode = get("sidebarButtons");
  if (!canOpen() || (mode !== "both" && mode !== where)) return existing?.remove();
  if (existing) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lh-wb-btn";
  button.innerHTML = '<i class="fa-solid fa-globe"></i> Worldbook';
  button.addEventListener("click", () => openWorldbook());
  (root.querySelector(".directory-header") ?? root.querySelector("header") ?? root).append(button);
}
Hooks.on("renderJournalDirectory", (_dir, html) => sidebarButton(html, "journal"));
Hooks.on("renderItemDirectory", (_dir, html) => sidebarButton(html, "items"));
