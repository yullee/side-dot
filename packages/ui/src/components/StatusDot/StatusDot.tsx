import type { ComponentProps, CSSProperties } from "react";

export type StatusDotVariant =
  "neutral" | "accent" | "success" | "danger" | "warning" | "info";

export type StatusDotSize = "sm" | "md";

export interface StatusDotProps extends Omit<
  ComponentProps<"span">,
  "children" | "color"
> {
  variant?: StatusDotVariant;
  size?: StatusDotSize;
  outline?: boolean;
  color?: string;
}

export function StatusDot({
  variant = "neutral",
  size = "md",
  outline = false,
  color,
  className,
  style,
  ...props
}: StatusDotProps) {
  return (
    <span
      {...props}
      className={className ? `es-status-dot ${className}` : "es-status-dot"}
      data-variant={variant}
      data-size={size}
      data-outline={outline || undefined}
      style={
        color
          ? ({
              ...style,
              "--_solid": color,
              "--_soft": `color-mix(in oklab, ${color} 30%, transparent)`,
            } as CSSProperties)
          : style
      }
    />
  );
}
