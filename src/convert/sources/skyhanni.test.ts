import { test } from "node:test";
import assert from "node:assert/strict";
import { convertWith } from "../testing.js";
import { skyhanni } from "./skyhanni.js";

type Json = Record<string, unknown>;
const convertSkyhanni = (config: Json) => convertWith(skyhanni, { "config.json": { lastVersion: 146, dungeon: {}, ...config } });
const position = (x: number, y: number, scale = 1) => ({ x, y, scale, centerX: false, centerY: true, ignoreCustomScale: false });

const UNBOUND = -1;
const KEY_O = 79;
const KEY_V = 86;
const KEY_X = 88;
const KEY_Z = 90;
const KEY_1 = 49;
const KEY_F7 = 296;
const LEFT_MOUSE = 0;
const MOUSE_BUTTON_5 = 4;

test("skyhanni key codes become gsm key names", () => {
  const result = convertSkyhanni({
    chat: { peekChat: KEY_X, copyChat: false },
    misc: { commands: { betterWiki: { enabled: true, wikiKeybind: KEY_O } } },
    event: { diana: { keyBindWarp: MOUSE_BUTTON_5 } },
    mining: { tunnelMaps: { enable: true, nextSpotHotkey: KEY_Z } },
    hunting: { fusionKeybinds: { repeatFusionKeybind: LEFT_MOUSE, confirmFusionKeybind: UNBOUND } },
    inventory: { auctions: { copyUnderbidKeybind: KEY_F7, autoCopyUnderbidPrice: true } },
  });
  const c = result.config;
  assert.equal(c.chat_tools.enabled, true);
  assert.equal(c.chat_tools.peek_key, "key.keyboard.x");
  assert.equal(c.chat_tools.copy_right_click, false);
  assert.equal(c.wiki_lookup.key, "key.keyboard.o");
  assert.equal(c.diana.warp_key, "key.mouse.5");
  assert.equal(c.tunnel_maps.next_spot, "key.keyboard.z");
  assert.equal(c.hunting_menus.repeat_fusion_key, "key.mouse.left");
  assert.equal(c.hunting_menus.confirm_fusion_key, "");
  assert.equal(c.auction_helpers.enabled, true);
  assert.equal(c.auction_helpers.copy_underbid_key, "key.keyboard.f7");
  assert.deepEqual(result.problems, []);
});

test("a skyhanni key code gsm cannot name is reported", () => {
  const result = convertSkyhanni({ chat: { peekChat: 7 }, misc: { commands: { betterWiki: { wikiKeybind: -100 } } } });
  assert.equal(result.config.chat_tools?.peek_key, undefined);
  assert.deepEqual(result.problems.map((p) => p.to).sort(), ["chat_tools.peek_key", "wiki_lookup.key"]);
  assert.match(result.problems[0].reason, /key code/);
});

test("skyhanni leap keys follow the overlay and its keybind switch", () => {
  const leap = (enabled: boolean, enableKeybind: boolean) => convertSkyhanni({
    dungeon: { spiritLeapOverlay: { enabled, spiritLeapKeybindConfig: { enableKeybind, keybindOption1: KEY_V, keybindOption4: KEY_1 } } },
  }).config.spirit_leap;
  assert.equal(leap(true, true).slot_1, "key.keyboard.v");
  assert.equal(leap(true, true).slot_4, "key.keyboard.1");
  assert.equal(leap(true, false).slot_1, "");
  assert.equal(leap(false, true).slot_1, undefined);
});

test("skyhanni wardrobe and loadout keys land on gsm wardrobe keys", () => {
  const keys = (wardrobeOn: boolean, wardrobeKeys: boolean, loadoutKeys: boolean) => convertSkyhanni({
    inventory: {
      customWardrobe: { enabled: wardrobeOn, keybinds: { slotKeybindsToggle: wardrobeKeys, slot1: KEY_V, slot9: UNBOUND } },
      customLoadout: { keybinds: { slotKeybindsToggle: loadoutKeys, slot1: KEY_Z, slot12: KEY_O } },
    },
  }).config.wardrobe_keybinds;

  const both = keys(true, true, true);
  assert.equal(both.equip_1, "key.keyboard.v");
  assert.equal(both.equip_9, "");
  assert.equal(both.equip_12, "key.keyboard.o");
  assert.equal(both.enabled, undefined);

  const loadoutOnly = keys(false, true, true);
  assert.equal(loadoutOnly.equip_1, "key.keyboard.z");
  assert.equal(loadoutOnly.equip_12, "key.keyboard.o");

  assert.equal(keys(true, false, false), undefined);
});

