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

type Props = {
  room: string;
};

export default function Editor({ room }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;

    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(SYNC_URL, room, ydoc);
    const fragment = ydoc.getXmlFragment(FRAGMENT_NAME);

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
      view.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [room]);

  return <div ref={ref} className={styles.editor} />;
}
