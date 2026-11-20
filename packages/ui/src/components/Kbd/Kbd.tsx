import type { ComponentProps } from "react";

export type KbdProps = ComponentProps<"kbd">;

export function Kbd({ className, ...props }: KbdProps) {
  return (
    <kbd {...props} className={className ? `es-kbd ${className}` : "es-kbd"} />
  );
}
