import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SCREEN, readFiles } from "../engine.js";
import { convertWith } from "../testing.js";
import { skyblocker } from "./skyblocker.js";

const MAIN = "config/skyblocker.json";
const WIDGETS = "config/skyblocker/hud_widgets.json";
const SHORTCUTS = "config/skyblocker/shortcuts.json";
const WAYPOINTS = "config/skyblocker/waypoints.json";
const CHAT_RULES = "config/skyblocker/chat_rules.json";
const STATUS_BARS = "config/skyblocker/status_bars.json";

const main = (sections: Record<string, unknown> = {}) => ({ version: 13, uiAndVisuals: {}, ...sections });
const claims = (path: string, json: unknown) => skyblocker.read({ path, json }) !== undefined;
const unmappedPaths = (result: ReturnType<typeof convertWith>) => result.unmapped.map((u) => u.path);

type Corner = { v: string; h: string };
const corner = (v: string, h: string): Corner => ({ v, h });
const TOP_LEFT = corner("TOP", "LEFT");

const placed = (x: number, y: number, own: Corner = TOP_LEFT, from: Corner = own, options: Record<string, unknown> = {}, parent?: string) => ({
  config: options,
  position: { ...(parent ? { parent } : {}), parent_anchor: from, this_anchor: own, relative_x: x, relative_y: y },
});
const hudLayers = (locations: Record<string, Record<string, unknown>>, tab: Record<string, Record<string, unknown>> = {}) => ({
  version: 13,
  configs: Object.fromEntries([...new Set([...Object.keys(locations), ...Object.keys(tab)])].map((location) => [
    location, { hud: { widgets: locations[location] ?? {} }, tab: { widgets: tab[location] ?? {} }, secondary_tab: { widgets: {} } },
  ])),
});
const legacy = (x: number, y: number, layer: string, parent = "screen", own: Corner = TOP_LEFT, from: Corner = own) => ({
  relative_x: x, relative_y: y, layer, parent, parent_anchor: from, this_anchor: own,
});

test("skyblocker: the dungeon map keeps its size on screen", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({
    dungeons: {
      dungeonMap: { mapX: 4, mapY: 16, mapScaling: 1 },
      dungeonScore: { scoreX: 32, scoreY: 148, scoreScaling: 1.5 },
    },
  }) });
  assert.deepEqual(result.config.dungeon_map.map_hud, { x: 4, y: 16, scale: 0.94 });
  assert.deepEqual(result.config.dungeon_score.position, { x: 32, y: 148, scale: 1.5 });

  const bigger = convertWith(skyblocker, { [MAIN]: main({ dungeons: { dungeonMap: { mapX: 0, mapY: 0, mapScaling: 1.7 } } }) });
  assert.deepEqual(bigger.config.dungeon_map.map_hud, { scale: 1.6 });
});

test("skyblocker: the ads filter maps to public chat spam, not watchdog", () => {
  const hiding = convertWith(skyblocker, { [MAIN]: main({ chat: { hideAbility: "PASS", hideAds: "FILTER" } }) });
  assert.deepEqual(hiding.config.chat_filter, { enabled: true, built_in: ["Trade ads", "Lowballing"], built_in_hub_only: false, hide: [] });

  const passing = convertWith(skyblocker, { [MAIN]: main({ chat: { hideAbility: "FILTER", hideAds: "PASS" } }) });
  assert.deepEqual(passing.config.chat_filter, { enabled: true, built_in: [], hide: ["Ability cooldowns"] });
});

test("skyblocker: the map shown after a run is not the score strip", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({ dungeons: { dungeonMap: { enableMap: true, showScoreMap: true, showSelfHead: true, fancyMap: false } } }) });
  assert.deepEqual(result.config.dungeon_map, { enabled: true, player_heads: false });
  assert.ok(unmappedPaths(result).includes("dungeons.dungeonMap.showScoreMap"));
});

test("skyblocker: the superpairs solver turns on both gsm superpairs helpers", () => {
  const on = convertWith(skyblocker, { [MAIN]: main({ helpers: { experiments: { enableSuperpairsSolver: true } } }) });
  assert.deepEqual(on.config.experiment_solvers, { enabled: true, superpairs_highlights: true, superpairs_items: true });
  const off = convertWith(skyblocker, { [MAIN]: main({ helpers: { experiments: { enableSuperpairsSolver: false } } }) });
  assert.deepEqual(off.config.experiment_solvers, { enabled: false, superpairs_highlights: false, superpairs_items: false });
});

