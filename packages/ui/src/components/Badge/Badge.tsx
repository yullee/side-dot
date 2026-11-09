import type { ComponentProps } from "react";

export type BadgeVariant =
  "neutral" | "success" | "warning" | "danger" | "info";

export type BadgeSize = "sm" | "md";

export interface BadgeProps extends ComponentProps<"span"> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  solid?: boolean;
  dot?: boolean;
}

export function Badge({
  variant = "neutral",
  size = "md",
  solid = false,
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      {...props}
      className={className ? `es-badge ${className}` : "es-badge"}
      data-variant={variant}
      data-size={size}
      data-solid={solid || undefined}
    >
      {dot && <span className="es-badge-dot" />}
      {children}
    </span>
  );
}
