import {
  as, fileName, finite, flattenObject, gsmSetting, hud, isObject, SKIP,
  type Convert, type HudValue, type Reading, type Rule, type Source, type SourceValues,
} from "../engine.js";
import type { PortableData, PortableHotkey, PortableInventoryButton } from "../setups.js";

const r = (from: string, to: string, convert?: Convert, when?: string[]): Rule => ({ from, to, as: convert, when });

const turnsOn = (from: string, feature: string, convert: Convert = as.bool, when?: string[]): Rule =>
  r(from, feature, (v, src, context) => (convert(v, src, context) === true ? true : SKIP), when);

const readAll = (paths: string[], src: SourceValues): unknown[] => paths.map((path) => src.get(path));

const anyOn = (paths: string[]): Convert => (_, src) => readAll(paths, src).includes(true);

const onWith = (path: string): Convert => (v, src) => v === true && src.get(path) === true;

const commaList: Convert = (v) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join(", ") : SKIP);

const lacks = (entry: string): Convert => (v) => (Array.isArray(v) ? !v.includes(entry) : SKIP);

const fullyTransparent: Convert = (v) => (v === 0 ? true : SKIP);

const HOTSPOT_SHAPES = ["fishing.hotspot.circleSurface", "fishing.hotspot.circleOutline", "fishing.hotspot.circleColumn"];
const WORMHOLE_SHAPES = ["fishing.wormhole.circleSurface", "fishing.wormhole.circleOutline", "fishing.wormhole.circleColumn"];
const HOTM_TOOLTIP_LINES = ["mining.hotmTotalProgress", "mining.hotmDisplayShiftCost", "mining.hotmDisplayTotalLeft"];
const HOTF_TOOLTIP_LINES = ["foraging.hotfTotalProgress", "foraging.hotfDisplayShiftCost", "foraging.hotfDisplayTotalLeft"];
const CRAFT_HELPER_HIDE_COMPLETED = ["misc.crafthelper.hideCompleted", "misc.crafthelper.rawFormatterHideCompleted"];
const SHAFT_ANNOUNCEMENT = "mining.mineshaft.shaftAnnouncement";
const CROP_FEVER_COIN_RAIN = onWith("garden.crop_fever_effect.coinRain");

const hotspotParticlesHidden: Convert = (v, src) => readAll(HOTSPOT_SHAPES, src).includes(true) && v === true;

const sharesShaftWithParty: Convert = (v, src) =>
  typeof v === "string" ? src.get(SHAFT_ANNOUNCEMENT) === true && v.toUpperCase() === "PARTY" : SKIP;

const everyShaftTitle: Convert = (v) => (v === true ? gsmSetting("mineshaft.title_types")?.options ?? SKIP : SKIP);

type OverlayAlignment = "START" | "CENTER" | "END";
type OverlayDefault = { x: number; y: number };

const OVERLAY_POSITION_KEYS = new Set(["x", "y", "scale", "alignment"]);

function isOverlayPosition(v: Record<string, unknown>): boolean {
  return finite(v.x) && finite(v.y) && Object.keys(v).every((key) => OVERLAY_POSITION_KEYS.has(key));
}

function overlayAlignment(v: unknown): OverlayAlignment {
  const name = typeof v === "string" ? v.toUpperCase() : "START";
  return name === "CENTER" || name === "END" ? name : "START";
}

function overlayPosition(unmoved: OverlayDefault): Convert {
  return (v, _, context): HudValue | typeof SKIP => {
    if (!isObject(v) || !finite(v.x) || !finite(v.y)) return SKIP;
    const scale = finite(v.scale) && v.scale > 0 ? v.scale : 1;
    const alignment = overlayAlignment(v.alignment);
    if (v.x === unmoved.x && v.y === unmoved.y && scale === 1 && alignment === "START") return SKIP;
    const fromRight = v.x < 0;
    const top = v.y < 0 ? context.screen.height + v.y : v.y;
    switch (alignment) {
      case "START":
        return hud.at(fromRight ? context.screen.width + v.x : v.x, top, scale, "TOP_LEFT");
      case "CENTER":
        return hud.at(fromRight ? context.screen.width / 2 + v.x : v.x - context.screen.width / 2, top, scale, "TOP_CENTER");
      case "END":
        return hud.at(fromRight ? v.x : v.x - context.screen.width, top, scale, "TOP_RIGHT");
    }
  };
}

const CRAFT_HELPER_OVERLAY_DEFAULT: OverlayDefault = { x: 5, y: 200 };

