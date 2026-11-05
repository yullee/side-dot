"use client";

import { useEffect, useRef } from "react";
import * as Y from "yjs";
import { baseKeymap } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { WebsocketProvider } from "y-websocket";
import { ySyncPlugin, yUndoPlugin, undo, redo } from "y-prosemirror";
import { FRAGMENT_NAME, schema } from "./schema";
import { titlePlaceholder } from "./title";
import "prosemirror-view/style/prosemirror.css";
import styles from "./Editor.module.css";

const SYNC_URL = process.env.NEXT_PUBLIC_SYNC_URL ?? "ws://localhost:1234";
const TOKEN_REFRESH_MS = 4 * 60 * 1000; // 4 minutes, before the 5-minute expiry

type Props = {
  documentId: string;
  token: string;
};

export default function Editor({ documentId, token }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;

    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(SYNC_URL, documentId, ydoc, {
      params: { token },
    });
    const fragment = ydoc.getXmlFragment(FRAGMENT_NAME);

    const refreshToken = async () => {
      try {
        const response = await fetch(`/api/sync-token?doc=${documentId}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const { token } = (await response.json()) as { token: string };
        // The next reconnect uses the new token
        provider.params = { token };
      } catch {
        // Ignore network errors; the next reconnect will try again
      }
    };
    const refreshTimer = setInterval(refreshToken, TOKEN_REFRESH_MS);
    provider.on("connection-close", refreshToken);

    const state = EditorState.create({
      schema,
      plugins: [
        ySyncPlugin(fragment),
        yUndoPlugin(),
        keymap({ "Mod-z": undo, "Mod-Shift-z": redo, "Mod-y": redo }),
        keymap(baseKeymap),
        titlePlaceholder(),
      ],
    });

    const view = new EditorView(ref.current, { state });
    view.focus();

    return () => {
      clearInterval(refreshTimer);
      view.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [documentId, token]);

  return <div ref={ref} className={styles.editor} />;
}
