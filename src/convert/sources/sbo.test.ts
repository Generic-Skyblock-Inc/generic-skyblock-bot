import { test } from "node:test";
import assert from "node:assert/strict";
import { gsmFeatures, gsmSetting, type Source } from "../engine.js";
import { convertWith } from "../testing.js";
import { sbo } from "./sbo.js";

const CONFIG = "config/sbo/config.jsonc";
const OVERLAYS = "config/sbo/overlayData.json";

const claims = (source: Source, path: string, json: unknown) => source.read({ path, json }) !== undefined;

const config = (categories: Record<string, Record<string, unknown>>) => ({ "rconfig:version": 2, ...categories });

const overlays = (positions: Record<string, { x: number; y: number; scale?: number }>) => ({ overlays: positions });

const at = (x: number, y: number, scale = 1) => ({ x, y, scale });

const OPAQUE_GREEN = 0xff55ff55 | 0;
const OPAQUE_PURPLE = 0xff9933cc | 0;

test("sbo: every rule points at a gsm feature or setting", () => {
  const bad: string[] = [];
  for (const rule of sbo.rules) {
    const [featureId, settingId] = rule.to.split(".", 2);
    const feature = gsmFeatures.get(featureId);
    if (!feature) bad.push(`${rule.from} to ${rule.to}: no feature`);
    else if (!settingId && !feature.toggleable) bad.push(`${rule.from} to ${rule.to}: feature cannot be switched`);
    else if (settingId && !gsmSetting(rule.to)) bad.push(`${rule.from} to ${rule.to}: no setting`);
    else if (settingId && gsmSetting(rule.to)?.local) bad.push(`${rule.from} to ${rule.to}: local setting`);
  }
  assert.deepEqual(bad, []);
  assert.ok(sbo.label && sbo.where);
});

test("sbo: its files are claimed", () => {
  assert.ok(claims(sbo, CONFIG, config({ General: { bobberOverlay: false } })));
  assert.ok(claims(sbo, "minecraft\\config\\SBO\\config.jsonc", config({})));
  assert.ok(claims(sbo, "config.jsonc", config({ Burrows: { spadeGuess: true } })));
  assert.ok(claims(sbo, "config.jsonc", config({ "Party Commands": { dianaPartyCommands: true } })));
  assert.ok(claims(sbo, "config.jsonc", { "rconfig:version": 0, Diana: { dianaBurrowGuess: true, mobTracker: "OFF" } }));
  assert.ok(claims(sbo, OVERLAYS, overlays({})));
  assert.ok(claims(sbo, "overlayData.json", overlays({ "Diana Mobs": at(10, 10), pickuplog: at(5, 5) })));
  assert.ok(claims(sbo, "config/sbo/SboData.json", { resetVersion: "0.1.3", mobsSinceInq: 12, inqsSinceChim: 3 }));
  assert.ok(claims(sbo, "SboData.json", { resetVersion: "0.1.3", mobsSinceInq: 12, inqsSinceChim: 3 }));
  assert.ok(claims(sbo, "config/sbo/dianaTrackerTotal.json", { items: {}, mobs: {} }));
});

test("sbo: other mods' files are left alone", () => {
  const feeshConfig = { "rconfig:version": 1, General: { soundMode: "NORMAL" }, Alerts: { alertOnRareSeaCreatures: true } };
  assert.ok(!claims(sbo, "config/feesh/config.jsonc", feeshConfig));
  assert.ok(!claims(sbo, "config.jsonc", feeshConfig));
  assert.ok(!claims(sbo, "config/feesh/overlayCoordsData.json", { seaCreaturesTracker: { x: 10, y: 10, scale: 1, alignment: "LEFT" } }));
  assert.ok(!claims(sbo, "config/feesh/overlayCoordsData.json", {}));
  assert.ok(!claims(sbo, "config/feesh/data.json", { isWelcomeMessageShown: true, lastChangelogShown: "1.20.0", seaCreatures: {} }));
  assert.ok(!claims(sbo, "config/othermod/config.jsonc", { "rconfig:version": 1, General: { bobberOverlay: true } }));
  assert.ok(!claims(sbo, "config.jsonc", { Burrows: { spadeGuess: true } }));
  assert.ok(!claims(sbo, "overlayData.json", overlays({ someHud: at(1, 2) })));
  assert.ok(!claims(sbo, "overlayData.json", { overlays: { pickuplog: at(5, 5) }, version: 3 }));
  assert.ok(!claims(sbo, "dianaTrackerTotal.json", { items: {}, mobs: {} }));
  assert.ok(!claims(sbo, CONFIG, [1, 2]));
});