test("skyblocker: the route line is not a beacon, the waypoint style is", () => {
  const boxes = convertWith(skyblocker, { [MAIN]: main({
    uiAndVisuals: { waypoints: { enableWaypoints: true, renderLine: true, waypointType: "OUTLINED_HIGHLIGHT", waypointActivationRadius: 2.5 } },
  }) });
  assert.deepEqual(boxes.config.waypoints, { enabled: true, beacon: false, route_reach: 2.5 });
  assert.ok(unmappedPaths(boxes).includes("uiAndVisuals.waypoints.renderLine"));

  const beams = convertWith(skyblocker, { [MAIN]: main({ uiAndVisuals: { waypoints: { renderLine: false, waypointType: "WAYPOINT" } } }) });
  assert.deepEqual(beams.config.waypoints, { beacon: true });
});

test("skyblocker: hud widgets carry over from the current widget file", () => {
  const bottomRight = corner("BOTTOM", "RIGHT");
  const centerLeft = corner("CENTER", "LEFT");
  const centerRight = corner("CENTER", "RIGHT");
  const result = convertWith(skyblocker, {
    [MAIN]: main({
      uiAndVisuals: { tabHud: { tabHudScale: 50 }, itemPickup: { enabled: true } },
      mining: { crystalsHud: { mapScaling: 2 } },
      otherLocations: { end: { hudEnabled: true } },
    }),
    [WIDGETS]: hudLayers({
      hub: {
        hud_slayer: placed(8, 200),
        hud_end: placed(40, 40),
        hud_farming: placed(1, 1),
        hud_fishing: placed(-100, -50, TOP_LEFT, bottomRight, { creature_counter: false }),
      },
      combat_3: { hud_slayer: placed(8, 190) },
      foraging_1: { hud_slayer: placed(8, 190) },
      crystal_hollows: { commissions: placed(10, 20), hud_crystals: placed(30, 40), powder_mining_tracker: placed(5, 5) },
      mineshaft: { commissions: placed(30, 40) },
      foraging_2: {
        sweep_details: placed(12, 14, bottomRight),
        hud_treeprogress: placed(0, 4, TOP_LEFT, corner("BOTTOM", "LEFT"), {}, "sweep_details"),
        hud_lasso: placed(20, 30, TOP_LEFT, TOP_LEFT, {}, "a_widget_that_is_gone"),
      },
      dungeon: {
        dungeon_splits: placed(5, 0, centerLeft),
        terminal_hud: { config: {} },
        dungeon_deaths: placed(-20, 0, centerRight, centerRight, { scale: 2 }),
      },
    }, { hub: { commissions: placed(70, 70) } }),
  });
  const c = result.config;

  assert.deepEqual(c.slayer_tracker.slayer, { x: 4, y: 95, scale: 0.5 });
  assert.deepEqual(c.barn_timer, { enabled: false, timer: { x: 910, y: 515, scale: 0.5 } });
  assert.deepEqual(c.bobber_timer, { enabled: true, bobber_timer: true });
  assert.deepEqual(c.commission_waypoints, { enabled: true, commissions: { x: 5, y: 10, scale: 0.5 }, show_commissions: true });
  assert.deepEqual(c.crystal_hollows, { crystals_map: { x: 15, y: 20, scale: 0.97 } });
  assert.deepEqual(c.powder_session, { enabled: true });
  assert.deepEqual(c.tree_progress, {
    sweep_details: true, sweep_details_hud: { x: 6, y: 7, scale: 0.5, anchor: "BOTTOM_RIGHT" }, tree_progress: true,
  });
  assert.deepEqual(c.lasso_timer, { enabled: true, lasso_hud: { x: 10, y: 15, scale: 0.5 } });
  assert.deepEqual(c.run_splits, { enabled: true });
  assert.equal(c.terminal_progress, undefined);
  assert.deepEqual(c.dungeon_teammates, { death_counter: true, death_hud: { x: -10, anchor: "CENTER_RIGHT" } });
  assert.deepEqual(c.zealots_and_nodes, { enabled: false, protector_tracker: false, zealot_counter: false });
  assert.deepEqual(c.item_pickup_log, { enabled: false });
  assert.deepEqual(result.problems, []);
  assert.ok(result.screenUsed);
  assert.ok(unmappedPaths(result).includes("hudWidgets.hud_farming.shown"));
});

