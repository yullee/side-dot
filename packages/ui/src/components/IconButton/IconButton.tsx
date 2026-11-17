import type { ComponentProps } from "react";

export type IconButtonSize = "sm" | "md";

export interface IconButtonProps extends ComponentProps<"button"> {
  size?: IconButtonSize;
}

export function IconButton({
  size = "md",
  type = "button",
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={className ? `es-icon-button ${className}` : "es-icon-button"}
      data-size={size}
      {...props}
    />
  );
}
