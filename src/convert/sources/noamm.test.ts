import assert from "node:assert/strict";
import { test } from "node:test";
import { gsmFeatures, gsmSetting, type ConvertOptions, type Result } from "../engine.js";
import { convertWith } from "../testing.js";
import { noamm } from "./noamm.js";

type Settings = Record<string, unknown>;
type Module = { name: string; enabled: boolean; configSettings: Settings };
type HudElement = { name: string; x: number; y: number; scale: number };

const CONFIG_PATH = "config/NoammAddons/config.json";
const SHORTCUTS_PATH = "config/NoammAddons/commandShortcuts.json";

const on = (name: string, configSettings: Settings = {}): Module => ({ name, enabled: true, configSettings });
const off = (name: string, configSettings: Settings = {}): Module => ({ name, enabled: false, configSettings });
const element = (name: string, x: number, y: number, scale = 1): HudElement => ({ name, x, y, scale });

const current = (modules: Module[], hud: HudElement[] = []) => ({ version: 1, config: modules, hud });

const legacy = (modules: Module[], hud: HudElement[] = []) => ({
  config: modules.map((module) => ({
    ...module,
    configSettings: Object.entries(module.configSettings).map(([key, value]) => ({ [key]: value })),
  })),
  hud,
});

const convertConfig = (json: unknown, options?: ConvertOptions): Result => convertWith(noamm, { [CONFIG_PATH]: json }, options);
const convertModules = (modules: Module[], hud: HudElement[] = [], options?: ConvertOptions) =>
  convertConfig(current(modules, hud), options).config;
const convertHud = (hud: HudElement[], options?: ConvertOptions) => convertConfig(current([on("Arrow Fix")], hud), options);

const glfwKey = (key: number) => ({ key, scan: 0, isMouse: false });
const glfwButton = (key: number) => ({ key, scan: 0, isMouse: true });
const sdlKey = (key: number) => ({ inputSystem: "SDL", key, scan: 0, isMouse: false });
const sdlButton = (key: number) => ({ inputSystem: "SDL", key, scan: 0, isMouse: true });

const RED = -65536;
const GREEN = -16711936;
const FAINT_RED = 0x3cff0000;

test("every rule points at a gsm switch or setting that can be shared", () => {
  for (const rule of noamm.rules) {
    const [featureId, settingId] = rule.to.split(".", 2);
    const feature = gsmFeatures.get(featureId);
    assert.ok(feature, `${rule.from} -> ${rule.to}`);
    if (settingId === undefined) {
      assert.ok(feature.toggleable, `${rule.to} has no switch`);
      continue;
    }
    const setting = gsmSetting(rule.to);
    assert.ok(setting, `${rule.from} -> ${rule.to}`);
    assert.notEqual(setting.local, true, `${rule.to} stays on this device`);
  }
});

test("claims the current and the old config shape", () => {
  const modules = [on("Arrow Fix"), off("Auto Sprint", { "Disable In Water": true })];
  assert.ok(noamm.read({ path: CONFIG_PATH, json: current(modules) }));
  assert.ok(noamm.read({ path: CONFIG_PATH, json: legacy(modules) }));
  assert.ok(noamm.read({ path: "config/NoammAddons/configs/kuudra.json", json: current(modules) }));
});

test("leaves other mods and wrong shapes alone", () => {
  const odin = [{ name: "Puzzle Solvers", enabled: true, settings: { "Blaze Solver": true } }];
  const skyhanni = { configVersion: 90, lastVersion: "3.0.0", gui: { compactTabList: { enabled: true } } };
  const skyblocker = { version: 3, general: { enableTips: true }, dungeons: { dungeonMap: { mapX: 2 } } };
  const notOurs: unknown[] = [
    odin,
    skyhanni,
    skyblocker,
    {},
    { config: [] },
    { config: { "Arrow Fix": true } },
    { config: [{ name: "Arrow Fix", enabled: true }] },
    { config: [{ name: "Arrow Fix", enabled: "yes", configSettings: {} }] },
    { config: [{ name: "Arrow Fix", enabled: true, configSettings: [true] }] },
    { config: [on("Arrow Fix"), "Auto Sprint"] },
  ];
  for (const json of notOurs) assert.equal(noamm.read({ path: CONFIG_PATH, json }), undefined, JSON.stringify(json));
});

