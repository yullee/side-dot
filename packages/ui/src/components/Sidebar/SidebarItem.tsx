import type { ComponentProps, ElementType, ReactNode } from "react";

type SidebarItemOwnProps<C extends ElementType> = {
  as?: C;
  icon?: ReactNode;
  label: ReactNode;
  count?: ReactNode;
  active?: boolean;
};

export type SidebarItemProps<C extends ElementType = "a"> =
  SidebarItemOwnProps<C> &
    Omit<ComponentProps<C>, keyof SidebarItemOwnProps<C>>;

export function SidebarItem<C extends ElementType = "a">({
  as,
  icon,
  label,
  count,
  active = false,
  className,
  ...props
}: SidebarItemProps<C>) {
  const Component: ElementType = as ?? "a";

  return (
    <Component
      title={typeof label === "string" ? label : undefined}
      type={Component === "button" ? "button" : undefined}
      {...props}
      className={className ? `es-sidebar-item ${className}` : "es-sidebar-item"}
      data-active={active || undefined}
    >
      {icon && (
        <span className="es-sidebar-item-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="es-sidebar-item-label">{label}</span>
      {count != null && <span className="es-sidebar-item-count">{count}</span>}
    </Component>
  );
}
