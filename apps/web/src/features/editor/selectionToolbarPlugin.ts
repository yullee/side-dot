import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { ySyncPluginKey } from "y-prosemirror";

export type SelectionRect = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

const key = new PluginKey<boolean>("selectionToolbar");
const MIN_LENGTH = 2;

export const TOOLBAR_ATTRIBUTE = "data-selection-toolbar";

export function dismissSelectionToolbar(view: EditorView) {
  view.dispatch(view.state.tr.setMeta(key, true));
}

function hasToolbarFocus(): boolean {
  return document.activeElement?.closest(`[${TOOLBAR_ATTRIBUTE}]`) != null;
}

function measure(view: EditorView): SelectionRect | null {
  const { from, to } = view.state.selection;
  const start = view.coordsAtPos(from, 1);
  const end = view.coordsAtPos(to, -1);
  const rect = {
    top: Math.min(start.top, end.top),
    bottom: Math.max(start.bottom, end.bottom),
    left: Math.min(start.left, end.left),
    right: Math.max(start.right, end.right),
  };
  if (rect.bottom < 0 || rect.top > window.innerHeight) return null;
  return rect;
}

export function selectionToolbar(
  canShow: (state: EditorState) => boolean,
  onChange: (rect: SelectionRect | null) => void,
) {
  let shown = false;

  return new Plugin<boolean>({
    key,
    state: {
      init: () => false,
      apply: (tr, dismissed) => {
        if (tr.getMeta(key)) return true;
        const sync = tr.getMeta(ySyncPluginKey);
        if (sync?.isChangeOrigin && !sync.isUndoRedoOperation) return dismissed;
        return tr.selectionSet || tr.docChanged ? false : dismissed;
      },
    },
    props: {
      handleKeyDown(view, event) {
        if (event.key !== "Escape" || !shown) return false;
        dismissSelectionToolbar(view);
        return true;
      },
    },
    view(view) {
      let pointerDown = false;
      let composing = false;
      let frame = 0;
      let prev: SelectionRect | null = null;

      const update = () => {
        const { state } = view;
        const { from, to, empty } = state.selection;
        const visible =
          view.editable &&
          !empty &&
          !pointerDown &&
          !composing &&
          !key.getState(state) &&
          (view.hasFocus() || hasToolbarFocus()) &&
          state.doc.textBetween(from, to, " ").trim().length >= MIN_LENGTH &&
          canShow(state);
        const rect = visible ? measure(view) : null;
        shown = rect !== null;
        if (JSON.stringify(rect) === JSON.stringify(prev)) return;
        prev = rect;
        onChange(rect);
      };
      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(update);
      };

      const handleMouseDown = () => {
        pointerDown = true;
        schedule();
      };
      const handleMouseUp = () => {
        if (!pointerDown) return;
        pointerDown = false;
        schedule();
      };
      const handleCompositionStart = () => {
        composing = true;
        schedule();
      };
      const handleCompositionEnd = () => {
        composing = false;
        schedule();
      };

      view.dom.addEventListener("mousedown", handleMouseDown);
      view.dom.addEventListener("compositionstart", handleCompositionStart);
      view.dom.addEventListener("compositionend", handleCompositionEnd);
      window.addEventListener("mouseup", handleMouseUp);
      document.addEventListener("focusin", schedule);
      document.addEventListener("focusout", schedule);
      window.addEventListener("scroll", schedule, {
        capture: true,
        passive: true,
      });
      window.addEventListener("resize", schedule);

      return {
        update: schedule,
        destroy() {
          cancelAnimationFrame(frame);
          view.dom.removeEventListener("mousedown", handleMouseDown);
          view.dom.removeEventListener(
            "compositionstart",
            handleCompositionStart,
          );
          view.dom.removeEventListener("compositionend", handleCompositionEnd);
          window.removeEventListener("mouseup", handleMouseUp);
          document.removeEventListener("focusin", schedule);
          document.removeEventListener("focusout", schedule);
          window.removeEventListener("scroll", schedule, { capture: true });
          window.removeEventListener("resize", schedule);
          onChange(null);
        },
      };
    },
  });
}