test("claims the shortcut file by name only", () => {
  assert.ok(noamm.read({ path: SHORTCUTS_PATH, json: { dh: "warp dungeon_hub" } }));
  assert.equal(noamm.read({ path: "config/NoammAddons/slotbindings.json", json: { dh: "warp dungeon_hub" } }), undefined);
  assert.equal(noamm.read({ path: SHORTCUTS_PATH, json: { dh: 3 } }), undefined);
  assert.equal(noamm.read({ path: SHORTCUTS_PATH, json: ["dh"] }), undefined);
});

test("old and current config shapes convert the same", () => {
  const modules = [
    on("Puzzle Solvers", { Enabled: true, "Blazes to Highlight": 3, "First Blaze": GREEN }),
    on("Slot Binding", { "Binding key": glfwKey(82) }),
    on("Party Helper", { "Party Commands": true, "Enabled Commands": { "!dt": true, "!fps": false } }),
  ];
  const hud = [element("Run Splits", 40, 60, 1.5)];
  assert.deepEqual(convertConfig(legacy(modules, hud)).config, convertConfig(current(modules, hud)).config);
});

test("puzzle solvers are told apart by the padding on their switch names", () => {
  const config = convertModules([
    on("Puzzle Solvers", {
      Enabled: true,
      "Blazes to Highlight": 3,
      "First Blaze": GREEN,
      "Enabled ": false,
      "Show All Moves": true,
      "Enabled   ": true,
      "Quiz Timer": false,
      "Enabled       ": true,
      "Water Board Click Color": RED,
      "Enabled         ": false,
      "Click Color": GREEN,
      "Line Color": GREEN,
    }),
  ]);
  assert.deepEqual(config.dungeon_puzzles, {
    enabled: true,
    blaze: true,
    blaze_count: 3,
    boulder: false,
    boulder_all: true,
    ice_path: false,
    next_color: 0x00ff00,
    quiz: true,
    quiz_timer: false,
    water_board: true,
    water_first_color: 0xff0000,
  });
});

test("a module that shares a gsm feature turns its parts off when it is off", () => {
  const config = convertModules([
    on("Livid Solver", { "Hide Wrong": true, "Invulnerability Timer": true, "Ice Spray Title": true }),
    off("Tick Timers", { "Goldor Death Ticks": true, "Storm Pad Timer": true, Format: 1 }),
    off("Terracotta Timer"),
  ]);
  assert.deepEqual(config.floor_boss_solvers, {
    enabled: true,
    goldor_timers: false,
    hide_wrong_livids: true,
    livid_highlight: true,
    livid_ice_spray: true,
    storm_pad_timer: false,
    terracotta_timers: false,
    timer_format: "ticks",
  });
});

test("a module that owns its gsm feature keeps its settings while off", () => {
  const result = convertConfig(current([off("Mage Beam", { Fade: true, "Hide Sheep": true, Duration: 40, "Line Width": 2 })]));
  assert.deepEqual(result.config.mage_beam, { enabled: false, duration_ms: 2000, fade: true, hide_sheep: true, line_width: 2 });
  assert.deepEqual(result.unmapped, []);
});

test("a sub option only switches a gsm feature while its module is on", () => {
  const options = { "Full Bright": true, "Disable Front Camera": true, "Hide Fire Overlay": true };
  const active = convertModules([on("Camera", options)]);
  assert.equal(active.fullbright.enabled, true);
  assert.deepEqual(active.camera_tweaks, { enabled: true, skip_front_camera: true });
  assert.deepEqual(active.no_render, { enabled: true, fire_overlay: true });

  const dormant = convertModules([off("Camera", options)]);
  assert.equal(dormant.fullbright.enabled, false);
  assert.deepEqual(dormant.camera_tweaks, { enabled: false, skip_front_camera: false });
  assert.deepEqual(dormant.no_render, { enabled: false, fire_overlay: false });
});

