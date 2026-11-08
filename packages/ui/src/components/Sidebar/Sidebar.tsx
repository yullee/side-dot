import type { ComponentProps, ReactNode } from "react";

export interface SidebarProps extends ComponentProps<"div"> {
  header?: ReactNode;
  footer?: ReactNode;
  collapsed?: boolean;
}

export function Sidebar({
  header,
  footer,
  children,
  collapsed = false,
  className,
  ...props
}: SidebarProps) {
  return (
    <div
      {...props}
      className={className ? `es-sidebar ${className}` : "es-sidebar"}
      data-collapsed={collapsed || undefined}
    >
      {header && <div className="es-sidebar-header">{header}</div>}
      <nav className="es-sidebar-body">{children}</nav>
      {footer && <div className="es-sidebar-footer">{footer}</div>}
    </div>
  );
}
