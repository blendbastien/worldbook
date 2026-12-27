/** Les adresses de lecture et les signets ne dépendent pas du libellé français. */
export const labels = {
  overview: "Présentation", context: "Enjeux", geography: "Géographie", places: "Lieux",
  factions: "Factions", origins: "Origines", timeline: "Chronologie",
  galaxies: "Galaxies", planets: "Planètes", archive: "Archives"
};

export function chapters(world, volume, archive) {
  const chapters = {
    overview: [{ title: world.title, body: world.overview.join("\n\n") }],
    context: [{ title: world.issue, body: world.context.join("\n\n") }]
  };
  for (const key of Object.keys(labels)) if (volume[key]) chapters[key] = volume[key];
  chapters.archive = archive.sections.flatMap(section => section.entries.map(entry => ({
    ...entry, category: section.title, title: entry.title || section.title
  })));
  return chapters;
}

const normalize = str => str.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
  .replaceAll("œ", "oe").replace(/[^a-z0-9]+/g, " ").trim();

export function indexAtlas(worlds) {
  const items = new Map();
  for (const [world, data] of Object.entries(worlds)) {
    for (const [section, entries] of Object.entries(data.chapters)) {
      entries.forEach((entry, i) => {
        const key = [world, section, i].join("/");
        const title = normalize(entry.title);
        const context = [data.name, labels[section], entry.category, entry.badge, entry.body];
        if (section === "overview") context.push(data.hook, data.motif, data.code);
        items.set(key, { key, world, section, title, entry, text: title + " " + normalize(context.join(" ")) });
      });
    }
  }
  return items;
}

export function search(index, input, world = "", legacy = false) {
  const needle = normalize(input);
  const words = needle.split(" ");
  const hits = [];
  for (const item of index.values()) {
    if ((world && world !== item.world) || (!legacy && item.section === "archive")) continue;
    if (!needle && item.section !== "overview") continue;
    if (!words.every(word => item.text.includes(word))) continue;
    let rank = item.title === needle ? 0 : item.title.includes(needle) ? 1 : item.section === "overview" ? 2 : 3;
    if (item.section === "archive") rank += 4;
    hits.push({ item, rank });
  }
  return hits.sort((a,b) => a.rank - b.rank).map(hit => hit.item);
}