test("sbo: diana settings convert", () => {
  const result = convertWith(sbo, { [CONFIG]: config({
    Burrows: {
      "sbo:disabledSubs": [],
      spadeGuess: true,
      arrowGuess: false,
      closeBurrowDetection: true,
      showTitleWhenChainEnds: false,
      muteBuggedSpadeSounds: true,
    },
    Waypoints: {
      showBeaconBeam: false,
      ClosestGuessColor: OPAQUE_PURPLE,
      StartColor: OPAQUE_GREEN,
      MobColor: 0x00ff5555,
      TreasureColor: 0xffffaa00 | 0,
      patcherWaypoints: true,
      OtherWaypointColor: 0xff00aaff | 0,
    },
    Warps: { allowedWarps: ["wizard", "da", "castle"] },
    "Rare Mobs": {
      shareRareMob: true,
      ShareMobs: ["inq", "king"],
      receiveRareMob: false,
      ReceiveMobs: ["inq", "manticore", "king", "sphinx"],
      HighlightRareMobs: true,
      sphinxSolver: true,
    },
    Trackers: { lootTracker: "event", mobTracker: "off" },
  }) });
  assert.deepEqual(result.config.diana, {
    arrow_guess: false,
    beacon: false,
    burrow_waypoints: true,
    guess_color: OPAQUE_PURPLE,
    highlight_inquisitor: true,
    mob_color: 0xffff5555 | 0,
    party_mob_waypoints: false,
    received_mob_types: ["Minos Inquisitor", "Manticore", "King Minos", "Sphinx"],
    share_inquisitor_coords: true,
    shared_mob_types: ["Minos Inquisitor", "King Minos"],
    show_loot: true,
    spade_guess: true,
    sphinx_answer: true,
    start_color: OPAQUE_GREEN,
    treasure_color: 0xffffaa00 | 0,
    use_spade_reminder: false,
    warps: ["hub", "wizard", "da", "castle"],
  });
  assert.deepEqual(result.config.waypoints, { enabled: true, beacon: false, color: 0xff00aaff | 0, read_chat: true });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.unmapped.map((u) => u.path), ["muteBuggedSpadeSounds"]);
  assert.deepEqual(result.setups, {});
});

test("sbo: overlays, hidden messages and keys convert", () => {
  const result = convertWith(sbo, { [CONFIG]: config({
    General: { bobberOverlay: true, legionOverlay: false, pickuplogOverlay: true, hideMessages: ["diana", "sacks"], fastAotv: false },
    Keybinds: {
      guessWarpKey: "key.keyboard.g",
      sendCoordsKey: "key.mouse.4",
      sphinxSolverKey: "key.keyboard.unknown",
      loadoutKeybinds: true,
      loadoutNextPageKey: "key.keyboard.right",
      loadoutPreviousPageKey: "key.keyboard.left",
      loadout1: "key.keyboard.1",
      loadout11: "key.keyboard.minus",
      loadout12: "key.keyboard.unknown",
    },
  }) });
  const c = result.config;
  assert.deepEqual(c.fishing_extras, { enabled: true });
  assert.deepEqual(c.item_pickup_log, { enabled: true });
  assert.deepEqual(c.chat_filter, { enabled: true, hide: ["Ability cooldowns", "warping", "blocks in the way", "sack changes"] });
  assert.deepEqual(c.diana, { warp_key: "key.keyboard.g" });
  assert.deepEqual(c.shortcuts, { key_send_coords: "key.mouse.4" });
  assert.deepEqual(c.wardrobe_keybinds, {
    enabled: true, equip_1: "key.keyboard.1", equip_11: "key.keyboard.minus", equip_12: "",
    next_page: "key.keyboard.right", previous_page: "key.keyboard.left",
  });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.unmapped, []);
});

