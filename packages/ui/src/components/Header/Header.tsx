import type { ComponentProps, ReactNode } from "react";

export interface HeaderProps extends Omit<
  ComponentProps<"header">,
  "children"
> {
  start?: ReactNode;
  end?: ReactNode;
}

export function Header({ start, end, className, ...props }: HeaderProps) {
  return (
    <header
      {...props}
      className={className ? `es-header ${className}` : "es-header"}
    >
      <div className="es-header-start">{start}</div>
      <div className="es-header-end">{end}</div>
    </header>
  );
}
