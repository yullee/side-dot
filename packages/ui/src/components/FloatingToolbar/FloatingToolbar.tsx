import type { ComponentProps, KeyboardEvent, MouseEvent } from "react";

export interface FloatingToolbarProps extends ComponentProps<"div"> {
  top: number;
  left: number;
  onEscape?: () => void;
}

export type FloatingToolbarSeparatorProps = Omit<
  ComponentProps<"div">,
  "children"
>;

export function FloatingToolbar({
  top,
  left,
  onEscape,
  onKeyDown,
  onMouseDown,
  className,
  style,
  ...props
}: FloatingToolbarProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.key === "Escape") onEscape?.();
  };
  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    onMouseDown?.(event);
    event.preventDefault();
  };
  return (
    <div
      {...props}
      className={
        className ? `es-floating-toolbar ${className}` : "es-floating-toolbar"
      }
      style={{ ...style, top, left }}
      onKeyDown={handleKeyDown}
      onMouseDown={handleMouseDown}
    />
  );
}

export function FloatingToolbarSeparator({
  className,
  ...props
}: FloatingToolbarSeparatorProps) {
  return (
    <div
      {...props}
      className={
        className
          ? `es-floating-toolbar-separator ${className}`
          : "es-floating-toolbar-separator"
      }
    />
  );
}