test("sbo: switched off subs count as off", () => {
  const result = convertWith(sbo, { [CONFIG]: config({
    Burrows: { "sbo:disabledSubs": ["Burrow Detection", "Chains"], spadeGuess: true, arrowGuess: true, showTitleWhenChainEnds: true },
    "Rare Mobs": { "sbo:disabledSubs": ["Sharing"], shareRareMob: true, receiveRareMob: true, sphinxSolver: true },
    General: { "sbo:disabledSubs": ["Overlays"], bobberOverlay: true, hideMessages: [] },
    Keybinds: {
      "sbo:disabledSubs": ["Diana", "Loadouts"],
      guessWarpKey: "key.keyboard.g",
      sendCoordsKey: "key.keyboard.c",
      loadoutKeybinds: true,
      loadout1: "key.keyboard.q",
    },
  }) });
  const c = result.config;
  assert.deepEqual(c.diana, {
    arrow_guess: false, party_mob_waypoints: false, share_inquisitor_coords: false, spade_guess: false, sphinx_answer: true,
    use_spade_reminder: true,
  });
  assert.deepEqual(c.fishing_extras, { enabled: false });
  assert.deepEqual(c.chat_filter, { enabled: false });
  assert.equal(c.shortcuts, undefined);
  assert.equal(c.wardrobe_keybinds, undefined);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.unmapped, []);
});

test("sbo: the old layout converts like the new one", () => {
  const result = convertWith(sbo, { [CONFIG]: {
    "rconfig:version": 0,
    General: { bobberOverlay: false, patcherWaypoints: false },
    Diana: {
      dianaBurrowGuess: true,
      dianaBurrowDetect: false,
      allowedWarps: ["WIZARD", "DA"],
      mobTracker: "TOTAL",
      lootTracker: "OFF",
      shareRareMob: true,
      ShareMobs: ["INQ", "SPHINX"],
      ReceiveMobs: ["MANTICORE", "OTHER"],
    },
    Customization: { guessColor: 0xff00f6ff | 0, StartColor: OPAQUE_GREEN },
    QOL: { pickuplogOverlay: true, dianaMessageHider: true, hideAutoPetMSG: true, hideImplosionMSG: false, hideSacksMSG: false },
  } });
  const c = result.config;
  assert.deepEqual(c.diana, {
    burrow_waypoints: false,
    guess_color: 0xff00f6ff | 0,
    received_mob_types: ["Manticore"],
    share_inquisitor_coords: true,
    shared_mob_types: ["Minos Inquisitor", "Sphinx"],
    show_loot: false,
    spade_guess: true,
    start_color: OPAQUE_GREEN,
    warps: ["hub", "wizard", "da"],
  });
  assert.deepEqual(c.chat_filter, { enabled: true, hide: ["Ability cooldowns", "warping", "blocks in the way", "Autopet"] });
  assert.deepEqual(c.waypoints, { enabled: false, read_chat: false });
  assert.deepEqual(c.item_pickup_log, { enabled: true });
  assert.deepEqual(c.fishing_extras, { enabled: false });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.unmapped, []);
});

test("sbo: overlay positions carry over, defaults are skipped", () => {
  const result = convertWith(sbo, {
    [CONFIG]: config({ Trackers: { lootTracker: "session", mobTracker: "off" } }),
    [OVERLAYS]: overlays({
      pickuplog: at(120, 300, 1.5),
      bobberOverlay: at(10, 10),
      legionOverlay: at(200, 20),
      "Diana Loot": at(640, 48, 0.8),
      "Diana Mobs": at(30, 90),
      noShuriken: at(400, 200, 3),
    }),
  });
  assert.deepEqual(result.config.item_pickup_log, { hud: { x: 120, y: 300, scale: 1.5 } });
  assert.equal(result.config.fishing_extras, undefined);
  assert.deepEqual(result.config.diana, { diana_hud: { x: 640, y: 48, scale: 0.8 }, show_loot: true });
  assert.equal(result.screenUsed, false);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.setups, {});
});

test("sbo: the mob tracker position wins and a hidden tracker has none", () => {
  const positions = overlays({ pickuplog: at(5, 5), bobberOverlay: at(44, 66), "Diana Loot": at(640, 48), "Diana Mobs": at(30, 90) });
  const trackers = (lootTracker: string, mobTracker: string) =>
    convertWith(sbo, { [CONFIG]: config({ Trackers: { lootTracker, mobTracker } }), [OVERLAYS]: positions }).config;
  assert.deepEqual(trackers("total", "event").diana, { diana_hud: { x: 30, y: 90 }, show_loot: true });
  assert.deepEqual(trackers("off", "event").diana, { diana_hud: { x: 30, y: 90 }, show_loot: false });
  const hidden = trackers("off", "off");
  assert.equal(hidden.diana, undefined);
  assert.equal(hidden.item_pickup_log, undefined);
  assert.deepEqual(hidden.fishing_extras, { bobbin_hud: { x: 44, y: 66 } });
  assert.equal(convertWith(sbo, { [OVERLAYS]: positions }).config.diana, undefined);
});
