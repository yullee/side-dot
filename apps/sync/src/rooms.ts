import type { IncomingMessage } from "node:http";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocket } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

import { getDocumentOrganizationId } from "@side-dot/db";
import { FRAGMENT_NAME, UUID } from "@side-dot/shared";

import { verifyToken } from "./auth.ts";
import { RoomIssues } from "./issues.ts";
import { bindState, markEdited, writeState } from "./persistence.ts";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const PING_INTERVAL_MS = 30_000; // 30 seconds
const CLOSE_POLICY_VIOLATION = 1008;
const CLOSE_INTERNAL_ERROR = 1011;
const CLOSE_UNAUTHORIZED = 4401;
const CLOSE_NOT_FOUND = 4404;

type Rejection = { code: number; reason: string };

type Connection = {
  userId: string;
  clientIds: Set<number>;
};

type Room = {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Map<WebSocket, Connection>;
  ready: Promise<void>;
  loadError?: Rejection;
  issues?: RoomIssues;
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

      const content = doc.getXmlFragment(FRAGMENT_NAME) as Y.AbstractType<any>;
      doc.on("afterTransaction", (transaction) => {
        if (!(transaction.origin instanceof WebSocket)) return;
        const userId = room.conns.get(transaction.origin)?.userId;
        if (userId && transaction.changedParentTypes.has(content)) {
          markEdited(name, userId);
        }
      });

      doc.on("update", (update: Uint8Array) => {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.writeUpdate(encoder, update);
        broadcast(room, encoding.toUint8Array(encoder));
      });

      if (rooms.get(name) === room) room.issues = new RoomIssues(name, doc);
    });

  awareness.on(
    "update",
    ({ added, updated, removed }: AwarenessChanges, origin: unknown) => {
      const ids =
        origin instanceof WebSocket
          ? room.conns.get(origin)?.clientIds
          : undefined;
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
  const connection = room.conns.get(conn);
  if (!connection) return;

  room.conns.delete(conn);
  awarenessProtocol.removeAwarenessStates(
    room.awareness,
    [...connection.clientIds],
    null,
  );
  if (room.conns.size > 0) return;

  rooms.delete(name);
  room.issues?.destroy();
  const done: Promise<void> = room.ready
    .then(() => writeState(name))
    .finally(() => {
      room.doc.destroy();
      if (closing.get(name) === done) closing.delete(name);
    });
  closing.set(name, done);
}

async function authorize(
  name: string,
  token: string | null,
): Promise<Rejection | { userId: string }> {
  const claims = await verifyToken(token, name);
  if (!claims) return { code: CLOSE_UNAUTHORIZED, reason: "unauthorized" };

  // The document must still be in that organization
  const organizationId = await getDocumentOrganizationId(name);
  if (organizationId === null) {
    return { code: CLOSE_NOT_FOUND, reason: "document not found" };
  }
  if (organizationId !== claims.organizationId) {
    return { code: CLOSE_UNAUTHORIZED, reason: "unauthorized" };
  }
  return { userId: claims.userId };
}

export function handleConnection(conn: WebSocket, req: IncomingMessage) {
  conn.binaryType = "arraybuffer";

  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.pathname.slice(1);
  if (!UUID.test(path)) {
    conn.close(CLOSE_POLICY_VIOLATION, "invalid document id");
    return;
  }

  // UUIDs are case-insensitive
  const name = path.toLowerCase();

  let room: Room | undefined;
  const joined: Promise<Room | null> = authorize(
    name,
    url.searchParams.get("token"),
  )
    .catch((err): Rejection => {
      console.error(`[auth] room=${name} failed`, err);
      return { code: CLOSE_INTERNAL_ERROR, reason: "failed to authorize" };
    })
    .then(async (result) => {
      if ("code" in result) {
        conn.close(result.code, result.reason);
        return null;
      }
      // The client may have disconnected during authorize
      if (conn.readyState !== WebSocket.OPEN) return null;

      room = getRoom(name);
      room.conns.set(conn, { userId: result.userId, clientIds: new Set() });
      await room.ready;
      if (room.loadError) {
        conn.close(room.loadError.code, room.loadError.reason);
        return null;
      }
      if (room.conns.has(conn)) sendInitialState(room, conn);
      return room;
    });

  conn.on("message", async (data) => {
    const room = await joined;
    if (!room || !room.conns.has(conn)) return;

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
    if (room) removeConnection(name, room, conn);
  });
}