test("skyblocker: a widget anchored to its own screen corner needs no screen size", () => {
  const result = convertWith(skyblocker, {
    [MAIN]: main(),
    [WIDGETS]: hudLayers({
      combat_3: { hud_end: placed(-8, 8, corner("TOP", "RIGHT"), corner("TOP", "RIGHT"), { zealot_kills: false }) },
      crystal_hollows: { hud_crystals: placed(-5, -5, corner("TOP", "RIGHT")) },
    }),
  });
  assert.deepEqual(result.config.zealots_and_nodes, {
    enabled: true, end_hud: { x: -8, y: 8, anchor: "TOP_RIGHT" }, protector_tracker: true, zealot_counter: false,
  });
  assert.equal(result.config.crystal_hollows, undefined);
  assert.ok(!result.screenUsed);
});

test("skyblocker: hud widgets carry over from the old widget file", () => {
  const result = convertWith(skyblocker, {
    [MAIN]: main({
      version: 8,
      uiAndVisuals: { itemPickup: { enabled: true } },
      hunting: { lassoHud: { enabled: true } },
      dungeons: { dungeonSplits: false },
      otherLocations: { end: { hudEnabled: true, zealotKillsEnabled: false, protectorLocationEnabled: true } },
    }),
    [WIDGETS]: { positions: {
      hub: {
        hud_slayer: legacy(8, 200, "HUD"),
        "Item Pickup": legacy(50, 60, "DEFAULT"),
        commissions: legacy(9, 9, "DEFAULT"),
        hud_end: legacy(1, 1, "MAIN_TAB"),
      },
      foraging_2: { sweepDetails: legacy(12, 14, "HUD"), "Lasso HUD": legacy(0, 4, "HUD", "sweepDetails") },
      dungeon: { "Dungeon Splits": legacy(70, 80, "HUD") },
    } },
  });
  const c = result.config;
  assert.deepEqual(c.slayer_tracker, { slayer: { x: 8, y: 200 } });
  assert.deepEqual(c.item_pickup_log, { enabled: true, hud: { x: 50, y: 60 } });
  assert.equal(c.commission_waypoints, undefined);
  assert.deepEqual(c.tree_progress, { sweep_details_hud: { x: 12, y: 14 } });
  assert.deepEqual(c.lasso_timer, { enabled: true });
  assert.deepEqual(c.run_splits, { enabled: false, hud: { x: 70, y: 80 } });
  assert.deepEqual(c.zealots_and_nodes, { enabled: true, protector_tracker: true, zealot_counter: false });
  assert.deepEqual(result.problems, []);
  assert.ok(!result.screenUsed);
});

test("skyblocker: only its own widget file shapes are read", () => {
  assert.ok(claims(WIDGETS, { configs: {} }));
  assert.ok(claims(WIDGETS, { positions: {} }));
  assert.ok(!claims(WIDGETS, { widgets: {} }));
  assert.ok(!claims(WIDGETS, []));
  assert.ok(!claims("config/other/layout.json", { configs: {} }));
});

test("skyblocker: quick nav buttons become gsm button text", () => {
  const button = (item: string, clickEvent: string, render = true) => ({ render, itemData: { item, count: 1, components: "[]" }, uiTitle: ".*", clickEvent });
  const result = convertWith(skyblocker, { [MAIN]: main({ quickNav: {
    enableQuickNav: true,
    button1: button("minecraft:diamond_sword", "/skills"),
    button2: button("minecraft:bone", "/pets", false),
    button3: button("minecraft:player_head", "/warp hub"),
    button4: button("minecraft:paper", "hello there"),
  } }) });
  assert.deepEqual(result.config.quick_nav, {
    enabled: true, button_1: "diamond_sword /skills", button_2: "", button_3: "player_head /warp hub", button_4: "",
  });
});

test("skyblocker: the accessory helper needs both of its switches", () => {
  const both = convertWith(skyblocker, { [MAIN]: main({
    helpers: { enableAccessoriesHelperWidget: true }, general: { itemTooltip: { enableAccessoriesHelper: true } },
  }) });
  assert.deepEqual(both.config.accessory_helper, { enabled: true });
  const one = convertWith(skyblocker, { [MAIN]: main({
    helpers: { enableAccessoriesHelperWidget: true }, general: { itemTooltip: { enableAccessoriesHelper: false } },
  }) });
  assert.deepEqual(one.config.accessory_helper, { enabled: false });
});

test("skyblocker: health numbers stay unless both are removed from the name", () => {
  const healthBars = (removeHealthFromName: boolean, removeMaxHealthFromName: boolean) =>
    convertWith(skyblocker, { [MAIN]: main({ uiAndVisuals: { healthBars: { removeHealthFromName, removeMaxHealthFromName } } }) })
      .config.mob_health_bars;
  assert.deepEqual(healthBars(true, true), { keep_numbers: false });
  assert.deepEqual(healthBars(true, false), { keep_numbers: true });
  assert.deepEqual(healthBars(false, false), { keep_numbers: true });
});

