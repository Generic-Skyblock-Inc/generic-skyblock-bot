import { test } from "node:test";
import assert from "node:assert/strict";
import { convertWith } from "./testing.js";
import { homePage, isSourceId, mainFile, missingFiles, MOD_GUIDES, modChoices, modPage, type Page } from "./guide.js";
import { sources } from "./sources/index.js";

const FANCY = new RegExp("[\\u00b7\\u2013\\u2014\\u2026\\u2192\\u203a]");

function withinEmbedLimits(page: Page) {
  assert.ok(page.title.length <= 256, page.title);
  assert.ok(page.description.length > 0 && page.description.length <= 4096, page.title);
  let total = page.title.length + page.description.length;
  for (const field of page.fields) {
    assert.ok(field.name.length <= 256 && field.value.length > 0 && field.value.length <= 1024, `${page.title}: ${field.name} ${field.value.length}`);
    total += field.name.length + field.value.length;
  }
  assert.ok(total <= 5900, `${page.title}: ${total}`);
  assert.ok(!FANCY.test(JSON.stringify(page)), `${page.title}: fancy punctuation`);
}

test("every supported mod has a guide and nothing else does", () => {
  assert.deepEqual(Object.keys(MOD_GUIDES).sort(), sources.map((s) => s.id).sort());
  for (const source of sources) {
    const guide = MOD_GUIDES[source.id];
    assert.ok(guide.zipFolder || guide.files.filter((f) => f.needed).length === 1, `${source.id} needs exactly one main file`);
    for (const file of guide.files) assert.match(file.folder, /^config(\/|$)/, `${source.id} ${file.name}`);
    assert.ok(isSourceId(source.id));
  }
  assert.ok(!isSourceId("toString") && !isSourceId(undefined) && !isSourceId(""));
});

test("the pages fit in a discord embed", () => {
  withinEmbedLimits(homePage());
  for (const source of sources) withinEmbedLimits(modPage(source.id));
});

test("the mod menu fits in a discord select", () => {
  const choices = modChoices();
  assert.ok(choices.length <= 25);
  for (const choice of choices) {
    assert.ok(choice.label.length <= 100 && choice.description.length <= 100, choice.id);
    assert.equal(choice.description, mainFile(choice.id));
  }
});

test("a mod page names every file, where it is and what it carries", () => {
  const page = modPage("skyblocker");
  const files = page.fields.find((f) => f.name === "2. Grab these files")!.value;
  assert.match(files, /`skyblocker\.json` in `config` \*\*\(needed\)\*\*: settings/);
  assert.match(files, /`hud_widgets\.json` in `config\/skyblocker`: HUD positions/);
  assert.match(page.fields[0].value, /Open Pack Folder/);
  assert.match(page.fields.find((f) => f.name === "3. Upload")!.value, /window size/);
  assert.ok(!modPage("sbo").fields.find((f) => f.name === "3. Upload")!.value.includes("window size"));

  const zipped = modPage("firmament").fields.find((f) => f.name === "2. Zip this folder")!.value;
  assert.match(zipped, /Zip the whole `firmament` folder inside `config`/);
});

test("the files a guide lists are the files its source reads", () => {
  const samples: Record<string, [string, unknown][]> = {
    odin: [["config/odin/odin-config.json", [{ name: "Dungeon Map", enabled: true, settings: {} }]]],
    noamm: [["config/NoammAddons/commandShortcuts.json", { ga: "warp garden" }]],
    skyblocker: [
      ["config/skyblocker.json", { version: 12, uiAndVisuals: {}, dungeons: {} }],
      ["config/skyblocker/shortcuts.json", { commands: { "/ga": "/warp garden" }, commandArgs: {}, keyBindings: {} }],
    ],
  };
  for (const [id, files] of Object.entries(samples)) {
    const source = sources.find((s) => s.id === id)!;
    for (const [path, json] of files) {
      const listed = MOD_GUIDES[source.id].files.some((f) => path === `${f.folder}/${f.name}`);
      assert.ok(listed, `${path} is not in the ${id} guide`);
      assert.doesNotThrow(() => convertWith(source, { [path]: json }), path);
    }
  }
});

test("missing files are only reported for mods that were uploaded", () => {
  const feesh = sources.find((s) => s.id === "feesh")!;
  const sbo = sources.find((s) => s.id === "sbo")!;
  assert.deepEqual(missingFiles([]), []);
  assert.deepEqual(missingFiles([{ path: "a.json", refused: "that file is not json" }]), []);
  const lines = missingFiles([
    { path: "config/feesh/config.jsonc", source: feesh },
    { path: "pack.zip/sbo/config.jsonc", source: sbo },
    { path: "OverlayData.json", source: sbo },
  ]);
  assert.deepEqual(lines, ["**Feesh**: `overlayCoordsData.json` (HUD positions), `data.json` (how each tracker is shown)"]);
});
