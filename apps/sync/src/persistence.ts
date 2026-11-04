import * as Y from "yjs";
import { loadDocument, saveDocument } from "@side-dot/db";

const DEBOUNCE_TIME = 2_000; // 2 seconds
const MAX_WAIT_TIME = 10_000; // 10 seconds

type Room = {
  doc: Y.Doc;
  timer?: NodeJS.Timeout;
  dirtySince?: number;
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

  room.saving = room.saving
    .then(async () => {
      const state = Y.encodeStateAsUpdate(room.doc);
      await saveDocument(name, state);
      console.log(`[save] room=${name} bytes=${state.byteLength}`);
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

export async function bindState(name: string, ydoc: Y.Doc): Promise<boolean> {
  try {
    const stored = await loadDocument(name);
    if (stored) {
      Y.applyUpdate(ydoc, stored);
      console.log(`[load] room=${name} bytes=${stored.byteLength}`);
    } else {
      console.log(`[load] room=${name} new`);
    }
  } catch (err) {
    console.error(`[load] room=${name} failed`, err);
    return false;
  }

  rooms.set(name, { doc: ydoc, saving: Promise.resolve() });
  ydoc.on("update", () => {
    schedule(name);
  });
  return true;
}

export async function writeState(name: string) {
  await flush(name);
  rooms.delete(name);
}

export async function flushAll() {
  await Promise.all([...rooms.keys()].map(flush));
}
