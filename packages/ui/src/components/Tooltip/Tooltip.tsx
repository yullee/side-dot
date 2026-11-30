import type { ComponentProps, ReactNode } from "react";

export type TooltipSide = "top" | "bottom";
export type TooltipAlign = "start" | "center" | "end";

export interface TooltipProps extends Omit<ComponentProps<"span">, "content"> {
  content: ReactNode;
  side?: TooltipSide;
  align?: TooltipAlign;
}

export function Tooltip({
  content,
  side = "top",
  align = "center",
  className,
  children,
  ...props
}: TooltipProps) {
  return (
    <span
      {...props}
      className={className ? `es-tooltip ${className}` : "es-tooltip"}
    >
      {children}
      <span className="es-tooltip-content" data-side={side} data-align={align}>
        {content}
      </span>
    </span>
  );
}
