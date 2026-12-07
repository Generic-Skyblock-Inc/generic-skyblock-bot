import { fileName, type FileStatus, type SourceId } from "./engine.js";
import { sources } from "./sources/index.js";

export type GuideFile = { name: string; folder: string; carries: string; needed?: boolean };

export type ModGuide = {
  files: GuideFile[];
  zipFolder?: { folder: string; carries: string };
  windowMatters?: boolean;
  notes?: string[];
};

export type Page = { title: string; description: string; fields: { name: string; value: string }[] };

export const DEFAULT_WINDOW_TEXT = "1920x1080 with GUI scale 2";

export const MOD_GUIDES: Record<SourceId, ModGuide> = {
  skyhanni: {
    files: [{ name: "config.json", folder: "config/skyhanni", carries: "settings and HUD positions", needed: true }],
    notes: ["The other files in `config/skyhanni` are trackers and caches, leave them."],
  },
  skyblocker: {
    files: [
      { name: "skyblocker.json", folder: "config", carries: "settings and quick nav buttons", needed: true },
      { name: "hud_widgets.json", folder: "config/skyblocker", carries: "HUD positions" },
      { name: "shortcuts.json", folder: "config/skyblocker", carries: "command shortcuts and hotkeys" },
      { name: "waypoints.json", folder: "config/skyblocker", carries: "waypoints" },
      { name: "chat_rules.json", folder: "config/skyblocker", carries: "chat rules" },
      { name: "status_bars.json", folder: "config/skyblocker", carries: "which status bars are on" },
    ],
    windowMatters: true,
    notes: [
      "Pick the files one by one. The whole `config/skyblocker` folder is too big to send.",
      "A file that isn't there means you never used that part of Skyblocker, skip it.",
      "GSM has room for three chat rules of each kind, so only the first three carry over.",
    ],
  },
  odin: {
    files: [{ name: "odin-config.json", folder: "config/odin", carries: "settings, HUD positions and command keybinds", needed: true }],
    windowMatters: true,
  },
  noamm: {
    files: [
      { name: "config.json", folder: "config/NoammAddons", carries: "settings and HUD positions", needed: true },
      { name: "commandShortcuts.json", folder: "config/NoammAddons", carries: "command shortcuts" },
    ],
    windowMatters: true,
  },
  nofrills: {
    files: [
      { name: "Configuration.json", folder: "config/NoFrills", carries: "settings, HUD positions, shortcuts, hotkeys and inventory buttons", needed: true },
    ],
    windowMatters: true,
  },
  firmament: {
    files: [],
    zipFolder: { folder: "config/firmament", carries: "settings, HUD positions, macros and inventory buttons" },
    notes: ["Firmament keeps every feature in its own small file, so it needs the whole folder."],
  },
  skyocean: {
    files: [
      { name: "config.jsonc", folder: "config/skyocean", carries: "settings, overlay positions and inventory buttons", needed: true },
      { name: "hotkeys.json", folder: "config/skyocean/data", carries: "hotkeys" },
    ],
    windowMatters: true,
    notes: ["`hotkeys.json` only exists if you made hotkeys in SkyOcean."],
  },
  feesh: {
    files: [
      { name: "config.jsonc", folder: "config/feesh", carries: "settings", needed: true },
      { name: "overlayCoordsData.json", folder: "config/feesh", carries: "HUD positions" },
      { name: "data.json", folder: "config/feesh", carries: "how each tracker is shown" },
    ],
    windowMatters: true,
  },
  sba: {
    files: [{ name: "configurations.json", folder: "config/skyblockaddons", carries: "settings, colors and HUD positions", needed: true }],
  },
  sbo: {
    files: [
      { name: "config.jsonc", folder: "config/sbo", carries: "settings", needed: true },
      { name: "overlayData.json", folder: "config/sbo", carries: "HUD positions" },
    ],
  },
};

const OPEN_CONFIG_FOLDER = [
  "**From the game:** Options, Resource Packs, Open Pack Folder. Go up one folder and open `config`.",
  "**Prism Launcher or MultiMC:** right click the instance, Folder, open `minecraft` or `.minecraft`, then `config`.",
  "**Modrinth App:** open the instance, press the folder button, then `config`.",
  "**CurseForge:** right click the profile, Open Folder, then `config`.",
  "**Minecraft Launcher:** `%appdata%\\.minecraft\\config` on Windows, `~/Library/Application Support/minecraft/config` on Mac, `~/.minecraft/config` on Linux.",
].join("\n");