test("skyhanni mouse reducer key converts under both config names", () => {
  const current = convertSkyhanni({ garden: { mouseSensitivityReducer: { keybind: KEY_X, lockMouse: false, reducingPercent: 10, onGround: true } } });
  assert.equal(current.config.farming_mouse_lock.enabled, true);
  assert.equal(current.config.farming_mouse_lock.reduce_key, "key.keyboard.x");
  assert.equal(current.config.farming_mouse_lock.lock_key, undefined);
  assert.equal(current.config.farming_mouse_lock.reduced_percent, 10);
  assert.equal(current.config.farming_mouse_lock.ground_only, true);

  const locking = convertSkyhanni({ garden: { sensitivityReducer: { keybind: KEY_X, lockMouse: true } } }).config.farming_mouse_lock;
  assert.equal(locking.lock_key, "key.keyboard.x");
  assert.equal(locking.reduce_key, undefined);

  const unbound = convertSkyhanni({ garden: { mouseSensitivityReducer: { keybind: UNBOUND, autoEnable: false } } }).config.farming_mouse_lock;
  assert.equal(unbound.enabled, false);
  assert.equal(unbound.reduce_key, "");
});

test("skyhanni mineshaft corpse settings convert from the stable and the beta paths", () => {
  const stable = convertSkyhanni({
    mining: { glaciteMineshaft: { corpseLocator: { enabled: true, autoSendLocation: false } } },
  }).config.mineshaft;
  assert.equal(stable.enabled, true);
  assert.equal(stable.corpse_waypoints, true);
  assert.equal(stable.corpse_chat, false);

  const beta = convertSkyhanni({
    lastVersion: 149,
    mining: { glaciteMineshaft: { waypointsConfig: { types: { foundCorpse: false }, autoShareCorpses: true } } },
  }).config.mineshaft;
  assert.equal(beta.enabled, false);
  assert.equal(beta.corpse_waypoints, false);
  assert.equal(beta.corpse_chat, true);
});

test("skyhanni settings renamed by its config updates still convert", () => {
  const old = convertSkyhanni({
    lastVersion: 127,
    slayer: { timeToKillMessage: true, vampire: { ownBoss: { twinClawsTitle: false } } },
    misc: { pets: { display: true, displayPos: position(40, 60) } },
    garden: { armorDropTracker: { enabled: true, hideChat: true } },
    foraging: { moongladeBeacon: { enabled: false } },
  }).config;
  assert.equal(old.slayer_tracker.enabled, true);
  assert.equal(old.slayer_tracker.kill_time_message, true);
  assert.equal(old.riftstalker_slayer.holy_ice_alert, false);
  assert.equal(old.pet_hud.enabled, true);
  assert.deepEqual(old.pet_hud.hud, { x: 40, y: 60 });
  assert.equal(old.rare_crops.enabled, true);
  assert.equal(old.rare_crops.hide_rare_crop_chat, true);
  assert.equal(old.galatea.tuner_solver, false);

  const renamed = convertSkyhanni({ lastVersion: 149, slayer: { vampire: { boss: { twinClawsTitle: true } } } }).config;
  assert.equal(renamed.riftstalker_slayer.holy_ice_alert, true);
});

test("skyhanni settings without a gsm counterpart switch nothing on", () => {
  const result = convertSkyhanni({
    dungeon: { objectHider: { hideHealerFairy: true }, trinityHelper: { enabled: true } },
    fishing: { rareCatches: { highlight: true } },
    misc: { bits: { enableWarning: true }, highlightPartyMembers: { enabled: true } },
    combat: { endIsland: { enderNodeTracker: { enabled: true, position: position(300, 90) } } },
  });
  const c = result.config;
  assert.equal(c.no_render, undefined);
  assert.equal(c.room_info, undefined);
  assert.equal(c.lootshare_range, undefined);
  assert.equal(c.purse_and_buffs_hud, undefined);
  assert.equal(c.dungeon_teammates, undefined);
  assert.equal(c.zealots_and_nodes, undefined);
  assert.deepEqual(result.unmapped.map((u) => u.path).sort(), [
    "combat.endIsland.enderNodeTracker.enabled", "dungeon.objectHider.hideHealerFairy", "dungeon.trinityHelper.enabled",
    "fishing.rareCatches.highlight", "misc.bits.enableWarning", "misc.highlightPartyMembers.enabled",
  ]);

  assert.equal(convertSkyhanni({ fishing: { lootshareRange: true } }).config.lootshare_range.enabled, true);
});