test("skyblocker: terminal hud filters are left alone, goldor waypoints carry over", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({ dungeons: {
    terminalHud: { enableTerminalHud: true, showTerminals: true, showDevice: false },
    goldor: { enableGoldorWaypoints: true },
  } }) });
  assert.deepEqual(result.config.terminal_progress, { enabled: true, inactive_waypoints: true });
});

test("skyblocker: slayer fight helpers carry over", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({ slayers: {
    highlightBosses: "GLOW", highlightMinis: "OFF", highlightColor: -47104, miniBossSpawnAlert: true,
    endermanSlayer: { lazerTimer: true, enableYangGlyphsNotification: true, highlightBeacons: true, highlightNukekubiHeads: true },
    blazeSlayer: { attunementHighlights: true, firePillarCountdown: "SOUND_AND_VISUAL" },
    vampireSlayer: {
      enableHolyIceIndicator: true, holyIceIndicatorTickDelay: 5, enableEffigyWaypoints: false, enableManiaIndicator: true,
      enableHealingMelonIndicator: false, healingMelonHealthThreshold: 4, enableSteakStakeIndicator: true,
    },
  } }) });
  const c = result.config;
  assert.deepEqual(c.slayer_boss_fight, {
    boss_color: -47104, highlight_boss: true, highlight_miniboss: false, miniboss_alert: true, miniboss_color: -47104,
  });
  assert.deepEqual(c.voidgloom_slayer, { lazer_timer: true, voidgloom_helpers: true });
  assert.deepEqual(c.inferno_slayer, { attunement_highlights: true });
  assert.deepEqual(c.riftstalker_slayer, { holy_ice_alert: true, holy_ice_delay: 250 });
  assert.deepEqual(c.stillgore_chateau, {
    enabled: true, effigy_waypoints: false, healing_alert: false, healing_threshold: 4, mania_floor: true,
  });
  assert.deepEqual(result.problems, []);

  const mixed = convertWith(skyblocker, { [MAIN]: main({ slayers: {
    endermanSlayer: { enableYangGlyphsNotification: true, highlightBeacons: false, highlightNukekubiHeads: false },
  } }) });
  assert.equal(mixed.config.voidgloom_slayer, undefined);
});

test("skyblocker: chat rules fill gsm rule and notification slots", () => {
  const rule = (fields: Record<string, unknown>) => ({
    name: "rule", enabled: true, partialMatch: true, regex: false, ignoreCase: true, filter: "", locations: [], hideOriginalMessage: false, ...fields,
  });
  const result = convertWith(skyblocker, { [MAIN]: main(), [CHAT_RULES]: { version: 1, rules: [
    rule({ filter: "[NPC] Bob: hi (again)", hideOriginalMessage: true }),
    rule({ filter: "You earned (\\d+) Coins", regex: true, partialMatch: false, ignoreCase: false, chatMessage: "&aCoins!" }),
    rule({ filter: "rare drop", announcementMessage: { message: "&6DROP", displayDuration: 60 }, customSound: { sound_id: "minecraft:entity.arrow.hit_player" } }),
    rule({ filter: "Wave \\D+", regex: true, announcementMessage: { message: "wave", displayDuration: 60 } }),
    rule({ filter: "never used", enabled: false, hideOriginalMessage: true }),
    rule({ filter: "hub only", locations: ["hub"], hideOriginalMessage: true }),
    rule({ filter: "sold (.+)", regex: true, chatMessage: "sold $1" }),
    rule({ filter: "colored", includeFormatting: true, hideOriginalMessage: true }),
  ] } });
  assert.deepEqual(result.config.chat_rules, {
    enabled: true,
    notify_1_pattern: "rare drop", notify_1_regex: false, notify_1_sound: true, notify_1_title: "&6DROP",
    notify_2_pattern: "(?i)wave \\d+", notify_2_regex: true, notify_2_sound: false, notify_2_title: "wave",
    rule_1_pattern: "(?i)\\[NPC\\] Bob: hi \\(again\\)", rule_1_replacement: "",
    rule_2_pattern: "^(?:You earned (\\d+) Coins)$", rule_2_replacement: "&aCoins!",
  });
  assert.deepEqual(result.problems, []);

  const unused = convertWith(skyblocker, { [MAIN]: main(), [CHAT_RULES]: { rules: [rule({ filter: "x", enabled: false, hideOriginalMessage: true })] } });
  assert.equal(unused.config.chat_rules, undefined);
});

