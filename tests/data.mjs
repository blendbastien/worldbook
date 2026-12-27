import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { chapters, indexAtlas, labels, search } from "../app/index.js";
import { icon } from "../app/icons.js";

const read = path => readFileSync(new URL("../app/" + path, import.meta.url));
const json = name => JSON.parse(read("data/" + name + ".json"));
const archives = json("archives");
const catalog = json("worlds");
const volumes = [1, 2, 3].map(n => json("volume-" + n));
const worlds = {};
const images = new Set();
const ids = ["eos", "andromeda", "clockwork", "cordelia", "eryndor", "hyperion", "inertia", "nova", "triangulum"];

assert.deepEqual(Object.keys(catalog), ids);
assert.deepEqual(Object.keys(archives).sort(), [...ids].sort());
assert.deepEqual(volumes.flatMap(v => Object.keys(v)).sort(), [...ids].sort());
assert.deepEqual(archives.eos.atlas, { planets: 792, systems: 174, galaxies: 19, population: 1921706580272 });
const directVoice = /(?<!\p{L})(?:(?:je|nous|tu|vous|votre|notre|mon|nos|vos)(?!\p{L})|j[’'])/iu;
let notices = 0, legacy = 0, links = 0;

for (const id of ids) {
  const world = catalog[id];
  const archive = archives[id];
  const volume = volumes.find(v => id in v)[id];
  assert.equal(world.name, archive.name);
  assert.match(world.accent, /^#[0-9a-f]{6}$/i);
  assert.match(archive.code, /^EX-\d{6}$/);
  for (const paragraphs of [world.overview, world.context]) {
    assert.ok(Array.isArray(paragraphs) && paragraphs.length, id);
    for (const text of paragraphs) assert.ok(text.trim(), id);
    assert.doesNotMatch(paragraphs.join(" "), directVoice, id);
  }
  for (const key of ["hook", "issue", "title", "motif"]) assert.ok(world[key].trim(), id + "/" + key);

  // L'édition de lecture garde toutes les notices, y compris les deux sections d'Inertia.
  const source = archive.sections.filter(s => !["synopsis", "highlights", "records"].includes(s.id));
  assert.deepEqual(Object.keys(volume).sort(), source.map(s => s.id).sort(), id);
  for (const section of source) {
    const rows = volume[section.id];
    assert.equal(rows.length, section.entries.length, id + "/" + section.id);
    for (const [i, row] of rows.entries()) {
      assert.equal(row.badge, section.entries[i].badge, id + "/" + section.id + "/" + i);
      assert.notEqual(row.body, section.entries[i].body);
      assert.doesNotMatch(row.body, directVoice, id + "/" + section.id);
    }
    notices += rows.length;
  }

  const book = chapters(world, volume, archive);
  const old = archive.sections.flatMap(s => s.entries);
  assert.deepEqual(book.archive.map(e => e.body), old.map(e => e.body), id);
  legacy += old.length;
  assert.equal(book.overview[0].body, world.overview.join("\n\n"));
  assert.equal(book.context[0].body, world.context.join("\n\n"));
  worlds[id] = { ...world, code: archive.code, chapters: book };

  const art = read("art/" + id + ".webp");
  assert.match(icon(id), /<(path|circle|ellipse)\b/, id);
  assert.equal(art.toString("ascii", 0, 4), "RIFF", id);
  assert.equal(art.readUInt32LE(4) + 8, art.length, id);
  assert.match(art.toString("ascii", 8, 16), /^WEBPVP8[ LX]$/, id);
  images.add(createHash("sha256").update(art).digest("hex"));
}

assert.equal(notices, 222);
assert.equal(legacy, 286);
assert.equal(images.size, ids.length, "Une illustration par monde");
const index = indexAtlas(worlds);
assert.equal(index.size, notices + legacy + 2 * ids.length);
for (const [id, world] of Object.entries(worlds)) {
  for (const [section, entries] of Object.entries(world.chapters)) {
    assert.ok(labels[section] && entries.length, id + "/" + section);
    for (const [i, entry] of entries.entries()) {
      const key = [id, section, i].join("/");
      assert.ok(entry.title.trim() && entry.body.trim(), key);
      assert.equal(index.get(key)?.entry, entry, key);
    }
  }
  assert.ok(world.links.length && new Set(world.links).size === world.links.length, id);
  for (const path of world.links) {
    const key = id + "/" + path;
    assert.ok(index.has(key) && !path.startsWith("archive/"), key);
    links++;
  }
  assert.equal(search(index, world.code)[0]?.key, id + "/overview/0");
  assert.deepEqual(search(index, "", id).map(row => row.key), [id + "/overview/0"]);
}

const keys = (...args) => search(index, ...args).map(row => row.key);
assert.deepEqual(keys(""), ids.map(id => id + "/overview/0"));
assert.equal(keys("  CITE des larmes ")[0], "eos/places/2");
assert.ok(keys("COEUR", "eos").includes("eos/geography/0"));
assert.equal(keys("civilisation a flot")[0], "andromeda/overview/0");
assert.ok(keys("Vael", "andromeda").includes("andromeda/places/4"));
assert.deepEqual(keys("Vael", "clockwork"), []);
assert.deepEqual(keys("zzzzzzzz"), []);
const current = keys("Millionbell");
const all = keys("Millionbell", "", true);
assert.ok(current.length && all.length > current.length);
assert.deepEqual(all.filter(k => !k.includes("/archive/")), current);
assert.ok(keys("IBC", "inertia").includes("inertia/factions/0"));
console.log(`${ids.length} mondes, ${images.size} illustrations, ${notices} notices, ${legacy} archives, ${links} renvois, ${index.size} entrées indexées.`);
