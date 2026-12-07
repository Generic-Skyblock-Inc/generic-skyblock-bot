import { test } from "node:test";
import assert from "node:assert/strict";
import { MessageFlags } from "discord.js";
import { convertCommand } from "../commands/convert.js";
import { UserError } from "../lib/api.js";

type Sent = { method: string; payload: any };

function interaction(files: Record<string, { name: string; size: number; url: string }>, screen: string | null = null) {
  const sent: Sent[] = [];
  const record = (method: string) => async (payload: any) => void sent.push({ method, payload });
  const fake = {
    options: { getAttachment: (name: string) => files[name] ?? null, getString: () => screen },
    reply: record("reply"),
    deferReply: record("deferReply"),
    editReply: record("editReply"),
  };
  return { fake: fake as any, sent };
}

test("the command takes five files and a screen", () => {
  const json = convertCommand.data.toJSON() as { name: string; options: { name: string; type: number; required?: boolean }[] };
  assert.equal(json.name, "convert");
  assert.deepEqual(json.options.map((o) => o.name), ["file1", "file2", "file3", "file4", "file5", "screen"]);
  assert.ok(json.options.every((o) => !o.required));
});

test("no file shows the help only to the caller", async () => {
  const { fake, sent } = interaction({});
  await convertCommand.run(fake);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].method, "reply");
  assert.equal(sent[0].payload.flags, MessageFlags.Ephemeral);
  assert.match(sent[0].payload.content, /GSM Config Converter/);
});

test("a screen that cannot be read is a user error before anything is sent", async () => {
  const { fake, sent } = interaction({ file1: { name: "odin-config.json", size: 10, url: "https://cdn.discordapp.com/x" } }, "huge");
  await assert.rejects(convertCommand.run(fake), UserError);
  assert.equal(sent.length, 0);
});

test("a file from outside discord is never fetched and the reply stays private", async () => {
  const { fake, sent } = interaction({ file2: { name: "odin-config.json", size: 10, url: "https://example.com/odin-config.json" } });
  await convertCommand.run(fake);
  assert.deepEqual(sent.map((s) => s.method), ["deferReply", "editReply"]);
  assert.equal(sent[0].payload.flags, MessageFlags.Ephemeral);
  assert.match(sent[1].payload.content, /odin-config\.json\*\*: skipped, could not read it \(not a discord attachment\)/);
  assert.deepEqual(sent[1].payload.files, []);
});