test("skyblocker: only the first three chat rules of each kind fit", () => {
  const hidden = (filter: string) => ({
    name: filter, enabled: true, partialMatch: true, regex: false, ignoreCase: false, filter, locations: [], hideOriginalMessage: true,
  });
  const result = convertWith(skyblocker, { [MAIN]: main(), [CHAT_RULES]: { rules: ["one", "two", "three", "four"].map(hidden) } });
  assert.deepEqual(result.config.chat_rules, {
    enabled: true, rule_1_pattern: "one", rule_1_replacement: "", rule_2_pattern: "two", rule_2_replacement: "",
    rule_3_pattern: "three", rule_3_replacement: "",
  });
});

test("skyblocker: status bars keep which bars are shown", () => {
  const bar = (enabled: boolean) => ({
    colors: [-65536], text_color: -1, anchor: "HOTBAR_TOP", x: 0, y: 0, size: 1, icon_position: "LEFT", text_position: "BAR_CENTER",
    show_max: true, show_overflow: true, enabled,
  });
  const result = convertWith(skyblocker, {
    [MAIN]: main({ uiAndVisuals: { bars: { enableBars: true } } }),
    [STATUS_BARS]: { health: bar(true), intelligence: bar(false), defense: bar(true), experience: bar(false), speed: bar(true), air: bar(false), vitality: bar(true) },
  });
  assert.deepEqual(result.config.status_bars, {
    enabled: true, show_air: false, show_defense: true, show_experience: false, show_health: true, show_mana: false, show_speed: true,
  });
  assert.deepEqual(unmappedPaths(result), ["statusBars.vitality.enabled"]);
  assert.ok(!claims(STATUS_BARS, { health: { enabled: true } }));
});

test("skyblocker: shortcuts become aliases and hotkeys", () => {
  const stored = {
    commands: { "/ga": "/warp garden", "/s": "/skyblock", "hello": "/hub", "/chat": "good morning" },
    commandArgs: { "/v": "/visit" },
    keyBindings: { "key.keyboard.f": "/ld", "key.mouse.4": "/pets", "key.keyboard.left.shift + key.keyboard.g": "/gfs", "key.keyboard.unknown": "/is", "key.keyboard.h": "hi all" },
  };
  const { inputs } = readFiles([skyblocker], [{ path: SHORTCUTS, text: JSON.stringify(stored) }]);
  const portable = skyblocker.portable!(inputs[0].values, { screen: DEFAULT_SCREEN, guiScale: 2 });
  assert.deepEqual(portable.shortcuts, [{ alias: "/ga", command: "/warp garden" }, { alias: "/s", command: "/skyblock" }]);
  assert.deepEqual(portable.hotkeys, [{ key: "key.keyboard.f", command: "/ld" }, { key: "key.mouse.4", command: "/pets" }]);

  const result = convertWith(skyblocker, {
    [MAIN]: main({ general: { shortcuts: { enableShortcuts: true, enableCommandShortcuts: true, enableKeyBindingShortcuts: false } } }),
    [SHORTCUTS]: stored,
  });
  assert.deepEqual(result.config.command_aliases, { enabled: true });
  assert.deepEqual(result.config.command_hotkeys, { enabled: false });
  assert.deepEqual(result.setups.shortcuts, { ga: "warp garden", s: "skyblock" });
  assert.ok(!claims(SHORTCUTS, { commands: {} }));
});

