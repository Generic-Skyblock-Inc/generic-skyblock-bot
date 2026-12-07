import { test } from "node:test";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { convertRemoteFiles } from "./remote.js";
import { mainFile } from "./guide.js";
import { buildReply, type Reply } from "./reply.js";
import { convertUploads } from "./run.js";
import { DEFAULT_WINDOW } from "./screen.js";
import { sources } from "./sources/index.js";

const bytes = (value: unknown) => new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));
const FANCY = new RegExp("[\\u00b7\\u2013\\u2014\\u2026\\u2192\\u203a]");

function withinDiscordLimits(reply: Reply) {
  assert.ok(reply.content.length <= 2000, `content ${reply.content.length}`);
  for (const embed of reply.embeds) {
    let total = embed.title.length + embed.description.length;
    for (const field of embed.fields) {
      assert.ok(field.name.length <= 256 && field.value.length > 0 && field.value.length <= 1024, field.name);
      total += field.name.length + field.value.length;
    }
    assert.ok(total <= 6000, `embed ${total}`);
    assert.ok(embed.fields.length <= 25);
  }
  assert.ok(reply.files.length <= 10);
  assert.ok(!FANCY.test(reply.content + JSON.stringify(reply.embeds)), "fancy punctuation in the reply");
}

test("a small conversion puts the share code in the message", async () => {
  const outcome = await convertUploads([{ name: "odin-config.json", bytes: bytes([{ name: "Dungeon Map", enabled: true, settings: {} }]) }]);
  const reply = buildReply(outcome, DEFAULT_WINDOW);
  withinDiscordLimits(reply);
  const code = reply.content.match(/GSM1:[A-Za-z0-9+/=]+/)![0];
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(code.slice(5), "base64")).toString()), { v: 1, config: { dungeon_map: { enabled: true } } });
  assert.deepEqual(reply.files.map((f) => f.name), ["config.json"]);
  assert.match(reply.content, /odin-config\.json\*\*: Odin/);
});

test("a large conversion moves the share code to a file and stays inside the limits", async () => {
  const modules = Array.from({ length: 400 }, (_, i) => ({ name: `Made Up Module ${i} ${"x".repeat(60)}`, enabled: true, settings: { "Some Switch": true } }));
  const real = [
    { name: "Dungeon Map", enabled: true, settings: {} }, { name: "Puzzle Solvers", enabled: true, settings: { "Water Board Solver": true } },
    { name: "Terminal Solver", enabled: true, settings: {} }, { name: "Leap Menu", enabled: true, settings: {} },
  ];
  const outcome = await convertUploads([{ name: "odin-config.json", bytes: bytes([...real, ...modules]) }]);
  outcome.shareCode = "GSM1:" + "A".repeat(3000);
  const reply = buildReply(outcome, DEFAULT_WINDOW);
  withinDiscordLimits(reply);
  assert.deepEqual(reply.files.map((f) => f.name), ["gsm-share-code.txt", "config.json"]);
  assert.match(reply.embeds[0].fields.at(-1)!.value, /and \d+ more/);
});

test("nothing recognised lists where the files are", async () => {
  const reply = buildReply(await convertUploads([{ name: "a.json", bytes: bytes({ foo: 1 }) }]), DEFAULT_WINDOW);
  withinDiscordLimits(reply);
  assert.match(reply.content, /a\.json\*\*: skipped, couldn't tell/);
  assert.match(reply.content, /Nothing to convert/);
  assert.equal(reply.files.length, 0);
  for (const source of sources) assert.ok(reply.content.includes(mainFile(source.id)), source.id);
  assert.match(reply.content, /`\/convert` with no file/);
});

test("carried over setups and the assumed window are mentioned", async () => {
  const outcome = await convertUploads([
    { name: "skyblocker.json", bytes: bytes({ version: 12, uiAndVisuals: {}, dungeons: {} }) },
    { name: "shortcuts.json", bytes: bytes({ commands: { "/ga": "/warp garden" }, commandArgs: {}, keyBindings: { "key.keyboard.f": "/pets" } }) },
  ]);
  outcome.result!.screenUsed = true;
  const reply = buildReply(outcome, { width: 2560, height: 1440, guiScale: 3 });
  withinDiscordLimits(reply);
  assert.match(reply.content, /1 shortcut, 1 hotkey\./);
  assert.match(reply.content, /2560x1440 at gui scale 3/);
});

test("files that cannot be fetched are reported and the rest still converts", async () => {
  const files = [
    { name: "odin-config.json", size: 10, url: "ok" },
    { name: "gone.json", size: 10, url: "missing" },
    { name: "giant.zip", size: 50_000_000, url: "ok" },
  ];
  const reply = await convertRemoteFiles(files, DEFAULT_WINDOW, {}, async (file) => {
    if (file.url === "missing") throw new Error("http 404");
    return bytes([{ name: "Dungeon Map", enabled: false, settings: {} }]);
  });
  withinDiscordLimits(reply);
  assert.match(reply.content, /gone\.json\*\*: skipped, could not read it \(http 404\)/);
  assert.match(reply.content, /giant\.zip\*\*: skipped, too big/);
  assert.match(reply.content, /GSM1:/);
});

test("the steps match where the share code ended up", async () => {
  const outcome = await convertUploads([{ name: "odin-config.json", bytes: bytes([{ name: "Dungeon Map", enabled: true, settings: {} }]) }]);
  const inline = buildReply(outcome, DEFAULT_WINDOW);
  assert.match(inline.embeds[0].description, /1\. Copy the share code above/);
  assert.match(inline.embeds[0].description, /`\/gsm config paste`/);
  assert.match(inline.embeds[0].description, /`\/gsm config undo`/);
  const inFile = buildReply({ ...outcome, shareCode: "GSM1:" + "A".repeat(3000) }, DEFAULT_WINDOW);
  assert.match(inFile.embeds[0].description, /1\. Open `gsm-share-code\.txt`/);
  withinDiscordLimits(inFile);
});

test("files the guide lists but the upload lacked are pointed out", async () => {
  const outcome = await convertUploads([{ name: "skyblocker.json", bytes: bytes({ version: 12, uiAndVisuals: {}, dungeons: {} }) }]);
  const reply = buildReply(outcome, DEFAULT_WINDOW);
  withinDiscordLimits(reply);
  const field = reply.embeds[0].fields.find((f) => f.name === "Not in Your Upload")!;
  assert.match(field.value, /\*\*Skyblocker\*\*: `hud_widgets\.json` \(HUD positions\), `shortcuts\.json`/);
  assert.ok(!field.value.includes("`skyblocker.json`"));

  const complete = await convertUploads([{ name: "odin-config.json", bytes: bytes([{ name: "Dungeon Map", enabled: true, settings: {} }]) }]);
  assert.equal(buildReply(complete, DEFAULT_WINDOW).embeds[0].fields.find((f) => f.name === "Not in Your Upload"), undefined);
});

test("a window that cannot be read is said so and the default is used", async () => {
  const outcome = await convertUploads([{ name: "odin-config.json", bytes: bytes([{ name: "Dungeon Map", enabled: true, settings: {} }]) }]);
  const reply = buildReply(outcome, DEFAULT_WINDOW, { unreadableWindow: "big `screen`" });
  withinDiscordLimits(reply);
  assert.match(reply.content, /Couldn't read the window size `big 'screen'`/);
  assert.match(reply.content, /Used 1920x1080 with GUI scale 2/);
});
