import type { ComponentProps } from "react";

export interface PopoverProps extends ComponentProps<"div"> {
  top: number;
  left: number;
}

export function Popover({
  top,
  left,
  className,
  style,
  ...props
}: PopoverProps) {
  return (
    <div
      {...props}
      className={className ? `es-popover ${className}` : "es-popover"}
      style={{ ...style, top, left }}
    />
  );
}