test("a part of a wider gsm feature sets its own toggle and leaves the switch alone", () => {
  const config = convertModules([
    on("Item Overlays", { "Enchanted Book Abbreviation": true, "Enchanted Book Level": false }),
    on("Pet Display", { "Pet Display": false, "Highlight Active pet": true }),
    on("Spring Boots", { "Show in HUD": true }),
    off("Warp Shortcuts"),
    off("Melody Alert", { "Melody Message": "melody" }),
  ]);
  assert.deepEqual(config.item_badges, { book_initials: true, book_tier: false });
  assert.deepEqual(config.pet_extras, { active_highlight: true });
  assert.deepEqual(config.pet_hud, { enabled: false });
  assert.deepEqual(config.dungeon_timers, { spring_boots: true });
  assert.deepEqual(config.shortcuts, { warp_commands: false });
  assert.equal(config.terminal_times.enabled, undefined);
  assert.equal(config.terminal_times.melody_announce, false);

  assert.deepEqual(convertModules([on("Spring Boots")]).dungeon_timers, { spring_boots: true });
  assert.deepEqual(convertModules([on("Spring Boots", { "Show in HUD": false })]).dungeon_timers, { spring_boots: false });
});

test("score calculator feeds the score and mimic features", () => {
  const config = convertModules([
    on("Score Calculator", {
      "HUD Element": false,
      "Force Paul": true,
      "270 score Title": true,
      "Title Message": "&e270 &lscore",
      "300 score Title": false,
      "Title Message ": "&a300",
      "270 score message": false,
      "300 score message": true,
      "Send Mimic Message": false,
      "Send Prince Message": true,
      "Send Bat Message": true,
    }),
  ]);
  assert.deepEqual(config.dungeon_score, {
    enabled: true,
    alert_s: true,
    alert_s_plus: false,
    message_s: "270 score",
    message_s_plus: "300",
    party_chat: true,
    paul: true,
  });
  assert.deepEqual(config.mimic_detector, { enabled: true, bat_alerts: true, party_chat: true });
});

test("the dungeon map needs both its module and its own switch", () => {
  const shown = convertModules([on("Dungeon Map", { "Map Enabled": true, "Checkmark Style": 3, "Map Background Color": 0x80000000 | 0 })]);
  assert.deepEqual(shown.dungeon_map, {
    enabled: true,
    background_alpha: 0.501960784,
    room_text: "name and secrets",
    show_checkmarks: false,
    show_room_labels: true,
  });
  assert.equal(convertModules([on("Dungeon Map", { "Map Enabled": false })]).dungeon_map.enabled, false);
  assert.equal(convertModules([off("Dungeon Map", { "Map Enabled": true })]).dungeon_map.enabled, false);
});

test("general and render modules land on their gsm features", () => {
  const config = convertModules([
    on("Auto Sprint", { "Disable In Water": true }),
    on("Protect Item", { "Protect Starred": true, "Protect Key": glfwKey(76) }),
    off("No Item Place"),
    on("Render Optimizer", { "Hide Falling Blocks": true, "Hide Xp Orbs": false, "Hide Non Star Mob's Nametag": true }),
    on("Animations", { "Item Scale": -0.5, "Ignore Haste": true }),
    on("Damage Splash", { "Hide Damage Nametag": false }),
    on("Freeze Display", { Threshold: 800 }),
    on("Scoreboard", { "Background Opacity": 50 }),
  ]);
  assert.deepEqual(config.auto_sprint, { enabled: true, stop_in_water: true });
  assert.deepEqual(config.item_protection, {
    enabled: true,
    block_skyblock_skulls: false,
    protect_key: "key.keyboard.l",
    protect_starred: true,
  });
  assert.deepEqual(config.no_render, { enabled: true, exp_orbs: false, falling_blocks: true });
  assert.deepEqual(config.dungeon_cleanup, { hide_non_star_nametags: true });
  assert.deepEqual(config.viewmodel, { enabled: true, ignore_haste: true, scale: 0.5 });
  assert.equal(config.compact_damage.enabled, true);
  assert.deepEqual(config.lag_meter, { enabled: true, stall_ms: 800 });
  assert.deepEqual(config.custom_scoreboard, { enabled: true, background: true, background_color: 0x800f0f0f | 0 });
});

