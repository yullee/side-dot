import type { Node } from "prosemirror-model";
import type { WebsocketProvider } from "y-websocket";

import {
  TITLE_NODE,
  type PresenceState,
  type PresenceUser,
} from "@side-dot/shared";

export type Awareness = WebsocketProvider["awareness"];

export type Person = {
  user: PresenceUser;
  editing: boolean;
  section: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function readPresence(state: unknown): PresenceState | null {
  if (!isRecord(state) || !isRecord(state.user)) return null;
  const { id, name, avatarUrl } = state.user;
  if (typeof id !== "string" || typeof name !== "string") return null;
  return {
    user: {
      id,
      name,
      avatarUrl:
        typeof avatarUrl === "string" && avatarUrl.startsWith("https://")
          ? avatarUrl
          : null,
    },
    section: typeof state.section === "string" ? state.section : null,
    cursor: isRecord(state.cursor)
      ? { anchor: state.cursor.anchor, head: state.cursor.head }
      : null,
  };
}

export function lastUpdated(awareness: Awareness, clientId: number): number {
  return awareness.meta.get(clientId)?.lastUpdated ?? 0;
}

export function collectPeople(
  awareness: Awareness,
  localUserId: string,
): Person[] {
  const people = new Map<string, Person>();
  const cursorAt = new Map<string, number>();
  awareness.getStates().forEach((state, clientId) => {
    const presence = readPresence(state);
    if (!presence || presence.user.id === localUserId) return;

    const { id } = presence.user;
    let person = people.get(id);
    if (!person) {
      person = {
        user: presence.user,
        editing: false,
        section: null,
      };
      people.set(id, person);
    }
    const at = lastUpdated(awareness, clientId);
    if (presence.cursor && at > (cursorAt.get(id) ?? -1)) {
      person.editing = true;
      person.section = presence.section;
      cursorAt.set(id, at);
    }
  });
  return [...people.values()];
}

export function bindPresence(
  awareness: Awareness,
  user: PresenceUser,
  onChange: (people: Person[]) => void,
): () => void {
  awareness.setLocalStateField("user", user);

  const update = () => onChange(collectPeople(awareness, user.id));
  awareness.on("change", update);
  update();

  return () => {
    awareness.off("change", update);
    onChange([]);
  };
}

export function sectionAt(doc: Node, pos: number): string | null {
  const index = Math.min(doc.resolve(pos).index(0), doc.childCount - 1);
  let section: string | null = null;
  for (let i = 0; i <= index; i++) {
    const node = doc.child(i);
    if (node.type.name === TITLE_NODE) section = null;
    else if (node.type.name === "heading") {
      section = node.textContent.trim() || null;
    }
  }
  return section;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function describePerson({ user, editing, section }: Person): string {
  if (!editing) return `${user.name} · Viewing`;
  return section
    ? `${user.name} · Editing ${section}`
    : `${user.name} · Editing`;
}
