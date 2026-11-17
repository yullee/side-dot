import type { ComponentProps } from "react";

export type CardProps = ComponentProps<"div">;

export function Card({ className, ...props }: CardProps) {
  return (
    <div
      {...props}
      className={className ? `es-card ${className}` : "es-card"}
    />
  );
}