test("skyblocker: waypoint groups keep island, order, color and names", () => {
  const point = (pos: number[], name: unknown, colorComponents: number[], shouldRender = true) => ({ pos, name, colorComponents, alpha: 0.5, shouldRender });
  const stored = [
    {
      name: "route", island: "crystal_hollows", ordered: true, waypoints: [
        point([1, 64, -3], "start", [1, 0, 0]),
        point([4, 70, 9], { text: "mid", extra: [{ text: "dle" }] }, [1, 0, 0]),
        point([7, 80, 2], "hidden", [0, 1, 0], false),
      ],
    },
    { name: "mixed", island: "hub", waypoints: [point([0, 1, 2], "", [1, 0, 0]), point([3, 4, 5], "b", [0, 0, 1])] },
    { name: "off", island: "garden", waypoints: [point([9, 9, 9], "c", [0, 1, 0], false)] },
    { name: "empty", island: "hub", waypoints: [] },
  ];
  const { inputs } = readFiles([skyblocker], [{ path: WAYPOINTS, text: JSON.stringify(stored) }]);
  const portable = skyblocker.portable!(inputs[0].values, { screen: DEFAULT_SCREEN, guiScale: 2 });
  assert.deepEqual(portable.waypointGroups, [
    {
      name: "route", island: "crystal_hollows", ordered: true, enabled: true, color: 0xffff0000 | 0,
      waypoints: [{ x: 1, y: 64, z: -3, name: "start" }, { x: 4, y: 70, z: 9, name: "middle" }],
    },
    { name: "mixed", island: "hub", ordered: false, enabled: true, waypoints: [{ x: 0, y: 1, z: 2 }, { x: 3, y: 4, z: 5, name: "b" }] },
    { name: "off", island: "garden", ordered: false, enabled: false, color: 0xff00ff00 | 0, waypoints: [{ x: 9, y: 9, z: 9, name: "c" }] },
  ]);

  assert.ok(claims(WAYPOINTS, []));
  assert.ok(!claims("config/other/waypoints.json", []));
  assert.ok(!claims(WAYPOINTS, [{ name: "a", island: "hub", waypoints: [{ x: 1, y: 2, z: 3 }] }]));
  assert.ok(!claims("config/skyblocker/custom_secret_waypoints.json", {}));
  assert.ok(claims(CHAT_RULES, { rules: [] }));
  assert.ok(!claims("config/other/chat_rules.json", { rules: [] }));
  assert.ok(!claims(CHAT_RULES, { rules: [{ pattern: "a" }] }));
});

test("skyblocker: settings from before its renames still convert", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({
    version: 7,
    foraging: { galatea: { enableTunerSolver: true } },
    hunting: { huntingMobs: { highlightShellwise: true } },
    mining: { enablePickobulusHelper: true },
    farming: {
      garden: { pestHighlighter: true, vinylHighlighter: false, gardenPlotsWidget: true },
      visitorHelper: { visitorHelper: true, visitorHelperGardenOnly: true },
    },
  }) });
  const c = result.config;
  assert.deepEqual(c.galatea, { tuner_solver: true });
  assert.deepEqual(c.shard_mob_highlights, { highlight_shellwise: true });
  assert.deepEqual(c.pickaxe_ability, { pickobulus_preview: true });
  assert.deepEqual(c.pest_highlighter, { enabled: true, vinyl: false });
  assert.deepEqual(c.plots_widget, { enabled: true });
  assert.deepEqual(c.visitor_shopping_list, { enabled: true, outside_garden: false });
  assert.deepEqual(result.unmapped, []);
});

test("skyblocker: the tab hud only replaces the tab list when skyblocker did", () => {
  const tabHud = (tabHudEnabled: boolean, showVanillaTabByDefault: boolean) =>
    convertWith(skyblocker, { [MAIN]: main({ uiAndVisuals: { tabHud: { tabHudEnabled, showVanillaTabByDefault } } }) }).config.tab_hud;
  assert.deepEqual(tabHud(true, false), { enabled: true, visibility: "While holding Tab" });
  assert.deepEqual(tabHud(true, true), { enabled: false, visibility: "While holding Tab" });
  assert.deepEqual(tabHud(false, false), { enabled: false });
});

test("skyblocker: more switches with a clear gsm match", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({
    general: { itemTooltip: { enableMuseumInfo: true } },
    helpers: { enableDateCalculator: true, jerry: { enableJerryTimer: true }, fishing: { enableFishingHelper: true } },
    mining: { commissionHighlight: true },
    otherLocations: { barn: { solveHungryHiker: true, solveTreasureHunter: false }, end: { waypoint: true } },
    uiAndVisuals: {
      smoothAOTE: { enableEtherTransmission: false, enableWitherImpact: true },
      slotText: { slotTextMode: "PRESS_TO_TOGGLE", textEnabled: { pet_level: true, enchantment_level: false, hotm_perk_level: true } },
    },
    dungeons: { dungeonScore: { enableDungeonScore270Message: false, enableDungeonScore300Message: true } },
  }) });
  const c = result.config;
  assert.deepEqual(c.museum_overlay, { donated_tooltip: true });
  assert.deepEqual(c.tooltip_info, { enabled: true, countdown_ends: true });
  assert.deepEqual(c.mayor, { hidden_jerry_timer: true });
  assert.deepEqual(c.bobber_timer, { enabled: true, bite_title: true });
  assert.deepEqual(c.commission_waypoints, { highlight_done: true });
  assert.deepEqual(c.island_helpers, { enabled: true, hungry_hiker: true, treasure_hunter: false });
  assert.deepEqual(c.zealots_and_nodes, { protector_waypoint: true });
  assert.deepEqual(c.smooth_teleport, { enabled: true });
  assert.deepEqual(c.item_badges, { book_tier: false, pet_level: true });
  assert.deepEqual(c.hotm_helper, { show_levels: true });
  assert.deepEqual(c.dungeon_score, { party_chat: true });
  assert.deepEqual(result.problems, []);
});