const rules: Rule[] = [
  r("chat.piggyRepairHelper", "piggy_bank_helper"),
  r("chat.enableSackNotification", "sack_notification"),
  r("chat.sackNotificationItems", "sack_notification.items", commaList),

  r("slayer.enableBlazeHighlight", "inferno_slayer.attunement_highlights"),
  r("slayer.highlightOwnBoss", "slayer_boss_fight.highlight_boss"),
  r("slayer.highlightMini", "slayer_boss_fight.highlight_miniboss"),
  r("slayer.highlightBigBoys", "slayer_boss_fight.highlight_big_boys", (_, src) => src.get("slayer.highlightMini") === true),

  r("fishing.enableTrophyNumbers", "trophy_fish_tracker.compact_chat"),
  r("fishing.lavaReplacement", "lava_replacement"),
  r("fishing.fixBobber", "fishing_extras.fix_bobber"),
  turnsOn("fishing.fixBobber", "fishing_extras"),
  r("fishing.bobberTime", "bobber_timer"),
  r("fishing.bobberTime", "bobber_timer.bobber_timer", as.ifTrue(true)),
  r("fishing.hideOtherBobbers", "fishing_cleanup.hide_others_bobbers"),
  turnsOn("fishing.hideOtherBobbers", "fishing_cleanup"),
  r("fishing.hotspot.warning", "fishing_spots.hotspot_gone"),
  turnsOn("fishing.hotspot.warning", "fishing_spots"),
  r("fishing.hotspot.circleSurface", "fishing_spots.hotspot_circle", anyOn(HOTSPOT_SHAPES)),
  turnsOn("fishing.hotspot.circleSurface", "fishing_spots", anyOn(HOTSPOT_SHAPES)),
  r("fishing.hotspot.hideParticles", "fishing_spots.hide_spot_particles", hotspotParticlesHidden),
  r("fishing.wormhole.warning", "fishing_spots.wormhole_gone"),
  turnsOn("fishing.wormhole.warning", "fishing_spots"),
  r("fishing.wormhole.circleSurface", "fishing_spots.wormhole_finder", anyOn(WORMHOLE_SHAPES)),
  turnsOn("fishing.wormhole.circleSurface", "fishing_spots", anyOn(WORMHOLE_SHAPES)),

  r("foraging.hotfStackSize", "hotf.hotf_levels"),
  r("foraging.hotfTotalProgress", "hotf.tooltip_details", anyOn(HOTF_TOOLTIP_LINES)),
  r("foraging.hotfReminder", "hotf.hotf_reminder"),
  r("foraging.galatea.muteThePhantoms", "galatea.silence_phantoms"),

  r("garden.pestBaitType", "pest_tracker.show_bait_type"),
  r("garden.pestWarning", "pest_tracker.pest_warning"),
  turnsOn("garden.pestWarning", "pest_tracker"),
  r("garden.crop_fever_effect.enabled", "pest_tracker.coin_rain_overlay", CROP_FEVER_COIN_RAIN),
  turnsOn("garden.crop_fever_effect.enabled", "pest_tracker", CROP_FEVER_COIN_RAIN),
  r("garden.deskPestHighlight", "garden_menus.desk_pest_highlight"),
  turnsOn("garden.deskPestHighlight", "garden_menus"),

  r("inventory.inventoryButtons", "inventory_buttons"),
  r("inventory.enabled", "item_rarity"),

  r("lore_modifiers.dungeonQuality", "dungeon_item_helpers.quality_tooltip"),
  r("lore_modifiers.enableStoragePreview", "container_preview"),
  r("lore_modifiers.enableStoragePreview", "container_preview.storage_pages", as.ifTrue(true)),
  r("lore_modifiers.museumDonation", "museum_overlay.donated_tooltip"),
  turnsOn("lore_modifiers.museumDonation", "museum_overlay"),
  r("lore_modifiers.dyeHex", "tooltip_info.dye_hex"),
  turnsOn("lore_modifiers.dyeHex", "tooltip_info"),

  r("mining.modifyCommissions", "commission_waypoints.highlight_done"),
  r("mining.modifyCommissions", "commission_waypoints.highlight_progress"),
  r("mining.chAreaWalls", "crystal_hollows.area_walls"),
  turnsOn("mining.chAreaWalls", "crystal_hollows"),
  r("mining.puzzlerSolver", "dwarven_solvers.puzzler_solver"),
  turnsOn("mining.puzzlerSolver", "dwarven_solvers"),
  r("mining.fetchurHelper", "dwarven_solvers.fetchur_solver"),
  turnsOn("mining.fetchurHelper", "dwarven_solvers"),
  r("mining.forgeReminder", "forge.forge_ready_alerts"),
  turnsOn("mining.forgeReminder", "forge"),
  r("mining.forgeReminderDelay", "forge.reminder_delay", as.num),
  r("mining.forgeReminderAction", "forge.reminder_action", as.map({ WARP: "Warp to Forge", CALL_FRED: "Call Fred", BOTH: "Both" })),
  r("mining.forgeReminderBusy", "forge.skip_when_busy"),
  r("mining.hotmStackSize", "hotm_helper.show_levels"),
  turnsOn("mining.hotmStackSize", "hotm_helper"),
  r("mining.hotmTotalProgress", "hotm_helper.powder_tooltip", anyOn(HOTM_TOOLTIP_LINES)),
  turnsOn("mining.hotmTotalProgress", "hotm_helper", anyOn(HOTM_TOOLTIP_LINES)),
  r("mining.hotmReminder", "hotm_helper.upgrade_reminder"),
  turnsOn("mining.hotmReminder", "hotm_helper"),
  r("mining.metalDetectorSolver", "metal_detector"),
  r("mining.showTitleOnFind", "metal_detector.found_alert"),
  r("mining.scatha.wormAnnouncer", "scatha"),
  r("mining.scatha.wormAnnouncer", "scatha.spawn_alert"),
  r("mining.scatha.wormCooldown", "scatha"),
  r("mining.scatha.wormCooldown", "scatha.cooldown_alert"),
  r("mining.scatha.replacePetMessage", "scatha"),
  r("mining.scatha.replacePetMessage", "scatha.replace_pet_message"),
  r("mining.scatha.petDropTitle", "scatha"),
  r("mining.scatha.petDropTitle", "scatha.pet_drop_alert"),
  r(SHAFT_ANNOUNCEMENT, "mineshaft.announce_type"),
  turnsOn(SHAFT_ANNOUNCEMENT, "mineshaft"),
  r("mining.mineshaft.shaftAnnounceType", "mineshaft.share_shaft", sharesShaftWithParty),
  r("mining.mineshaft.showTitle", "mineshaft.title_types", everyShaftTitle, [SHAFT_ANNOUNCEMENT]),
  r("mining.mineshaft.corpseWaypoint", "mineshaft.corpse_waypoints"),
  turnsOn("mining.mineshaft.corpseWaypoint", "mineshaft"),
  r("mining.mineshaft.keyAnnouncement", "mineshaft.missing_keys_alert"),

  r("hotkeys.enabled", "command_hotkeys"),

  r("gambling.dungeonsGambling", "gambling_helper"),
  r("gambling.dungeonsGambling", "gambling_helper.chest_spin", as.ifTrue("obsidian and bedrock", "off")),
  r("gambling.vanguardGambling", "gambling_helper"),
  r("gambling.vanguardGambling", "gambling_helper.vanguard_corpse"),
  r("gambling.vanguardHideChat", "gambling_helper.vanguard_hide_chat"),
  r("gambling.vanguardTime", "gambling_helper.spin_seconds", as.num, ["gambling.vanguardGambling"]),
  r("gambling.dungeonTime", "gambling_helper.spin_seconds", as.num, ["gambling.dungeonsGambling"]),

  ...["environmental.hideLightning", "misc.hideLightning"].flatMap((path) => [
    r(path, "no_render.lightning"),
    turnsOn(path, "no_render"),
  ]),
  r("misc.hideEntityFire", "no_render.entity_fire"),
  turnsOn("misc.hideEntityFire", "no_render"),
  r("misc.transparentArmorSelf", "no_render.own_armor", fullyTransparent),
  turnsOn("misc.transparentArmorSelf", "no_render", fullyTransparent),
  r("misc.transparentArmorOthers", "no_render.others_armor", fullyTransparent),
  turnsOn("misc.transparentArmorOthers", "no_render", fullyTransparent),
  r("misc.previousServer", "previous_servers.warn_rejoin"),
  turnsOn("misc.previousServer", "previous_servers"),
  r("misc.previousServerTime", "previous_servers.warn_window", as.scale(1 / 60)),
  r("misc.anvilHelper", "anvil_helper.highlight_matches"),
  turnsOn("misc.anvilHelper", "anvil_helper"),
  r("misc.itemStarStacksize", "item_badges.stars"),
  r("misc.showHiddenPetCandy", "pet_extras.candy_count"),

  r("misc.crafthelper.enabled", "craft_helper"),
  r("misc.crafthelper.quickSet", "craft_helper.quick_set"),
  r("misc.crafthelper.hideCompleted", "craft_helper.hide_completed", anyOn(CRAFT_HELPER_HIDE_COMPLETED)),
  r("misc.crafthelper.disallowedSources", "craft_helper.count_sacks", lacks("SACKS")),
  r("misc.crafthelper.disallowedSources", "craft_helper.count_storage", lacks("STORAGE")),

  r("overlays.craftHelper", "craft_helper.hud", overlayPosition(CRAFT_HELPER_OVERLAY_DEFAULT)),
];

