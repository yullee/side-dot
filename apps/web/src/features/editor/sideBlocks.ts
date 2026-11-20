import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

import { ISSUE_LINK_MARK, TITLE_NODE } from "@side-dot/shared";

import styles from "./Editor.module.css";

type Section = { first: number; last: number; insertAt: number; ids: string[] };

export type SideBlockSlot = { element: HTMLElement; ids: string[] };

const key = new PluginKey<Section[]>("sideBlocks");

// Anything before the first heading is one section
function findSections(doc: Node): Section[] {
  const sections: Section[] = [];
  doc.forEach((node, offset) => {
    if (node.type.name === TITLE_NODE) return;
    const heading = node.type.name === "heading";
    if (heading || sections.length === 0) {
      sections.push({
        first: offset,
        last: offset,
        insertAt: heading ? offset + node.nodeSize : offset,
        ids: [],
      });
    }
    const section = sections[sections.length - 1];
    section.last = offset;
    node.descendants((child) => {
      for (const mark of child.marks) {
        if (mark.type.name !== ISSUE_LINK_MARK) continue;
        const id = mark.attrs.issueId;
        if (!section.ids.includes(id)) section.ids.push(id);
      }
    });
  });
  return sections.filter(({ ids }) => ids.length > 0);
}

function findScrollParent(element: HTMLElement): HTMLElement {
  for (
    let parent = element.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") return parent;
  }
  return document.documentElement;
}

// Each side block follows the scroll within its section, without overlapping
// the one above or the reserved block at the top
function positionSideBlocks(
  view: EditorView,
  elements: HTMLElement[],
  reserved: HTMLElement | null,
  scroller: HTMLElement,
) {
  const sections = key.getState(view.state) ?? [];
  const rootTop = view.dom.getBoundingClientRect().top;
  const viewportTop =
    scroller === document.documentElement
      ? 0
      : scroller.getBoundingClientRect().top;
  const offset = parseFloat(
    getComputedStyle(view.dom).getPropertyValue("--space-6"),
  );
  const stick = viewportTop + offset - rootTop;

  let floor = -Infinity;
  if (reserved && getComputedStyle(reserved).position === "absolute") {
    floor = reserved.getBoundingClientRect().bottom - rootTop;
  }

  // Read all positions first to avoid layout thrashing
  const tops = sections.map((section, index) => {
    const element = elements[index];
    if (getComputedStyle(element).position !== "absolute") return "";
    const first = view.nodeDOM(section.first);
    const last = view.nodeDOM(section.last);
    if (!(first instanceof HTMLElement) || !(last instanceof HTMLElement)) {
      return null;
    }
    const start = first.getBoundingClientRect().top - rootTop;
    const end = last.getBoundingClientRect().bottom - rootTop;
    const height = element.offsetHeight;
    const top = Math.max(start, Math.min(stick, end - height), floor);
    floor = top + height;
    return `${top}px`;
  });
  tops.forEach((top, index) => {
    if (top !== null) elements[index].style.top = top;
  });
}

// Places a side block for each section, below the reserved block
export function sideBlocks(
  onChange: (slots: SideBlockSlot[]) => void,
  reserved: HTMLElement | null,
) {
  const elements: HTMLElement[] = [];
  const elementAt = (index: number) => {
    if (!elements[index]) {
      const element = document.createElement("div");
      element.className = styles.sideBlock;
      element.contentEditable = "false";
      elements[index] = element;
    }
    return elements[index];
  };

  return new Plugin<Section[]>({
    key,
    state: {
      init: (_, state) => findSections(state.doc),
      apply: (tr, prev) => (tr.docChanged ? findSections(tr.doc) : prev),
    },
    props: {
      decorations(state: EditorState) {
        const sections = key.getState(state) ?? [];
        return DecorationSet.create(
          state.doc,
          sections.map((section, index) =>
            Decoration.widget(section.insertAt, elementAt(index), {
              key: `sideBlock:${index}`,
              side: 1,
              ignoreSelection: true,
              stopEvent: () => true,
            }),
          ),
        );
      },
    },
    view(view) {
      const scroller = findScrollParent(view.dom);
      const scrollTarget =
        scroller === document.documentElement ? window : scroller;
      let frame = 0;
      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() =>
          positionSideBlocks(view, elements, reserved, scroller),
        );
      };
      const observer = new ResizeObserver(schedule);
      observer.observe(view.dom);
      if (reserved) observer.observe(reserved);
      scrollTarget.addEventListener("scroll", schedule, { passive: true });

      let prev: Section[] | undefined;
      const update = (state: EditorState) => {
        const sections = key.getState(state) ?? [];
        if (sections !== prev) {
          prev = sections;
          onChange(
            sections.map((section, index) => {
              const element = elementAt(index);
              observer.observe(element);
              return { element, ids: section.ids };
            }),
          );
        }
        schedule();
      };
      update(view.state);

      return {
        update: (view) => update(view.state),
        destroy() {
          cancelAnimationFrame(frame);
          observer.disconnect();
          scrollTarget.removeEventListener("scroll", schedule);
        },
      };
    },
  });
}