test("skyhanni trackers, garden, chocolate factory and enchant settings convert", () => {
  const c = convertSkyhanni({
    slayer: { itemProfitTracker: { enabled: true }, itemsOnGround: { enabled: false, minimumPrice: 75000 } },
    foraging: { tracker: { enabled: true, onlyHoldingAxe: true } },
    hunting: { lassoDisplay: true, safari: { checklist: { enabled: false } }, mobHighlight: { birries: { enabled: false, color: "0:255:0:255:0" } } },
    crimsonIsle: { matriarchHelper: { enabled: true, highlight: true, highlightColor: "0:114:126:255:41" } },
    garden: {
      visitors: { shoppingList: { enabled: true, showPrice: false }, dropsStatistics: { enabled: true }, compactRewardChat: true },
      composters: { overlay: true },
      pests: { pestSpawn: { showTitle: false }, spray: { expiryNotification: true, displayEnabled: true } },
      jacobContest: { contestSummary: { enabled: true } },
    },
    inventory: {
      chocolateFactory: { enabled: true, timeTowerReminder: false, chocolateShopPrice: { enabled: true } },
      enchantParsing: { colorParsing: true, perfectEnchantColor: "CHROMA", greatEnchantColor: "GOLD", boldPerfectEnchant: true },
    },
  }).config;
  assert.equal(c.slayer_profit.enabled, true);
  assert.equal(c.slayer_profit.ground_labels, false);
  assert.equal(c.slayer_profit.minimum_value, 75000);
  assert.equal(c.foraging_tracker.enabled, true);
  assert.equal(c.foraging_tracker.only_holding_axe, true);
  assert.equal(c.lasso_timer.enabled, true);
  assert.equal(c.hunting_tracker.safari_checklist, false);
  assert.equal(c.shard_mob_highlights.highlight_birries, false);
  assert.equal(c.shard_mob_highlights.birries_color, 0xff00ff00 | 0);
  assert.equal(c.matriarch.enabled, true);
  assert.equal(c.visitor_shopping_list.show_prices, false);
  assert.equal(c.garden_visitors.enabled, true);
  assert.equal(c.garden_visitors.compact_chat, true);
  assert.equal(c.composter.enabled, true);
  assert.equal(c.composter.overlay, true);
  assert.equal(c.pest_tracker.enabled, true);
  assert.equal(c.pest_tracker.spawn_alert, false);
  assert.equal(c.pest_tracker.spray_expired_alert, true);
  assert.equal(c.jacob_contest_summary.enabled, true);
  assert.equal(c.jacob_contest_summary.chat_summary, true);
  assert.equal(c.chocolate_factory.time_tower_reminder, false);
  assert.equal(c.chocolate_factory.shop_price, true);
  assert.equal(c.enchant_colors.enabled, true);
  assert.equal(c.enchant_colors.great_color, 0xffffaa00 | 0);
  assert.equal(c.enchant_colors.perfect_color, undefined);
  assert.equal(c.enchant_colors.bold_perfect, true);

  const pearlsOff = convertSkyhanni({ crimsonIsle: { matriarchHelper: { enabled: true, highlight: false } } }).config;
  assert.equal(pearlsOff.matriarch.enabled, false);
});

test("skyhanni slayer fight settings convert", () => {
  const c = convertSkyhanni({
    slayer: {
      slayerMinibossHighlight: true,
      endermen: { highlightNukekebi: false, beacon: { highlightBeacon: false, showWarning: true, beaconColor: "0:255:255:0:88" } },
      blazes: { firePitsWarning: true, firePillarDisplay: false, hellion: { daggers: true, markRightHellionShield: true, coloredMobs: true } },
      vampire: { twinclawsDelay: 300, ownBoss: { twinClawsTitle: true }, killerSpring: { highlight: false } },
    },
    combat: { damageIndicator: { enabled: false, enderSlayer: { laserPhaseTimer: true } } },
  }).config;
  assert.equal(c.slayer_boss_fight.highlight_miniboss, true);
  assert.equal(c.voidgloom_slayer.voidgloom_helpers, true);
  assert.equal(c.voidgloom_slayer.beacon_color, 0xffff0058 | 0);
  assert.equal(c.voidgloom_slayer.lazer_timer, false);
  assert.equal(c.inferno_slayer.fire_pits_warning, true);
  assert.equal(c.inferno_slayer.blaze_helpers, true);
  assert.equal(c.inferno_slayer.dagger_hint, true);
  assert.equal(c.inferno_slayer.attunement_highlights, true);
  assert.equal(c.riftstalker_slayer.holy_ice_alert, true);
  assert.equal(c.riftstalker_slayer.holy_ice_delay, 300);
  assert.equal(c.riftstalker_slayer.killer_spring_highlight, false);
  assert.equal(c.tarantula_slayer, undefined);
});

