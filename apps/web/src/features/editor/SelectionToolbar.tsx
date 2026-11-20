import { LinkIcon } from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import {
  Button,
  FloatingToolbar,
  FloatingToolbarSeparator,
  IconButton,
} from "@essenti/ui";

import {
  TOOLBAR_ATTRIBUTE,
  type SelectionRect,
} from "./selectionToolbarPlugin";

type Props = {
  rect: SelectionRect;
  onLinkIssue: () => void;
  onEscape: () => void;
};

type Position = { top: number; left: number };

const GAP = 8;
// Off screen until measured, so it doesn't flash in the wrong place
const UNMEASURED: Position = { top: -9999, left: -9999 };

function place(rect: SelectionRect, width: number, height: number): Position {
  let top = rect.top - height - GAP;
  if (top < GAP) top = rect.bottom + GAP;
  const center = rect.left + (rect.right - rect.left) / 2;
  const max = window.innerWidth - width - GAP;
  const left = Math.max(GAP, Math.min(center - width / 2, max));
  return { top, left };
}

export default function SelectionToolbar({
  rect,
  onLinkIssue,
  onEscape,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position>(UNMEASURED);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setPosition(place(rect, element.offsetWidth, element.offsetHeight));
  }, [rect]);

  const groups: ReactNode[][] = [
    [
      // TODO: Wire up the buttons
      <Button key="create" variant="ghost" size="sm" disabled>
        Create issue
      </Button>,
      <IconButton
        key="link"
        size="sm"
        title="Link an issue"
        onClick={onLinkIssue}
      >
        <LinkIcon size={16} weight="light" />
      </IconButton>,
    ],
  ];

  return createPortal(
    <FloatingToolbar
      ref={ref}
      {...{ [TOOLBAR_ATTRIBUTE]: "" }}
      top={position.top}
      left={position.left}
      onEscape={onEscape}
    >
      {groups.map((items, index) => [
        index > 0 && <FloatingToolbarSeparator key={`separator-${index}`} />,
        ...items,
      ])}
    </FloatingToolbar>,
    document.body,
  );
}
