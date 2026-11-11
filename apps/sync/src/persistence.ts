import * as Y from "yjs";

import { getDocumentState, updateDocumentState } from "@side-dot/db";
import { FRAGMENT_NAME } from "@side-dot/shared";

import { extractIssueIds } from "./issues.ts";
import { extractTitle } from "./title.ts";

const DEBOUNCE_TIME = 2_000; // 2 seconds
const MAX_WAIT_TIME = 10_000; // 10 seconds

type Room = {
  doc: Y.Doc;
  timer?: NodeJS.Timeout;
  dirtySince?: number;
  edit?: { userId: string; at: Date };
  saving: Promise<void>;
};

const rooms = new Map<string, Room>();

function flush(name: string) {
  const room = rooms.get(name);
  if (!room) return Promise.resolve();
  if (room.dirtySince === undefined) return room.saving;

  clearTimeout(room.timer);
  room.timer = undefined;
  room.dirtySince = undefined;
  const edit = room.edit;
  room.edit = undefined;

  room.saving = room.saving
    .then(async () => {
      const state = Y.encodeStateAsUpdate(room.doc);
      const updated = await updateDocumentState(name, {
        state,
        title: extractTitle(room.doc),
        issueIds: [...extractIssueIds(room.doc.getXmlFragment(FRAGMENT_NAME))],
        edit,
      });
      if (updated) {
        console.log(`[save] room=${name} bytes=${state.byteLength}`);
      } else {
        console.warn(`[save] room=${name} skipped, document no longer exists`);
      }
    })
    .catch((err) => {
      console.error(`[save] room=${name} failed`, err);
    });

  return room.saving;
}

function schedule(name: string) {
  const room = rooms.get(name);
  if (!room) return;

  const now = Date.now();
  room.dirtySince ??= now;
  const untilMax = MAX_WAIT_TIME - (now - room.dirtySince);
  const delay = Math.max(0, Math.min(DEBOUNCE_TIME, untilMax));

  clearTimeout(room.timer);
  room.timer = setTimeout(() => void flush(name), delay);
}

export type BindResult = "loaded" | "missing" | "failed";

export async function bindState(
  name: string,
  ydoc: Y.Doc,
): Promise<BindResult> {
  try {
    const stored = await getDocumentState(name);
    if (!stored) {
      console.warn(`[load] room=${name} not found`);
      return "missing";
    }
    Y.applyUpdate(ydoc, stored);
    console.log(`[load] room=${name} bytes=${stored.byteLength}`);
  } catch (err) {
    console.error(`[load] room=${name} failed`, err);
    return "failed";
  }

  rooms.set(name, { doc: ydoc, saving: Promise.resolve() });
  ydoc.on("update", () => {
    schedule(name);
  });
  return "loaded";
}

export function markEdited(name: string, userId: string) {
  const room = rooms.get(name);
  if (room) room.edit = { userId, at: new Date() };
}

export async function writeState(name: string) {
  await flush(name);
  rooms.delete(name);
}

export async function flushAll() {
  await Promise.all([...rooms.keys()].map(flush));
}
