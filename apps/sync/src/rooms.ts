import type { IncomingMessage } from "node:http";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { WebSocket } from "ws";
import { bindState, writeState } from "./persistence.ts";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const PING_INTERVAL_MS = 30_000; // 30 seconds
const CLOSE_POLICY_VIOLATION = 1008;
const CLOSE_INTERNAL_ERROR = 1011;
// 4404 mirrors HTTP 404 Not Found
const CLOSE_NOT_FOUND = 4404;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Room = {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, Set<number>>;
  ready: Promise<void>;
  // Connections are closed with this code and reason
  loadError?: { code: number; reason: string };
};

type AwarenessChanges = {
  added: number[];
  updated: number[];
  removed: number[];
};

const rooms = new Map<string, Room>();
const closing = new Map<string, Promise<void>>();

function send(conn: WebSocket, message: Uint8Array) {
  if (conn.readyState !== WebSocket.OPEN) return;
  conn.send(message, (err) => {
    if (err) conn.close();
  });
}

function broadcast(room: Room, message: Uint8Array) {
  for (const conn of room.conns.keys()) {
    send(conn, message);
  }
}

function getRoom(name: string): Room {
  const existing = rooms.get(name);
  if (existing) return existing;

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  awareness.setLocalState(null);

  const room: Room = {
    doc,
    awareness,
    conns: new Map(),
    ready: Promise.resolve(),
  };

  room.ready = (closing.get(name) ?? Promise.resolve())
    .then(() => bindState(name, doc))
    .then((result) => {
      if (result === "missing") {
        room.loadError = {
          code: CLOSE_NOT_FOUND,
          reason: "document not found",
        };
        return;
      }
      if (result === "failed") {
        room.loadError = {
          code: CLOSE_INTERNAL_ERROR,
          reason: "failed to load document",
        };
        return;
      }

      doc.on("update", (update: Uint8Array) => {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.writeUpdate(encoder, update);
        broadcast(room, encoding.toUint8Array(encoder));
      });
    });

  awareness.on(
    "update",
    ({ added, updated, removed }: AwarenessChanges, origin: unknown) => {
      const ids =
        origin instanceof WebSocket ? room.conns.get(origin) : undefined;
      if (ids) {
        for (const id of added) ids.add(id);
        for (const id of removed) ids.delete(id);
      }

      const changed = [...added, ...updated, ...removed];
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(awareness, changed),
      );
      broadcast(room, encoding.toUint8Array(encoder));
    },
  );

  rooms.set(name, room);
  return room;
}

function handleMessage(room: Room, conn: WebSocket, data: Uint8Array) {
  const decoder = decoding.createDecoder(data);
  const encoder = encoding.createEncoder();

  switch (decoding.readVarUint(decoder)) {
    case MESSAGE_SYNC:
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, room.doc, conn);
      if (encoding.length(encoder) > 1) {
        send(conn, encoding.toUint8Array(encoder));
      }
      break;
    case MESSAGE_AWARENESS:
      awarenessProtocol.applyAwarenessUpdate(
        room.awareness,
        decoding.readVarUint8Array(decoder),
        conn,
      );
      break;
  }
}

function sendInitialState(room: Room, conn: WebSocket) {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, room.doc);
  send(conn, encoding.toUint8Array(encoder));

  const clients = [...room.awareness.getStates().keys()];
  if (clients.length === 0) return;

  const awarenessEncoder = encoding.createEncoder();
  encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(
    awarenessEncoder,
    awarenessProtocol.encodeAwarenessUpdate(room.awareness, clients),
  );
  send(conn, encoding.toUint8Array(awarenessEncoder));
}

function removeConnection(name: string, room: Room, conn: WebSocket) {
  const ids = room.conns.get(conn);
  if (!ids) return;

  room.conns.delete(conn);
  awarenessProtocol.removeAwarenessStates(room.awareness, [...ids], null);
  if (room.conns.size > 0) return;

  rooms.delete(name);
  const done: Promise<void> = room.ready
    .then(() => writeState(name))
    .finally(() => {
      room.doc.destroy();
      if (closing.get(name) === done) closing.delete(name);
    });
  closing.set(name, done);
}

export function handleConnection(conn: WebSocket, req: IncomingMessage) {
  conn.binaryType = "arraybuffer";

  const path = new URL(req.url ?? "/", "http://localhost").pathname.slice(1);
  if (!UUID.test(path)) {
    conn.close(CLOSE_POLICY_VIOLATION, "invalid document id");
    return;
  }

  // Ids are case-insensitive
  const name = path.toLowerCase();
  const room = getRoom(name);
  room.conns.set(conn, new Set());

  void room.ready.then(() => {
    if (room.loadError) {
      conn.close(room.loadError.code, room.loadError.reason);
      return;
    }
    if (room.conns.has(conn)) sendInitialState(room, conn);
  });

  conn.on("message", async (data) => {
    await room.ready;
    if (room.loadError || !room.conns.has(conn)) return;

    try {
      handleMessage(room, conn, new Uint8Array(data as ArrayBuffer));
    } catch (err) {
      console.error(`[message] room=${name} failed`, err);
    }
  });

  let alive = true;
  conn.on("pong", () => {
    alive = true;
  });
  const ping = setInterval(() => {
    if (!alive) {
      conn.terminate();
      return;
    }
    alive = false;
    conn.ping();
  }, PING_INTERVAL_MS);

  conn.on("error", (err) => {
    console.error(`[conn] room=${name} failed`, err);
  });

  conn.on("close", () => {
    clearInterval(ping);
    removeConnection(name, room, conn);
  });
}
