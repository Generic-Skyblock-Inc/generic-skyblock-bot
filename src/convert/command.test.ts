import { test } from "node:test";
import assert from "node:assert/strict";
import { MessageFlags, PermissionFlagsBits } from "discord.js";
import { convertCommand, convertPanelCommand } from "../commands/convert.js";
import { sources } from "./sources/index.js";

type Sent = { method: string; payload: any };
type FakeFile = { name: string; size: number; url: string };

const json = (value: unknown) => JSON.parse(JSON.stringify(value));

function recorder() {
  const sent: Sent[] = [];
  const record = (method: string) => async (payload: any) => void sent.push({ method, payload: method === "showModal" ? payload.toJSON() : json(payload) });
  return { sent, reply: record("reply"), deferReply: record("deferReply"), editReply: record("editReply"), update: record("update"), showModal: record("showModal") };
}

function slash(files: Record<string, FakeFile>, screen: string | null = null) {
  const calls = recorder();
  return { ...calls, fake: { ...calls, options: { getAttachment: (name: string) => files[name] ?? null, getString: () => screen } } as any };
}

function component(values?: string[]) {
  const calls = recorder();
  return { ...calls, fake: { ...calls, values, isStringSelectMenu: () => !!values } as any };
}

function modalSubmit(files: FakeFile[], window: string) {
  const calls = recorder();
  const uploaded = new Map(files.map((file, index) => [String(index), file]));
  return { ...calls, fake: { ...calls, fields: { getUploadedFiles: () => uploaded, getTextInputValue: () => window } } as any };
}

const customIds = (payload: any): string[] => payload.components.flatMap((row: any) => row.components.map((c: any) => c.custom_id));

test("the command takes five files and a screen, all optional", () => {
  const data = convertCommand.data.toJSON() as { name: string; options: { name: string; required?: boolean }[] };
  assert.equal(data.name, "convert");
  assert.deepEqual(data.options.map((o) => o.name), ["file1", "file2", "file3", "file4", "file5", "screen"]);
  assert.ok(data.options.every((o) => !o.required));
});

test("no file opens the guide only for the caller", async () => {
  const { fake, sent } = slash({});
  await convertCommand.run(fake);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].method, "reply");
  assert.equal(sent[0].payload.flags, MessageFlags.Ephemeral);
  assert.equal(sent[0].payload.embeds[0].title, "GSM Config Converter");
  assert.deepEqual(customIds(sent[0].payload), ["convert:mod", "convert:upload"]);
  const menu = sent[0].payload.components[0].components[0];
  assert.deepEqual(menu.options.map((o: any) => o.value), sources.map((s) => s.id));
});

test("picking a mod shows its files and going back returns to the start", async () => {
  const picked = component(["feesh"]);
  await convertCommand.component!(picked.fake, ["mod"]);
  assert.equal(picked.sent[0].method, "update");
  const page = picked.sent[0].payload;
  assert.equal(page.embeds[0].title, "Converting from Feesh");
  assert.match(page.embeds[0].fields[1].value, /`overlayCoordsData\.json` in `config\/feesh`: HUD positions/);
  assert.deepEqual(customIds(page), ["convert:mod", "convert:upload", "convert:home"]);
  assert.equal(page.components[0].components[0].options.find((o: any) => o.default).value, "feesh");

  const back = component();
  await convertCommand.component!(back.fake, ["home"]);
  assert.equal(back.sent[0].payload.embeds[0].title, "GSM Config Converter");

  const unknown = component(["not-a-mod"]);
  await convertCommand.component!(unknown.fake, ["mod"]);
  assert.equal(unknown.sent[0].payload.embeds[0].title, "GSM Config Converter");
});

test("upload opens a popup with a file field and an optional window field", async () => {
  const { fake, sent } = component();
  await convertCommand.component!(fake, ["upload"]);
  assert.equal(sent[0].method, "showModal");
  const modal = sent[0].payload;
  assert.equal(modal.custom_id, "convert:files");
  const [files, window] = modal.components.map((label: any) => label.component);
  assert.deepEqual([files.custom_id, files.min_values, files.max_values, files.required], ["files", 1, 10, true]);
  assert.deepEqual([window.custom_id, window.required], ["window", false]);
  for (const label of modal.components) assert.ok(label.label.length <= 45 && label.description.length <= 100, label.label);
});

test("the panel button opens the guide privately for whoever pressed it", async () => {
  const panel = slash({});
  await convertPanelCommand.run(panel.fake);
  assert.equal(panel.sent[0].payload.flags, undefined);
  assert.deepEqual(customIds(panel.sent[0].payload), ["convert:start"]);
  const data = convertPanelCommand.data.toJSON() as { default_member_permissions: string; contexts: number[] };
  assert.equal(data.default_member_permissions, String(PermissionFlagsBits.ManageGuild));
  assert.deepEqual(data.contexts, [0]);

  const pressed = component();
  await convertCommand.component!(pressed.fake, ["start"]);
  assert.equal(pressed.sent[0].method, "reply");
  assert.equal(pressed.sent[0].payload.flags, MessageFlags.Ephemeral);
});

test("uploaded files are answered privately and a file from outside discord is never fetched", async () => {
  const { fake, sent } = modalSubmit([{ name: "odin-config.json", size: 10, url: "https://example.com/odin-config.json" }], "");
  await convertCommand.modal!(fake, ["files"]);
  assert.deepEqual(sent.map((s) => s.method), ["deferReply", "editReply"]);
  assert.equal(sent[0].payload.flags, MessageFlags.Ephemeral);
  assert.match(sent[1].payload.content, /odin-config\.json\*\*: skipped, could not read it \(not a discord attachment\)/);
  assert.match(sent[1].payload.content, /step by step guide/);

  const other = modalSubmit([], "");
  await convertCommand.modal!(other.fake, ["something-else"]);
  assert.equal(other.sent.length, 0);
});

test("a screen that cannot be read does not lose the upload", async () => {
  const { fake, sent } = slash({ file1: { name: "odin-config.json", size: 10, url: "https://example.com/x" } }, "huge");
  await convertCommand.run(fake);
  assert.deepEqual(sent.map((s) => s.method), ["deferReply", "editReply"]);
});