test("renamed modules and keys from older builds still convert", () => {
  const config = convertModules([
    on("Star Mob Esp", { "Highlight Bats": true }),
    on("BossBar Health"),
    on("Etherwarp Overlay", { Mode: 2, "Show Fail": false }),
    on("Etherwarp Sound", { Sound: "minecraft:block.note_block.pling", Volume: 1, Pitch: 2 }),
    on("Scrollable Tooltip", { "Tooltip Scale": 80 }),
    on("Fps Display"),
    on("I4 Helper", { "Complate Color": RED }),
  ]);
  assert.deepEqual(config.dungeon_highlights, { enabled: true, highlight_bats: true, highlight_starred: true });
  assert.deepEqual(config.dungeon_boss, { boss_bar_health: true });
  assert.deepEqual(config.teleport_overlay, {
    enabled: true,
    box_style: "Both",
    custom_sound: true,
    hide_invalid: true,
    sound_id: "minecraft:block.note_block.pling",
    sound_pitch: 2,
    sound_volume: 1,
  });
  assert.deepEqual(config.input_tweaks, { enabled: true, scroll_tooltips: true, tooltip_scale: 0.8 });
  assert.deepEqual(config.system_info_hud, { enabled: true, show_fps: true });
  assert.equal(config.device_solvers.arrows_marked_color, 0x7fff0000);
});

test("dropdowns are stored as an index into the mod's option list", () => {
  const config = convertModules([
    on("Dungeon Map", { "Show Player Names": 2 }),
    on("Leap Menu", { "Leap Order": 1, "Render Mode": 1 }),
    on("Time Changer", { Time: 7, "Custom Time": 13000 }),
    on("Block Overlay", { Mode: 1 }),
    on("Item Rarity", { "Rarity Style": 1, "Rarity Opacity": 40 }),
    on("Dungeon Waypoints", { "Secret Waypoints": true, Mode: 1 }),
  ]);
  assert.equal(config.dungeon_map.player_names, "always");
  assert.equal(config.spirit_leap.sort, "alphabetical");
  assert.equal(config.spirit_leap.map_leap, true);
  assert.deepEqual(config.time_changer, { enabled: true, custom_ticks: 13000, preset: "custom" });
  assert.equal(config.block_overlay.style, "filled");
  assert.deepEqual(config.item_rarity, { enabled: true, border: true, opacity: 0.4 });
  assert.deepEqual(config.secret_waypoints, { enabled: true, filled: false });
});

test("a dropdown choice gsm does not have is skipped", () => {
  const config = convertModules([
    on("Time Changer", { Time: 6 }),
    on("Leap Menu", { "Leap Order": 4 }),
    on("Dungeon Map", { "Checkmark Style": 4 }),
  ]);
  assert.deepEqual(config.time_changer, { enabled: false });
  assert.equal(config.spirit_leap.sort, undefined);
  assert.equal(config.dungeon_map.room_text, undefined);
  assert.equal(config.dungeon_map.show_room_labels, undefined);
});

test("colors are signed argb ints and keep the alpha gsm uses", () => {
  const config = convertModules([
    on("Door Keys", { "Wither Key": true, "Wither Key Color": FAINT_RED }),
    on("Simon Says", { "First Color": GREEN }),
    on("Block Overlay", { "Fill Color": FAINT_RED, "Outline Color": GREEN }),
    on("Click Gui", { "Accent Color": RED }),
    on("Class Colors", { "Archer Code": "6", tank: GREEN }),
    on("Gate Highlight", { Mode: 1, "Fill Color": FAINT_RED, "Outline Color": GREEN }),
    on("Terminal ESP", { Mode: 0, "Fill Color": FAINT_RED, "Outline Color": GREEN }),
  ]);
  assert.equal(config.dungeon_highlights.key_color, RED);
  assert.equal(config.device_solvers.simon_next_color, 0x7f00ff00);
  assert.equal(config.block_overlay.fill_color, FAINT_RED);
  assert.equal(config.block_overlay.stroke_color, GREEN);
  assert.equal(config.gsm_settings.accent_color, 0xff0000);
  assert.deepEqual(config.dungeon_class_colors, { archer_color: 0xffaa00, tank_color: 0x00ff00 });
  assert.equal(config.terminal_progress.gate_color, RED);
  assert.equal(config.terminal_progress.waypoint_color, GREEN);
});