const HOTKEYS = "data/hotkeys";
const STORAGE_VERSION = "@skyocean:version";
const STORAGE_DATA = "@skyocean:data";

const leadingSlashes = new RegExp("^/+");

function cleanCommand(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  return raw.trim().replace(leadingSlashes, "").trim() || undefined;
}

function namedKey(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const name = raw.toLowerCase();
  if (name === "key.keyboard.unknown") return undefined;
  return name.startsWith("key.keyboard.") || name.startsWith("key.mouse.") ? name : undefined;
}

function plainHotkey(entry: unknown): PortableHotkey | undefined {
  if (!isObject(entry) || entry.enabled === false) return undefined;
  const { keybind, action, condition } = entry;
  if (!isObject(keybind) || !Array.isArray(keybind.keys) || keybind.keys.length !== 1) return undefined;
  if (isObject(keybind.settings) && keybind.settings.context === "GUI") return undefined;
  if (!isObject(condition) || condition.type !== "always") return undefined;
  if (!isObject(action) || action.type !== "command") return undefined;
  const key = namedKey(keybind.keys[0]);
  const command = cleanCommand(action.command);
  return key && command ? { key, command } : undefined;
}

function groupedHotkeys(data: unknown): unknown[] | undefined {
  return isObject(data) && Array.isArray(data.hotkeys) ? data.hotkeys : undefined;
}

