import type { FileStatus } from "./engine.js";
import { buildReply, type Reply, type ReplyNotes } from "./reply.js";
import { convertUploads, MAX_ZIP_BYTES, type Upload } from "./run.js";
import { screenOf, type Window } from "./screen.js";

const ATTACHMENT_HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];
const FETCH_TIMEOUT_MS = 10_000;
const TOO_BIG = "too big, at most 10 MB";

export type RemoteFile = { name: string; size: number; url: string };

async function fetchAttachment(file: RemoteFile): Promise<Uint8Array> {
  const url = new URL(file.url);
  if (url.protocol !== "https:" || !ATTACHMENT_HOSTS.includes(url.hostname)) throw new Error("not a discord attachment");
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "error" });
  if (!response.ok) throw new Error(`http ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_ZIP_BYTES) throw new Error(TOO_BIG);
  return bytes;
}

export async function convertRemoteFiles(
  files: RemoteFile[],
  window: Window,
  notes: ReplyNotes = {},
  fetchFile: (file: RemoteFile) => Promise<Uint8Array> = fetchAttachment,
): Promise<Reply> {
  const failed: FileStatus[] = [];
  const uploads: Upload[] = [];
  for (const file of files) {
    if (file.size > MAX_ZIP_BYTES) {
      failed.push({ path: file.name, refused: TOO_BIG });
      continue;
    }
    try {
      uploads.push({ name: file.name, bytes: await fetchFile(file) });
    } catch (error) {
      failed.push({ path: file.name, refused: `could not read it (${(error as Error).message})` });
    }
  }
  const outcome = await convertUploads(uploads, { screen: screenOf(window), guiScale: window.guiScale });
  return buildReply({ ...outcome, statuses: [...failed, ...outcome.statuses] }, window, notes);
}