const HOW_TO_ZIP = "Right click the folder and pick Compress to ZIP file on Windows or Compress on Mac and Linux.";

export function isSourceId(id: string | undefined): id is SourceId {
  return !!id && Object.hasOwn(MOD_GUIDES, id);
}

const labelOf = (id: SourceId) => sources.find((s) => s.id === id)?.label ?? id;

export function mainFile(id: SourceId): string {
  const guide = MOD_GUIDES[id];
  if (guide.zipFolder) return `${guide.zipFolder.folder} as a zip`;
  const needed = guide.files.find((f) => f.needed) ?? guide.files[0];
  return `${needed.folder}/${needed.name}`;
}

export function modChoices(): { id: SourceId; label: string; description: string }[] {
  return sources.map((s) => ({ id: s.id, label: s.label, description: mainFile(s.id) }));
}

export function whereFiles(): string {
  return sources.map((s) => `**${s.label}**: \`${mainFile(s.id)}\``).join("\n");
}

function fileLines(guide: ModGuide): string {
  if (guide.zipFolder) {
    return [
      `Zip the whole \`${guide.zipFolder.folder.split("/").pop()}\` folder inside \`config\`. ${HOW_TO_ZIP}`,
      `It holds ${guide.zipFolder.carries}.`,
    ].join("\n");
  }
  return guide.files.map((f) => `\`${f.name}\` in \`${f.folder}\`${f.needed ? " **(needed)**" : ""}: ${f.carries}`).join("\n");
}

export function homePage(): Page {
  return {
    title: "GSM Config Converter",
    description: [
      "Moves your setup from another SkyBlock mod into GSM: which features are on, their settings, HUD positions, shortcuts and hotkeys.",
      "",
      "**How it works**",
      "1. Pick the mod you are coming from in the menu below.",
      "2. You see which files to grab and where they are.",
      "3. Upload them here and get a share code.",
      "4. Run `/gsm config paste` in game.",
      "",
      "Used several mods? Go through the files for each one, then upload them all together. Everything is merged into one config.",
      "Already have your files? Press **Upload Files**.",
    ].join("\n"),
    fields: [],
  };
}

export function modPage(id: SourceId): Page {
  const guide = MOD_GUIDES[id];
  const label = labelOf(id);
  const upload = [
    `Press **Upload Files** below and add ${guide.zipFolder ? "the zip" : "them"}. Files from other mods can go in the same upload, everything is merged into one config.`,
  ];
  if (guide.windowMatters) {
    upload.push(
      `HUD positions from ${label} depend on your window size. Fill in the window field if you don't play at ${DEFAULT_WINDOW_TEXT}.`,
      "The window size is your monitor resolution when you play fullscreen. GUI scale is in Options, Video Settings.",
    );
  }
  const notes = [
    ...(guide.notes ?? []),
    "HUD widgets you never moved keep GSM's own position.",
    "Settings GSM has no match for are listed after the conversion, nothing breaks.",
  ];
  return {
    title: `Converting from ${label}`,
    description: `Do this in the Minecraft instance you used ${label} in. Your old mod's files are only read, nothing in them changes.`,
    fields: [
      { name: "1. Open your config folder", value: OPEN_CONFIG_FOLDER },
      { name: guide.zipFolder ? "2. Zip this folder" : "2. Grab these files", value: fileLines(guide) },
      { name: "3. Upload", value: upload.join("\n") },
      { name: "4. Load it in game", value: "You get a share code. Copy it, then run `/gsm config paste` in Minecraft with GSM installed." },
      { name: "Good to know", value: notes.map((n) => `- ${n}`).join("\n") },
    ],
  };
}

export function missingFiles(statuses: FileStatus[]): string[] {
  const lines: string[] = [];
  for (const source of sources) {
    const sent = new Set(statuses.filter((s) => s.source?.id === source.id).map((s) => fileName(s.path)));
    if (!sent.size) continue;
    const missing = MOD_GUIDES[source.id].files.filter((f) => !sent.has(f.name.toLowerCase()));
    if (missing.length) lines.push(`**${source.label}**: ${missing.map((f) => `\`${f.name}\` (${f.carries})`).join(", ")}`);
  }
  return lines;
}
