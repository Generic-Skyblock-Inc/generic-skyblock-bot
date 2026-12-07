import type { Source } from "../engine.js";
import { feesh } from "./feesh.js";
import { firmament } from "./firmament.js";
import { noamm } from "./noamm.js";
import { nofrills } from "./nofrills.js";
import { odin } from "./odin.js";
import { sba } from "./sba.js";
import { sbo } from "./sbo.js";
import { skyblocker } from "./skyblocker.js";
import { skyhanni } from "./skyhanni.js";
import { skyocean } from "./skyocean.js";

export const sources: Source[] = [skyhanni, skyblocker, odin, noamm, nofrills, firmament, skyocean, feesh, sba, sbo];