function storedHotkeys(path: string, data: unknown): unknown[] | undefined {
  if (Array.isArray(data)) return fileName(path) === "hotkeys.json" ? data : undefined;
  return groupedHotkeys(data);
}

const BUTTON_ROW_LENGTH = 7;
const BUTTON_ROWS = 2;
const BUTTON_TAB_PITCH = 25;
const BUTTON_TAB_INSET = 4;
const BUTTON_TOP_ROW_Y = -20;
const BUTTON_BOTTOM_ROW_Y = 2;

function vanillaIcon(item: unknown): string | undefined {
  if (typeof item !== "string") return undefined;
  const id = item.trim().toLowerCase();
  return id.startsWith("minecraft:") ? id : undefined;
}

function inventoryButtons(values: SourceValues): PortableInventoryButton[] {
  const buttons: PortableInventoryButton[] = [];
  for (let index = 0; index < BUTTON_ROW_LENGTH * BUTTON_ROWS; index++) {
    const slot = `buttons.button${index}`;
    const command = cleanCommand(values.get(`${slot}.command`));
    if (!command || values.get(`${slot}.disabled`) === true) continue;
    const bottom = index >= BUTTON_ROW_LENGTH;
    const button: PortableInventoryButton = {
      x: BUTTON_TAB_INSET + BUTTON_TAB_PITCH * (index % BUTTON_ROW_LENGTH),
      y: bottom ? BUTTON_BOTTOM_ROW_Y : BUTTON_TOP_ROW_Y,
      anchor: bottom ? "BOTTOM_LEFT" : "TOP_LEFT",
      command,
    };
    const icon = vanillaIcon(values.get(`${slot}.item`));
    if (icon) button.icon = icon;
    buttons.push(button);
  }
  return buttons;
}

function portable(values: SourceValues): PortableData {
  const stored = values.get(HOTKEYS);
  const hotkeys = Array.isArray(stored) ? stored : [];
  return {
    hotkeys: hotkeys.map(plainHotkey).filter((hotkey): hotkey is PortableHotkey => hotkey !== undefined),
    inventoryButtons: values.get("inventory.inventoryButtons") === true ? inventoryButtons(values) : [],
  };
}

function isConfig(json: Record<string, unknown>): boolean {
  if (!("rconfig:version" in json)) return false;
  const { misc, mining, overlays } = json;
  const marks = [
    typeof json.prefixGradient === "string",
    typeof json.modifyIndicator === "string",
    isObject(json.lore_modifiers),
    isObject(misc) && isObject(misc.crafthelper),
    isObject(mining) && isObject(mining.scatha),
    isObject(overlays) && isObject(overlays.craftHelper),
  ];
  return marks.filter(Boolean).length >= 2;
}

function readStorage(path: string, json: Record<string, unknown>): Reading {
  const values: SourceValues = new Map();
  const hotkeys = storedHotkeys(path, json[STORAGE_DATA]);
  if (hotkeys) values.set(HOTKEYS, hotkeys);
  return { values };
}

export const skyocean: Source = {
  id: "skyocean",
  label: "SkyOcean",
  where: "config/skyocean/config.jsonc and config/skyocean/data/hotkeys.json",
  read({ path, json }) {
    if (!isObject(json)) return undefined;
    if (STORAGE_VERSION in json && STORAGE_DATA in json) return readStorage(path, json);
    if (!isConfig(json)) return undefined;
    return { values: flattenObject(json, isOverlayPosition), version: String(json["rconfig:version"]) };
  },
  rules,
  portable,
  ignoresUnmapped: (path) => path.startsWith("buttons."),
};
