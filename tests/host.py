"""Contrat du pont Foundry 13. Python 3, Playwright et Chromium, sans réseau."""
from pathlib import Path
from os import environ
from playwright.sync_api import sync_playwright

HOST = "https://table.example/jeu/"
ROOT = Path(__file__).resolve().parents[1]
# ApplicationV2 et DialogV2 ne sont simulés que pour leurs interfaces utilisées.
STUB = """
const callbacks = new Map(), settings = new Map(), module = {version: "2.0.0"};
const values = {images: {eos: "worlds/éos/mon image.webp", autre: "conserver"}};
const notices = [], writes = [], views = [];
let dialogCount = 0;
const Hooks = {
  on: (key, fn) => callbacks.set(key, fn),
  once: (key, fn) => callbacks.set(key, fn)
};
const ui = {notifications: {warn: value => notices.push(value), error: console.error}};
const game = {
  modules: {get: () => module}, user: {isGM: true, id: "gm"}, users: {activeGM: {id: "gm"}},
  settings: {
    register(id, key, opt) { settings.set(key, opt); values[key] ??= opt.default; },
    registerMenu(id, key, opt) { settings.set(key, opt); },
    get: (id, key) => values[key],
    async set(id, key, value) {
      writes.push(key);
      values[key] = value;
      settings.get(key).onChange?.(value);
    }
  }
};
const foundry = {applications: {
  api: {
    ApplicationV2: class {
      constructor(options) {
        this.element = document.createElement('main');
        this.element.id = this.constructor.DEFAULT_OPTIONS.id;
        this.position = options.position;
      }
      async render() {
        const frame = await this._renderHTML();
        this._replaceHTML(frame, this.element);
        document.body.append(this.element);
        this.rendered = true;
        return this;
      }
      bringToFront() {}
      maximize() { this.minimized = false; }
      setPosition(position) { this.position = position; }
      _onClose() {}
      close() { this.element.remove(); this._onClose({}); }
    },
    DialogV2: {
      wait(options) {
        dialogCount++;
        return new Promise(resolve => {
          const form = document.createElement("form");
          form.append(options.content);
          for (const opt of options.buttons) {
            const btn = document.createElement("button");
            btn.name = opt.action;
            btn.type = "button";
            btn.onclick = e => {
              resolve(opt.callback?.(e, btn) ?? opt.action);
              form.remove();
            };
            form.append(btn);
          }
          document.body.append(form);
          options.render(null, {element:form});
        });
      }
    }
  },
  apps: {FilePicker:{implementation: class {
    constructor({callback}) { this.pick = callback; }
    render() { this.pick("worlds/choix.webp"); }
  }}}
}};
window.addEventListener("message", e => {
  if (e.data.seen) views.push(e.data.seen);
});
"""
READER = """<!DOCTYPE html><script>
addEventListener("message", e => parent.postMessage({seen: e.data}, location.origin));
</script>"""


