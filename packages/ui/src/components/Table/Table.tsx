import type { ComponentProps } from "react";

export type TableProps = ComponentProps<"table">;

export function Table({ className, ...props }: TableProps) {
  return (
    <table
      {...props}
      className={className ? `es-table ${className}` : "es-table"}
    />
  );
}

export type TableHeadProps = ComponentProps<"thead">;

export function TableHead({ className, ...props }: TableHeadProps) {
  return (
    <thead
      {...props}
      className={className ? `es-table-head ${className}` : "es-table-head"}
    />
  );
}

export type TableBodyProps = ComponentProps<"tbody">;

export function TableBody({ className, ...props }: TableBodyProps) {
  return (
    <tbody
      {...props}
      className={className ? `es-table-body ${className}` : "es-table-body"}
    />
  );
}

export type TableRowProps = ComponentProps<"tr">;

export function TableRow({ className, ...props }: TableRowProps) {
  return (
    <tr
      {...props}
      className={className ? `es-table-row ${className}` : "es-table-row"}
    />
  );
}

export type TableHeaderCellProps = ComponentProps<"th">;

export function TableHeaderCell({ className, ...props }: TableHeaderCellProps) {
  return (
    <th
      {...props}
      className={
        className ? `es-table-header-cell ${className}` : "es-table-header-cell"
      }
    />
  );
}

export type TableCellProps = ComponentProps<"td">;

export function TableCell({ className, ...props }: TableCellProps) {
  return (
    <td
      {...props}
      className={className ? `es-table-cell ${className}` : "es-table-cell"}
    />
  );
}