const reminder = (enabled: boolean) => ({ enabled, reminderTimes: [60] });

test("skyblocker: event reminders become gsm event popups", () => {
  const { config } = convertWith(skyblocker, { [MAIN]: main({
    eventNotifications: {
      criterion: "SKYBLOCK",
      reminderSound: "PLING",
      events: {
        "Dark Auction": reminder(false),
        "Spooky Festival": reminder(true),
        "Traveling Zoo": reminder(false),
        "Cult of the Fallen Star": reminder(true),
        "Hoppity's Hunt": reminder(true),
      },
    },
  }) });
  assert.equal(config.skyblock_events.enabled, true);
  assert.equal(config.skyblock_events.dark_auction_alert, false);
  assert.deepEqual(config.skyblock_events.other_event_alerts, ["Spooky Festival", "Cult of the Fallen Star", "Hoppity's Hunt"]);
  assert.equal(config.skyblock_events.alert_sound, true);
});

test("skyblocker: reminders switched off as a whole leave gsm event timers off", () => {
  const { config } = convertWith(skyblocker, { [MAIN]: main({
    eventNotifications: { criterion: "NONE", reminderSound: "NONE", events: { "Dark Auction": reminder(true) } },
  }) });
  assert.equal(config.skyblock_events.enabled, false);
  assert.equal(config.skyblock_events.alert_sound, false);
});

test("skyblocker: mimic and prince messages share the gsm party chat switch", () => {
  const messages = (mimic: boolean, prince: boolean) => convertWith(skyblocker, { [MAIN]: main({
    dungeons: { mimicMessage: { sendMimicMessage: mimic }, princeMessage: { sendPrinceMessage: prince } },
  }) }).config.mimic_detector;
  assert.deepEqual(messages(true, false), { enabled: true, party_chat: true });
  assert.deepEqual(messages(false, true), { enabled: true, party_chat: true });
  assert.deepEqual(messages(false, false), { enabled: false, party_chat: false });
});

test("skyblocker: bazaar order icons, cheap bin highlight and nether fog convert", () => {
  const convertedWith = (fancyAuctionHouse: boolean) => convertWith(skyblocker, { [MAIN]: main({
    helpers: { bazaar: { enableBazaarHelper: true } },
    uiAndVisuals: { fancyAuctionHouse: { enabled: fancyAuctionHouse, highlightCheapBIN: true } },
    crimsonIsle: { extendNetherFog: true },
    farming: { greenhouse: { enabled: true, showMutationSlot: false } },
  }) }).config;
  const config = convertedWith(true);
  assert.deepEqual(config.market_overlay, { enabled: true, highlight_ah_deals: true, highlight_orders: true });
  assert.deepEqual(config.no_render, { enabled: true, nether_fog_darkening: true });
  assert.deepEqual(config.greenhouse_helper, { enabled: true, mutation_spots: false });
  assert.deepEqual(convertedWith(false).market_overlay, { enabled: true, highlight_orders: true });
});

test("skyblocker: extra calendar events deduplicate paired names into gsm event popups", () => {
  const { config, problems } = convertWith(skyblocker, { [MAIN]: main({
    eventNotifications: {
      criterion: "SKYBLOCK",
      events: {
        "Bonus Fishing Festival": reminder(true),
        "Bonus Mining Fiesta": reminder(true),
        "Election Booth Opens": reminder(true),
        "Mayor Election": reminder(true),
        "Election Over!": reminder(true),
        "Harvest Feast Begins": reminder(true),
        "Harvest Feast": reminder(false),
        "Hoppity's Hunt Begins": reminder(true),
        "Hoppity's Hunt": reminder(true),
        "Jerry's Workshop Opens": reminder(false),
        "Jerry's Workshop": reminder(true),
        "Mayor Jerry": reminder(true),
        "Year of the Pig Begins": reminder(true),
      },
    },
  }) });
  assert.equal(config.skyblock_events.enabled, true);
  assert.deepEqual(config.skyblock_events.other_event_alerts, [
    "Fishing Festival",
    "Mining Fiesta",
    "Election Booth Opens",
    "Election Over",
    "Harvest Feast",
    "Hoppity's Hunt",
    "Jerry's Workshop",
    "Mayor Jerry",
    "Year of the Pig",
  ]);
  assert.deepEqual(problems, []);
});