def route(request):
    url = request.request.url
    if url == HOST + "game":
        request.fulfill(content_type="text/html", body="<!DOCTYPE html><body></body>")
    elif "app/worldbook.html?" in url:
        request.fulfill(content_type="text/html", body=READER)
    elif request.request.resource_type == "image":
        request.fulfill(content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg"/>')
    else:
        request.abort()


def run(page):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", route)
    page.goto(HOST + "game")
    page.add_script_tag(content=STUB)
    page.add_script_tag(path=ROOT / "scripts/main.js", type="module")
    page.wait_for_function("callbacks.has('init')")
    js = page.evaluate
    js("callbacks.get('init')()")
    js("callbacks.get('ready')()")
    js("callbacks.get('ready')()")
    assert js("writes") == ["images"]
    assert js("module.api.images().autre") == "conserver"
    assert js("module.api.images().nova.endsWith('novastella.jpg')")
    assert js("module.api.images().inertia.endsWith('inertia.png')")
    assert js("settings.get('imagesMenu').restricted")
    js("""() => {
      const o = {notes:{tools:{}}};
      callbacks.get('getSceneControlButtons')(o);
      if (!o.notes.tools['lh-worldbook']) throw Error("Contrôle absent");
      window.reader = module.api.open("Éos");
    }""")
    page.wait_for_selector("iframe")
    page.wait_for_function("""() => {
      const frame = document.querySelector('iframe');
      return frame.contentDocument?.URL === frame.src && frame.contentDocument.readyState === 'complete';
    }""")
    assert js("document.querySelector('iframe').src").endswith("worldbook.html?v=2.0.0&w=eos")
    js("""() => {
      const frame = document.querySelector("iframe");
      window.recv = (data, origin = location.origin, source = frame.contentWindow) => {
        window.dispatchEvent(new MessageEvent('message', {data, source, origin}));
      };
      recv({type:"wb-ready"}, "https://autre.example");
      recv({type:"wb-ready"}, location.origin, window);
      recv({type:"wb-settings"}, location.origin, window);
      module.api.open('inertia');
      module.api.open('andromeda');
    }""")
    assert js("views.length === 0 && dialogCount === 0")
    js("recv({type:'wb-ready'})")
    page.wait_for_function("views.length>=2")
    first, second = js("views")
    assert first["type"] == "wb-images" and first["gm"] and len(first["images"]) == 9
    assert first["images"]["eos"] == HOST + "worlds/%C3%A9os/mon%20image.webp"
    assert first["images"]["nova"].endswith("art/nova.webp?v=2.0.0")
    assert second == {"type": "wb-show", "w": "andromeda"}
    js("reader.minimized = true; module.api.open('nova'); void 0")
    page.wait_for_function("views.at(-1).w === 'nova'")
    assert js("!reader.minimized && document.querySelectorAll('iframe').length === 1")
    js("recv({type:'wb-full', on:true})")
    assert js("reader.element.classList.contains('lh-maxi')")
    js("recv({type:'wb-full', on:false})")
    assert not js("reader.element.classList.contains('lh-maxi')")
    js("for (let i=0;i<2;i++) recv({type:'wb-missing', w:'eos'})")
    assert js("notices.length") == 1

    # Changer uniquement la source doit conserver toutes les adresses.
    js("recv({type:'wb-settings'})")
    page.select_option('select[name="source"]', "local")
    page.click('button[name="save"]')
    page.wait_for_function("views.at(-1).images?.eos.includes('art/eos.webp')")
    assert js("writes") == ["images", "imageSource"]
    js("recv({type:'wb-settings'})")
    page.select_option('select[name="source"]', "forge")
    page.click('[data-key="eos"] [data-pick]')
    js("values.images.nova='worlds/repare.webp'")
    page.click('button[name="save"]')
    page.wait_for_function("views.at(-1).images?.eos.endsWith('/choix.webp')")
    assert js("module.api.images().nova") == "worlds/repare.webp"
    assert js("module.api.images().autre") == "conserver"
    js("recv({type:'wb-settings'})")
    page.click('[data-key="eos"] [data-reset]')
    page.click('button[name="cancel"]')
    assert js("module.api.images().eos") == "worlds/choix.webp"

    # Joueur, vue minimisée, autorisation retirée puis restaurée.
    js("game.user.isGM=false; recv({type:'wb-settings'}); recv({type:'wb-ready'})")
    page.wait_for_function("views.at(-1).gm === false")
    assert js("dialogCount") == 3
    js("game.settings.set('', 'playersCanOpen', false)")
    assert js("!module.api.canOpen() && module.api.open('eos') === null && !document.querySelector('iframe')")
    js("game.settings.set('', 'playersCanOpen', true)")
    js("""() => {
      values.sidebarButtons = 'journal';
      const root = document.createElement('aside');
      document.body.append(root);
      for (let i=0;i<2;i++) callbacks.get('renderJournalDirectory')(null, root);
      callbacks.get('renderItemDirectory')(null, document.createElement('aside'));
    }""")
    assert page.locator('.lh-wb-btn').count() == 1
    page.click(".lh-wb-btn")
    assert page.locator("iframe").count() == 1
    assert not errors, errors
    print("OK — cycle de vie, messages, contrôles, droits, réglages et illustrations")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=environ.get("CHROMIUM"))
        try:
            run(browser.new_page())
        finally:
            browser.close()