test("keybinds read glfw codes and the newer sdl codes", () => {
  const config = convertModules([
    on("Slot Binding", { "Binding key": glfwKey(82) }),
    on("Protect Item", { "Protect Key": sdlKey(21) }),
    on("Wardrobe Keybinds", {
      "Wardrobe Slot 1": glfwKey(49),
      "Wardrobe Slot 2": sdlKey(31),
      "Wardrobe Slot 3": glfwButton(0),
      "Wardrobe Slot 4": glfwButton(2),
      "Wardrobe Slot 5": sdlButton(3),
      "Wardrobe Slot 6": sdlButton(5),
      "Wardrobe Slot 7": glfwKey(-1),
      "Wardrobe Slot 8": sdlKey(0),
      "Wardrobe Slot 9": sdlKey(62),
    }),
  ]);
  assert.equal(config.slot_binding.bind_key, "key.keyboard.r");
  assert.equal(config.item_protection.protect_key, "key.keyboard.r");
  assert.deepEqual(config.wardrobe_keybinds, {
    enabled: true,
    equip_1: "key.keyboard.1",
    equip_2: "key.keyboard.2",
    equip_3: "key.mouse.left",
    equip_4: "key.mouse.middle",
    equip_5: "key.mouse.right",
    equip_6: "key.mouse.5",
    equip_7: "",
    equip_8: "",
    equip_9: "key.keyboard.f5",
  });
});

test("leap keys follow the keybind mode", () => {
  const keys = { "Slot 1": glfwKey(49), Archer: glfwKey(90) };
  const corners = convertModules([on("Leap Menu", { "Leap Keybinds": true, Mode: 0, ...keys })]).spirit_leap;
  assert.equal(corners.slot_1, "key.keyboard.1");
  assert.equal(corners.class_archer, "");
  const classes = convertModules([on("Leap Menu", { "Leap Keybinds": true, Mode: 1, ...keys })]).spirit_leap;
  assert.equal(classes.slot_1, "");
  assert.equal(classes.class_archer, "key.keyboard.z");
  const none = convertModules([on("Leap Menu", { "Leap Keybinds": false, Mode: 0, ...keys })]).spirit_leap;
  assert.equal(none.slot_1, "");
});

test("checkbox groups become gsm lists and toggles", () => {
  const config = convertModules([
    on("Terminal Solver", { "Red-Green": true, Rubix: false, Numbers: true, "Start-With": false, Colors: false, Melody: true }),
    on("Blessing Display", { "Power Blessing": true, "Time Blessing": true, "Wisdom Blessing": false }),
    on("Party Helper", { "Party Commands": true, "Enabled Commands": { "!dt": true, "!ping": false, "!coords": true, "!gay": true } }),
    on("Pet Display", { "Pet Display": true, "Display Options": { "Pet Name": true, "Pet Level": false } }),
  ]);
  assert.deepEqual(config.terminal_solvers.solved_terminals, ["Correct Panes", "Click in Order", "Melody"]);
  assert.deepEqual(config.blessings_hud.shown, ["Power", "Time"]);
  assert.deepEqual(config.party_commands, { enabled: true, coordinates: true, downtime: true, ping: false });
  assert.deepEqual(config.pet_hud, { enabled: true, show_level: false });
});

test("melody messages carry the progress style", () => {
  const thirds = convertModules([on("Melody Alert", { "Melody Message": "melody", "Progress Mode": 0 })]).terminal_times;
  assert.deepEqual(thirds, {
    melody_33_message: "melody 1/3",
    melody_67_message: "melody 2/3",
    melody_announce: true,
    melody_message: "melody",
    melody_progress: true,
  });
  const percent = convertModules([on("Melody Alert", { "Melody Message": "melody", "Progress Mode": 1 })]).terminal_times;
  assert.equal(percent.melody_33_message, "melody 33%");
});

test("hud elements keep their top left corner", () => {
  const result = convertHud([element("Run Splits", 100, 50, 1.5), element("Mask Timers", 12, 300)]);
  assert.deepEqual(result.config.run_splits.hud, { x: 100, y: 50, scale: 1.5 });
  assert.deepEqual(result.config.invincibility_hud.hud, { x: 12, y: 300 });
  assert.equal(result.screenUsed, true);
});

