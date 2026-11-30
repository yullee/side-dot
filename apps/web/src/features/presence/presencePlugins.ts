import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import {
  relativePositionToAbsolutePosition,
  yCursorPlugin,
  yCursorPluginKey,
  ySyncPluginKey,
} from "y-prosemirror";
import * as Y from "yjs";

import type { PresenceUser } from "@side-dot/shared";

import {
  firstName,
  lastUpdated,
  readPresence,
  sectionAt,
  type Awareness,
} from "./presence";
import styles from "./presence.module.css";

export type GutterSlot = {
  clientId: number;
  element: HTMLElement;
  user: PresenceUser;
};

type GutterState = { decorations: DecorationSet; slots: GutterSlot[] };

const gutterKey = new PluginKey<GutterState>("presenceGutter");

function isRemote(state: unknown, localUserId: string): boolean {
  const presence = readPresence(state);
  return presence !== null && presence.user.id !== localUserId;
}

function createCaret(user: PresenceUser, clientId: number): HTMLElement {
  const caret = document.createElement("span");
  caret.className = styles.caret;
  caret.contentEditable = "false";
  caret.dataset.presenceClient = String(clientId);
  const label = document.createElement("span");
  label.className = styles.label;
  label.textContent = firstName(user.name);
  caret.append(label);
  return caret;
}

export function remoteCursors(awareness: Awareness, localUserId: string) {
  return yCursorPlugin(awareness, {
    awarenessStateFilter: (localClientId, clientId, state) =>
      clientId !== localClientId && isRemote(state, localUserId),
    cursorBuilder: createCaret,
    selectionBuilder: () => ({ class: styles.selection }),
  });
}

export function cursorLabels(awareness: Awareness) {
  return new Plugin({
    view(view) {
      const seen = new Map<number, string>();
      return {
        update() {
          const states = awareness.getStates();
          for (const clientId of seen.keys()) {
            if (!states.has(clientId)) seen.delete(clientId);
          }
          states.forEach((state, clientId) => {
            const cursor = JSON.stringify(readPresence(state)?.cursor ?? null);
            if (seen.get(clientId) === cursor) return;
            seen.set(clientId, cursor);
            const label = view.dom.querySelector(
              `[data-presence-client="${clientId}"] > span`,
            );
            for (const animation of label?.getAnimations() ?? []) {
              animation.cancel();
              animation.play();
            }
          });
        },
      };
    },
  });
}

export function sectionTracker(awareness: Awareness) {
  return new Plugin({
    view(view) {
      const update = () => {
        const section = sectionAt(view.state.doc, view.state.selection.head);
        const current = awareness.getLocalState();
        if (current && current.section !== section) {
          awareness.setLocalStateField("section", section);
        }
      };
      update();
      return { update };
    },
  });
}

export function presenceGutter(
  awareness: Awareness,
  localUserId: string,
  onSlots: (slots: GutterSlot[]) => void,
) {
  const elements = new Map<number, HTMLElement>();
  const elementFor = (clientId: number) => {
    let element = elements.get(clientId);
    if (!element) {
      element = document.createElement("span");
      element.className = styles.gutter;
      element.contentEditable = "false";
      elements.set(clientId, element);
    }
    return element;
  };

  const build = (state: EditorState): GutterState => {
    const ystate = ySyncPluginKey.getState(state);
    if (!ystate?.binding || ystate.binding.mapping.size === 0) {
      return { decorations: DecorationSet.empty, slots: [] };
    }

    const latest = new Map<
      number,
      { clientId: number; user: PresenceUser; at: number }
    >();
    awareness.getStates().forEach((state_, clientId) => {
      if (clientId === awareness.clientID) return;
      const presence = readPresence(state_);
      if (!presence?.cursor || presence.user.id === localUserId) return;
      const head = relativePositionToAbsolutePosition(
        ystate.doc,
        ystate.type,
        Y.createRelativePositionFromJSON(presence.cursor.head),
        ystate.binding.mapping,
      );
      if (head === null || head > state.doc.content.size) return;
      const $head = state.doc.resolve(head);
      if ($head.depth === 0) return;
      const start = $head.before(1);
      const at = lastUpdated(awareness, clientId);
      const current = latest.get(start);
      if (!current || at > current.at) {
        latest.set(start, { clientId, user: presence.user, at });
      }
    });

    const slots: GutterSlot[] = [];
    const decorations: Decoration[] = [];
    for (const [start, { clientId, user }] of latest) {
      const element = elementFor(clientId);
      slots.push({ clientId, element, user });
      decorations.push(
        Decoration.widget(start + 1, element, {
          key: `gutter-${clientId}`,
          side: -1,
          ignoreSelection: true,
        }),
      );
    }
    for (const clientId of elements.keys()) {
      if (!slots.some((slot) => slot.clientId === clientId)) {
        elements.delete(clientId);
      }
    }
    return { decorations: DecorationSet.create(state.doc, decorations), slots };
  };

  return new Plugin<GutterState>({
    key: gutterKey,
    state: {
      init: (_, state) => build(state),
      apply(tr, previous, _oldState, state) {
        const awarenessUpdated = tr.getMeta(yCursorPluginKey)?.awarenessUpdated;
        return tr.docChanged || awarenessUpdated ? build(state) : previous;
      },
    },
    props: {
      decorations: (state) => gutterKey.getState(state)?.decorations,
    },
    view() {
      let reported: GutterSlot[] | null = null;
      return {
        update(view) {
          const slots = gutterKey.getState(view.state)?.slots ?? [];
          if (slots === reported) return;
          reported = slots;
          onSlots(slots);
        },
      };
    },
  });
}
