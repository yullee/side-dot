import type { ComponentProps } from "react";

export type MenuGroupLabelProps = ComponentProps<"p">;

export type MenuItemSize = "sm" | "md";

export interface MenuItemProps extends ComponentProps<"button"> {
  active?: boolean;
  size?: MenuItemSize;
}

export function MenuGroupLabel({ className, ...props }: MenuGroupLabelProps) {
  return (
    <p
      {...props}
      className={
        className ? `es-menu-group-label ${className}` : "es-menu-group-label"
      }
    />
  );
}

export function MenuItem({
  active,
  size = "md",
  type = "button",
  className,
  ...props
}: MenuItemProps) {
  return (
    <button
      {...props}
      type={type}
      className={className ? `es-menu-item ${className}` : "es-menu-item"}
      data-active={active || undefined}
      data-size={size}
    />
  );
}