test("centered hud elements are placed from the screen middle", () => {
  const config = convertHud([element("Tick Timers", 500, 100, 2), element("Spring Boots HUD", 480, 300)]).config;
  assert.deepEqual(config.floor_boss_solvers.boss_timer_hud, { x: 20, y: 100, scale: 2, anchor: "TOP_CENTER" });
  assert.deepEqual(config.dungeon_timers.spring_hud, { y: 300, anchor: "TOP_CENTER" });
});

test("hud numbers are in a 960 by 540 space and scale with the screen", () => {
  const big = { screen: { width: 1920, height: 1080 } };
  const config = convertHud([element("Run Splits", 100, 50), element("Tick Timers", 500, 100)], big).config;
  assert.deepEqual(config.run_splits.hud, { x: 200, y: 100, scale: 2 });
  assert.deepEqual(config.floor_boss_solvers.boss_timer_hud, { x: 40, y: 200, scale: 2, anchor: "TOP_CENTER" });

  const wide = { screen: { width: 1280, height: 540 } };
  assert.deepEqual(convertHud([element("Run Splits", 100, 50)], wide).config.run_splits.hud, { x: 100, y: 50 });
});

test("the scoreboard is placed from its right edge and vertical middle", () => {
  const config = convertHud([element("Scoreboard", 955, 290)]).config;
  assert.deepEqual(config.custom_scoreboard.hud, { x: -10, y: 20, anchor: "CENTER_RIGHT" });
});

test("the dungeon map keeps its on screen size", () => {
  const config = convertHud([element("Dungeon Map", 52, 136, 1.7)]).config;
  assert.deepEqual(config.dungeon_map.map_hud, { x: 52, y: 136, scale: 1.6 });
});

test("hud elements still at a default spot are skipped", () => {
  const result = convertHud([
    element("Run Splits", 0, 0),
    element("Mask Timers", 20, 20),
    element("Tick Timers", 0, 0),
    element("Scoreboard", 200, 200),
    element("Scoreboard", 20, 20),
    element("Quiz Timer", 20, 20, 3),
    element("Dragon Spawn Timer", 480, 216, 3),
    element("Inventory Search", 480, 499),
  ]);
  assert.deepEqual(result.config, { arrow_fix: { enabled: true } });
  assert.equal(result.screenUsed, false);
});

test("a hud element only counts as untouched at its own default", () => {
  const config = convertHud([element("Run Splits", 200, 200), element("Dragon Spawn Timer", 480, 216, 2)]).config;
  assert.deepEqual(config.run_splits.hud, { x: 200, y: 200 });
  assert.deepEqual(config.m7_dragons.dragon_hud, { y: 216, scale: 2, anchor: "TOP_CENTER" });
});

test("switches without a gsm counterpart are listed, settings of modules that are off are not", () => {
  const result = convertConfig(current([
    on("Auto Terminal", { "Auto Click": true }),
    on("Dungeon Map", { "Cheater Map": true, "Mimic ESP": true }),
    off("Secret Hitboxes", { Lever: true }),
    off("Comp Test", { "Flight Toggle": true }),
  ]));
  assert.deepEqual(result.unmapped.map((entry) => entry.path).sort(), [
    "auto terminal",
    "auto terminal/auto click",
    "dungeon map/cheater map",
    "dungeon map/mimic esp",
  ]);
  assert.deepEqual(result.problems, []);
});

test("command shortcuts become gsm shortcuts", () => {
  const result = convertWith(noamm, {
    [CONFIG_PATH]: current([on("Command Shortcuts")]),
    [SHORTCUTS_PATH]: { dh: "warp dungeon_hub", "/f7": "/joininstance CATACOMBS_FLOOR_SEVEN" },
  });
  assert.equal(result.config.command_aliases.enabled, true);
  assert.deepEqual(result.setups.shortcuts, { dh: "warp dungeon_hub", f7: "joininstance CATACOMBS_FLOOR_SEVEN" });
  assert.deepEqual(result.setupSummary.find((summary) => summary.id === "shortcuts"), { id: "shortcuts", kept: 2, dropped: 0 });
});

test("noamm: class colors is always on in gsm and is not listed as unmatched", () => {
  const result = convertConfig(current([on("Class Colors"), on("Cosmetics")]));
  assert.deepEqual(result.unmapped.map((u) => u.path), ["cosmetics"]);
});
