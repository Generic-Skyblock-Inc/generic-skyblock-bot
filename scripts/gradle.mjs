#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const bot = resolve(here, "..");
const mod = resolve(process.env.GSM_MOD_DIR ?? resolve(bot, "../generic-skyblock-mod"));
const project = process.env.GSM_MOD_VERSION ?? "26.2";
const [mode, target] = process.argv.slice(2);

const modes = {
  catalogue: { env: "GSM_CONVERTER_CATALOGUE", fallback: resolve(bot, "src/convert/gsm-catalogue.json") },
  verify: { env: "GSM_CONVERTER_VERIFY", fallback: resolve(bot, "preview/convert") },
};
const chosen = modes[mode];
if (!chosen) {
  console.error("usage: node scripts/gradle.mjs catalogue [out.json] | verify [folder with share code .txt files]");
  process.exit(2);
}
if (!existsSync(resolve(mod, "gradlew"))) {
  console.error(`no gsm checkout at ${mod}, set GSM_MOD_DIR`);
  process.exit(2);
}

const run = spawnSync(
  "nice",
  ["-n", "10", "./gradlew", `:${project}:test`, "--tests", "dev.gsm.ConverterProbe", "--max-workers=2", "-I", resolve(here, "gradle/init.gradle"), "--console=plain", "-q"],
  {
    cwd: mod,
    stdio: "inherit",
    env: {
      ...process.env,
      GSM_CONVERTER_PROBE_SOURCES: resolve(here, "gradle"),
      GSM_CONVERTER_PROBE_PROJECT: project,
      [chosen.env]: resolve(target ?? chosen.fallback),
    },
  },
);
process.exit(run.status ?? 1);
