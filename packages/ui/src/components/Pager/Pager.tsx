import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";

import { IconButton } from "../IconButton/IconButton";

export interface PagerProps extends Omit<ComponentProps<"div">, "children"> {
  page: number;
  count: number;
  onPageChange?: (page: number) => void;
}

export function Pager({
  page,
  count,
  onPageChange,
  className,
  ...props
}: PagerProps) {
  return (
    <div
      {...props}
      className={className ? `es-pager ${className}` : "es-pager"}
    >
      <IconButton
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange?.(page - 1)}
      >
        <CaretLeftIcon size={16} weight="light" />
      </IconButton>
      <span className="es-pager-label">
        {page} / {count}
      </span>
      <IconButton
        size="sm"
        disabled={page >= count}
        onClick={() => onPageChange?.(page + 1)}
      >
        <CaretRightIcon size={16} weight="light" />
      </IconButton>
    </div>
  );
}
