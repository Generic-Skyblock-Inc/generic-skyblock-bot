import { gsmFeatures, type FileStatus } from "./engine.js";
import { DEFAULT_WINDOW_TEXT, missingFiles, whereFiles } from "./guide.js";
import type { Outcome } from "./run.js";
import { windowText, type Window } from "./screen.js";
import { sources } from "./sources/index.js";

export type ReplyFile = { attachment: Buffer; name: string };
export type ReplyEmbed = { title: string; description: string; fields: { name: string; value: string }[] };
export type Reply = { content: string; embeds: ReplyEmbed[]; files: ReplyFile[] };
export type ReplyNotes = { unreadableWindow?: string };

const CONTENT_LIMIT = 2000;
const FIELD_LIMIT = 1024;
const SHOWN_FILES = 12;
const SHOWN_FEATURES = 15;
const SHARE_CODE_FILE = "gsm-share-code.txt";

const SETUP_NAMES: Record<string, string> = {
  shortcuts: "shortcut",
  hotkeys: "hotkey",
  "chat-tabs": "chat tab",
  "inventory-buttons": "inventory button",
  "item-favourites": "item favourite",
  "waypoint-groups": "waypoint group",
  "dungeon-waypoints": "dungeon waypoint",
  "secret-routes": "secret route",
};

function howToLoad(codeInFile: boolean): string {
  return [
    codeInFile
      ? `1. Open \`${SHARE_CODE_FILE}\` below, select everything in it and copy it.`
      : "1. Copy the share code above. The copy button is in the corner of the code box.",
    "2. Start Minecraft with GSM and join any world or server.",
    "3. Run `/gsm config paste`. It reads the code from your clipboard.",
    "4. Run `/gsm hud` to check where your HUD widgets landed and drag them if needed.",
    "",
    "**This replaces your whole GSM config.** Features not in the code go back to default.",
    "`/gsm config undo` puts your old config back.",
    "`config.json` is the same settings as a file. Copying its text works with `/gsm config paste` too.",
  ].join("\n");
}

const cut = (text: string, max: number) => (text.length > max ? text.slice(0, max - 3) + "..." : text);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function fitLines(items: string[], max = FIELD_LIMIT): string {
  const out: string[] = [];
  let length = 0;
  for (let i = 0; i < items.length; i++) {
    const more = `and ${items.length - i} more`;
    const reserve = i < items.length - 1 ? more.length + 1 : 0;
    if (length + items[i].length + 1 + reserve > max) {
      out.push(more);
      break;
    }
    out.push(items[i]);
    length += items[i].length + 1;
  }
  return out.join("\n") || "none";
}

function explained(note: string, items: string[]): string {
  const prefix = `-# ${note}\n`;
  return prefix + fitLines(items, FIELD_LIMIT - prefix.length);
}

function statusLine(status: FileStatus): string {
  const name = cut(status.path, 80);
  if (!status.source) return `**${name}**: skipped, ${status.refused}`;
  return `**${name}**: ${status.source.label}${status.version ? ` (version ${cut(status.version, 30)})` : ""}`;
}

export function buildReply(outcome: Outcome, window: Window, notes: ReplyNotes = {}): Reply {
  const shown = outcome.statuses.slice(0, SHOWN_FILES).map(statusLine);
  if (outcome.statuses.length > SHOWN_FILES) shown.push(`and ${outcome.statuses.length - SHOWN_FILES} more files`);
  if (outcome.unrecognised) shown.push(`${plural(outcome.unrecognised, "other file")} in the zip belonged to no supported mod`);

  const result = outcome.result;
  if (!result || outcome.shareCode === undefined || outcome.configText === undefined) {
    const lines = [
      ...shown,
      "",
      "Nothing to convert. None of these is a config file of a supported mod.",
      "Run `/convert` with no file for a step by step guide. The main file of each mod:",
      whereFiles(),
    ];
    return { content: cut(lines.join("\n"), CONTENT_LIMIT), embeds: [], files: [] };
  }

  const settingsPerFeature = new Map<string, number>();
  for (const applied of result.applied) {
    const [featureId, settingId] = applied.to.split(".", 2);
    settingsPerFeature.set(featureId, (settingsPerFeature.get(featureId) ?? 0) + (settingId ? 1 : 0));
  }
  const featureName = (id: string) => gsmFeatures.get(id)?.name ?? id;

  const summary = [`Carried over **${plural(result.applied.length, "setting")}** into **${plural(settingsPerFeature.size, "GSM feature")}**.`];
  const setups = result.setupSummary.filter((s) => s.kept > 0).map((s) => plural(s.kept, SETUP_NAMES[s.id] ?? s.id));
  if (setups.length) summary.push(`Also carried over ${setups.join(", ")}. These replace the ones you have in GSM.`);
  if (notes.unreadableWindow !== undefined) {
    summary.push(`Couldn't read the window size \`${cut(notes.unreadableWindow.replaceAll("`", "'"), 40)}\`, write it like \`1920x1080 gui 2\`. Used ${DEFAULT_WINDOW_TEXT}.`);
  } else if (result.screenUsed) {
    summary.push(`HUD positions were placed for a ${windowText(window)} window. If yours is different, convert again and fill in the window size.`);
  }

  const head = [...shown, "", ...summary].join("\n");
  const block = `\n**Share code**\n\`\`\`\n${outcome.shareCode}\n\`\`\``;
  const files: ReplyFile[] = [];
  const codeInFile = head.length + block.length > CONTENT_LIMIT;
  let content: string;
  if (!codeInFile) content = head + block;
  else {
    content = cut(head, CONTENT_LIMIT - 80) + `\n**Share code** is in \`${SHARE_CODE_FILE}\`.`;
    files.push({ attachment: Buffer.from(outcome.shareCode + "\n"), name: SHARE_CODE_FILE });
  }
  files.push({ attachment: Buffer.from(outcome.configText), name: "config.json" });

  const features = [...settingsPerFeature.entries()].map(([id, count]) => {
    const on = result.config[id]?.enabled;
    const state = on === true ? " **on**" : on === false ? " off" : "";
    return `${featureName(id)}${state}${count ? `, ${plural(count, "setting")}` : ""}`;
  });
  const listed = features.slice(0, SHOWN_FEATURES);
  if (features.length > SHOWN_FEATURES) listed.push(`and ${features.length - SHOWN_FEATURES} more in config.json`);
  const fields = [{ name: `Converted Features (${features.length})`, value: fitLines(listed) }];
  const missing = missingFiles(outcome.statuses);
  if (missing.length) {
    fields.push({ name: "Not in Your Upload", value: explained("Convert again with these added to carry them over too.", missing) });
  }
  if (result.problems.length) {
    fields.push({
      name: `Could Not Be Used (${result.problems.length})`,
      value: explained(
        "GSM doesn't accept these values, so they stay at GSM's default.",
        result.problems.map((p) => `\`${cut(p.from, 60)}\` to ${featureName(p.to.split(".")[0])}: ${cut(p.reason, 80)}`),
      ),
    });
  }
  if (result.unmapped.length) {
    const labels = new Map(sources.map((s) => [s.id, s.label]));
    fields.push({
      name: `No GSM Match (${result.unmapped.length})`,
      value: explained(
        "GSM has nothing like these, there is nothing to do about them.",
        result.unmapped.map((u) => `\`${cut(u.path, 70)}\` (${labels.get(u.mod) ?? u.mod})`),
      ),
    });
  }
  return { content, embeds: [{ title: "Load It in Game", description: howToLoad(codeInFile), fields }], files };
}