test("skyhanni lists and enums pick gsm options", () => {
  const c = convertSkyhanni({
    mining: {
      notifications: { enabled: true, notifications: ["MINESHAFT_SPAWN", "COLD"], coldThreshold: 50 },
      gemstoneMoneyPerHour: { enabled: true, gemstoneType: "FLAWLESS" },
    },
    fishing: { totemOfCorruption: { showOverlay: false, outlineType: "WIREFRAME", warnWhenAboutToExpire: 5 } },
    misc: { hideArmor: { mode: "OTHERS" }, lastServers: { enabled: true, warnTime: 120 } },
    gui: { customScoreboard: { enabled: true, display: {
      numberDisplayFormat: "COLOR_NUMBER_TEXT", textAlignment: "CENTER", arrow: { arrowAmountDisplay: "PERCENTAGE" },
      titleAndFooter: { useCustomTitle: true, customTitle: "&&6&&lSKYBLOCK", alignTitle: "RIGHT" },
    } } },
    event: { diana: { rareMobsSharing: { shareMobToggles: { minosInquisitor: true, sphinx: false, kingMinos: true, manticore: false } } } },
    crimsonIsle: { reputationHelper: { rescueMission: { hostagePath: true, variant: "TWO" } } },
    garden: { cropStartLocation: { enabled: true, mode: "LAST_FARMED" }, eliteFarmersLeaderboards: { enabled: true, display: ["WEIGHT", "PEST"] } },
  }).config;
  assert.equal(c.cold.enabled, true);
  assert.equal(c.cold.cold_alert, true);
  assert.equal(c.cold.cold_threshold, -50);
  assert.equal(c.mineshaft.mineshaft_alert, true);
  assert.equal(c.gemstone_tracker.sell_as, "Flawless");
  assert.equal(c.totem_of_corruption.enabled, true);
  assert.equal(c.totem_of_corruption.totem_overlay, false);
  assert.equal(c.totem_of_corruption.totem_range, true);
  assert.equal(c.totem_of_corruption.totem_warning_seconds, 5);
  assert.equal(c.no_render.enabled, true);
  assert.equal(c.no_render.own_armor, false);
  assert.equal(c.no_render.others_armor, true);
  assert.equal(c.previous_servers.warn_window, 2);
  assert.equal(c.custom_scoreboard.number_display, "number first");
  assert.equal(c.custom_scoreboard.line_align, "center");
  assert.equal(c.custom_scoreboard.title_align, "right");
  assert.equal(c.custom_scoreboard.arrow_percent, true);
  assert.equal(c.custom_scoreboard.custom_title, "&6&lSKYBLOCK");
  assert.deepEqual(c.diana.shared_mob_types, ["Minos Inquisitor", "King Minos"]);
  assert.equal(c.rescue_mission.enabled, true);
  assert.equal(c.rescue_mission.rescue_variant, "2");
  assert.equal(c.crop_start_location.mode, "last farmed");
  assert.equal(c.farming_weight.enabled, true);
});

test("a skyhanni setting also switches on the gsm feature it lives in", () => {
  const c = convertSkyhanni({
    dungeon: { deathCounterDisplay: true, architectNotifier: true, creationCooldown: { enabled: true } },
    slayer: { cocoonTitle: true },
    mining: { highlightCommissionMobs: true, highlightPrecisionMiningParticles: true, crystalHollowsAreaWalls: { enabled: true } },
    rift: { area: { colosseum: { tentacleWaypoints: true, bactePhaseDisplay: true }, mirrorverse: { craftingRoom: { enabled: true } } } },
  }).config;
  for (const feature of [
    "dungeon_teammates", "puzzle_timers", "dungeon_timers", "slayer_tracker", "commission_waypoints", "pickaxe_ability",
    "crystal_hollows", "colosseum", "mirrorverse",
  ]) assert.equal(c[feature].enabled, true, feature);
  assert.equal(c.colosseum.tentacle_hits, true);
});

