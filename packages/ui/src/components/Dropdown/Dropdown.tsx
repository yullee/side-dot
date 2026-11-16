"use client";

import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
} from "react";

export type DropdownOpenOn = "click" | "hover";

type TriggerProps = {
  popoverTarget?: string;
  style?: CSSProperties;
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
};

export interface DropdownProps extends ComponentProps<"div"> {
  // Element must be a button with openOn="click"
  trigger: ReactElement<TriggerProps>;
  openOn?: DropdownOpenOn;
}

export type DropdownItemProps = ComponentProps<"button">;

const HOVER_CLOSE_DELAY_MS = 150;

export function Dropdown({
  trigger,
  openOn = "click",
  children,
  className,
  ...props
}: DropdownProps) {
  const id = useId();
  const anchorName = `--es-dropdown-${id.replace(/[^\w-]/g, "")}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const open = () => {
    clearTimeout(closeTimer.current);
    const panel = panelRef.current;
    if (panel && !panel.matches(":popover-open")) panel.showPopover();
  };
  const scheduleClose = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      const panel = panelRef.current;
      if (panel?.matches(":popover-open")) panel.hidePopover();
    }, HOVER_CLOSE_DELAY_MS);
  };
  const hover = openOn === "hover";

  const triggerElement = cloneElement(trigger, {
    style: { ...trigger.props.style, anchorName } as CSSProperties,
    ...(hover
      ? {
          onPointerEnter: (event: PointerEvent<HTMLElement>) => {
            trigger.props.onPointerEnter?.(event);
            open();
          },
          onPointerLeave: (event: PointerEvent<HTMLElement>) => {
            trigger.props.onPointerLeave?.(event);
            scheduleClose();
          },
        }
      : { popoverTarget: id }),
  });

  return (
    <>
      {triggerElement}
      <div
        {...props}
        onPointerEnter={(event) => {
          props.onPointerEnter?.(event);
          if (hover) open();
        }}
        onPointerLeave={(event) => {
          props.onPointerLeave?.(event);
          if (hover) scheduleClose();
        }}
        ref={panelRef}
        id={id}
        popover="auto"
        className={className ? `es-dropdown ${className}` : "es-dropdown"}
        style={{ positionAnchor: anchorName, ...props.style } as CSSProperties}
      >
        {children}
      </div>
    </>
  );
}

export function DropdownItem({
  type = "button",
  className,
  onClick,
  ...props
}: DropdownItemProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
    onClick?.(event);
  };
  return (
    <button
      {...props}
      type={type}
      className={
        className ? `es-dropdown-item ${className}` : "es-dropdown-item"
      }
      onClick={handleClick}
    />
  );
}
