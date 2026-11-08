import type { ComponentProps } from "react";

export type BreadcrumbProps = ComponentProps<"nav">;

export function Breadcrumb({ className, children, ...props }: BreadcrumbProps) {
  return (
    <nav
      {...props}
      className={className ? `es-breadcrumb ${className}` : "es-breadcrumb"}
    >
      <ol className="es-breadcrumb-list">{children}</ol>
    </nav>
  );
}

export interface BreadcrumbItemProps extends ComponentProps<"li"> {
  current?: boolean;
}

export function BreadcrumbItem({
  current = false,
  className,
  ...props
}: BreadcrumbItemProps) {
  return (
    <li
      {...props}
      className={
        className ? `es-breadcrumb-item ${className}` : "es-breadcrumb-item"
      }
      data-current={current || undefined}
    />
  );
}