test("skyhanni hud positions still at their default are skipped", () => {
  const defaults = convertSkyhanni({
    garden: { pests: { pestFinder: { position: position(-350, 200, 1.3) } } },
    event: {
      diana: { dianaProfitTracker: { position: position(20, 20) } },
      winter: { frozenTreasureTracker: { position: position(10, 80) } },
      spook: { positionTimer: position(20, 20) },
    },
    misc: { pets: { displayPos: position(200, 200) } },
  }).config;
  assert.equal(defaults.pest_tracker, undefined);
  assert.equal(defaults.diana, undefined);
  assert.equal(defaults.winter_island, undefined);
  assert.equal(defaults.spooky_festival, undefined);
  assert.equal(defaults.pet_hud, undefined);

  const moved = convertSkyhanni({
    garden: { pests: { pestFinder: { position: position(8, 192) } } },
    event: {
      diana: { dianaProfitTracker: { position: position(-120, 40) } },
      winter: { frozenTreasureTracker: { position: position(10, -80, 1.5) } },
      spook: { positionTimer: position(60, 20) },
    },
  }).config;
  assert.deepEqual(moved.pest_tracker.pests, { x: 8, y: 192 });
  assert.deepEqual(moved.diana.diana_hud, { x: -120, y: 40, anchor: "TOP_RIGHT" });
  assert.deepEqual(moved.winter_island.winter_hud, { x: 10, y: -80, scale: 1.5, anchor: "BOTTOM_LEFT" });
  assert.deepEqual(moved.spooky_festival.spooky_hud, { x: 60, y: 20 });
});

test("skyhanni stored data and dev flags are not listed as unmapped", () => {
  const result = convertSkyhanni({
    storage: { gardenJacobFarmingContestTimes: { loaded: true } },
    dev: { debug: { enabled: true } },
    about: { autoUpdates: true },
    misc: { somethingNew: true },
  });
  assert.deepEqual(result.unmapped.map((u) => u.path), ["misc.somethingNew"]);
});

test("skyhanni quest warning follows its own switch, not the title option", () => {
  const warning = (questWarning: boolean, questWarningTitle: boolean) =>
    convertSkyhanni({ slayer: { questWarning, questWarningTitle } }).config.slayer_tracker.quest_warning;
  assert.equal(warning(true, false), true);
  assert.equal(warning(false, true), false);
});

test("skyhanni mirrorverse parkour helpers share the gsm parkour routes", () => {
  const mirrorverse = (lavaMaze: boolean, tubulator: boolean) => convertSkyhanni({ rift: { area: { mirrorverse: {
    lavaMazeConfig: { enabled: lavaMaze }, tubulatorConfig: { enabled: tubulator }, upsideDownParkour: { enabled: false },
  } } } }).config.mirrorverse;
  assert.deepEqual(mirrorverse(false, true), { enabled: true, mirrorverse_waypoints: true });
  assert.deepEqual(mirrorverse(false, false), { enabled: false, mirrorverse_waypoints: false });
});

test("skyhanni contest times and fortune share one gsm setting", () => {
  const { config } = convertSkyhanni({ garden: { jacobContest: {
    ffForContest: false, timesNeeded: { enabled: true }, personalBests: { increaseFF: true },
  } } });
  assert.deepEqual(config.garden_menus, { enabled: true, contest_targets: true });
  assert.deepEqual(config.jacob_contest_summary, { enabled: true, personal_best: true });
});

test("skyhanni small helpers with a gsm counterpart convert", () => {
  const { config, unmapped } = convertSkyhanni({
    misc: {
      gfsPiggyBank: true, hidePiggyScoreboard: true,
      commands: { tabComplete: { gfsSack: true } },
      navigation: { pathfinding: { startFromEye: true } },
      trevorTheTrapper: { readyTitle: true },
    },
    inventory: { middleClickFix: true, auctions: { highlightAuctions: true } },
    event: { bingo: { bingoCard: { enabled: true, bingoSplashGuide: true } }, diana: { warnOnChainComp: true } },
  });
  assert.equal(config.piggy_bank_helper.enabled, true);
  assert.equal(config.custom_scoreboard.prefix_piggy, "Purse");
  assert.equal(config.command_completions.enabled, true);
  assert.equal(config.navigation.start_from_eye, true);
  assert.equal(config.trapper_helpers.ready_alert, true);
  assert.deepEqual(config.input_tweaks, { enabled: true, middle_click_fix: true });
  assert.deepEqual(config.market_overlay, { enabled: true, highlight_orders: true });
  assert.deepEqual(config.bingo_card, { enabled: true, goal_tips: true });
  assert.equal(config.diana.use_spade_reminder, true);
  assert.deepEqual(unmapped, []);
});