test("skyblocker: fairy soul waypoints, tooltip extras, bazaar sign helpers and rare drop animations convert", () => {
  const result = convertWith(skyblocker, { [MAIN]: main({
    dungeons: {
      secretWaypoints: { enableSecretWaypoints: true, enableFairySoulWaypoints: true, adaptiveBoxSize: true },
    },
    general: {
      itemTooltip: {
        enableMotesPrice: true,
        enableGeorgePrice: true,
        enableStackingEnchantProgress: true,
        enableEvolvingItemProgress: false,
        enableExoticTooltip: true,
      },
      specialEffects: {
        rareDropEffects: true,
        rareDungeonDropEffects: false,
        rareDyeDropEffects: true,
        trophyDropEffects: true,
        displayItemName: false,
      },
    },
    uiAndVisuals: { bazaarQuickQuantities: { enabled: true, closeSignOnUse: true } },
    helpers: { bazaar: { enableBazaarMax: true, enableReorderHelper: false } },
  }) });
  const c = result.config;
  assert.deepEqual(c.secret_waypoints, { enabled: true, fairy_souls: true, adaptive_box_size: true });
  assert.deepEqual(c.item_value_tooltip, { enabled: true, motes_price: true });
  assert.deepEqual(c.pet_extras, { enabled: true, george_price: true });
  assert.deepEqual(c.tooltip_info, {
    enabled: true,
    evolving_item_progress: false,
    exotic_tooltip: true,
    stacking_enchant_progress: true,
  });
  assert.deepEqual(c.bazaar_quick_quantities, {
    enabled: true,
    bazaar_max: true,
    close_sign_on_use: true,
    reorder_helper: false,
  });
  assert.deepEqual(c.rare_drop_popup, {
    enabled: true,
    item_animation_kinds: ["RNG Drops", "Dyes", "Trophy Fish"],
    item_animation_name: false,
  });
  assert.deepEqual(result.problems, []);

  const effectsOff = convertWith(skyblocker, { [MAIN]: main({
    general: { specialEffects: { rareDropEffects: false, rareDungeonDropEffects: false, rareDyeDropEffects: false, trophyDropEffects: false } },
  }) }).config;
  assert.deepEqual(effectsOff.rare_drop_popup, { item_animation_kinds: [] });
});

test("skyblocker: custom dungeon waypoint kinds convert into shown types and gate feature enable on secret waypoints", () => {
  const on = convertWith(skyblocker, { [MAIN]: main({
    dungeons: {
      secretWaypoints: {
        enableSecretWaypoints: true,
        enableAotvWaypoints: true,
        enablePearlWaypoints: false,
        enableSuperboomWaypoints: true,
        enableStonkWaypoints: false,
        enableEntranceWaypoints: true,
        enablePrinceWaypoints: false,
        enableDefaultWaypoints: true,
      },
    },
  }) });
  assert.deepEqual(on.config.dungeon_waypoints, {
    enabled: true,
    shown_types: ["Secret", "Etherwarp", "Move", "Look", "Block", "None", "AOTV", "Superboom", "Entrance", "Normal"],
  });
  assert.deepEqual(on.problems, []);
  assert.deepEqual(on.unmapped, []);

  const secretOff = convertWith(skyblocker, { [MAIN]: main({
    dungeons: {
      secretWaypoints: {
        enableSecretWaypoints: false,
        enableAotvWaypoints: true,
        enablePearlWaypoints: true,
        enableSuperboomWaypoints: false,
        enableStonkWaypoints: true,
        enableEntranceWaypoints: false,
        enablePrinceWaypoints: true,
        enableDefaultWaypoints: false,
      },
    },
  }) });
  assert.deepEqual(secretOff.config.dungeon_waypoints, {
    shown_types: ["Secret", "Etherwarp", "Move", "Look", "Block", "None", "AOTV", "Pearl", "Stonk", "Prince"],
  });
  assert.deepEqual(secretOff.problems, []);

  const allOff = convertWith(skyblocker, { [MAIN]: main({
    dungeons: {
      secretWaypoints: {
        enableSecretWaypoints: true,
        enableAotvWaypoints: false,
        enableDefaultWaypoints: false,
      },
    },
  }) });
  assert.deepEqual(allOff.config.dungeon_waypoints, {
    shown_types: ["Secret", "Etherwarp", "Move", "Look", "Block", "None"],
  });
});
