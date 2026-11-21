import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { ComponentProps } from "react";

export type SearchFieldProps = ComponentProps<"input">;

export function SearchField({ className, ...props }: SearchFieldProps) {
  return (
    <label
      className={className ? `es-search-field ${className}` : "es-search-field"}
    >
      <MagnifyingGlassIcon size={16} weight="light" />
      <input
        autoComplete="off"
        spellCheck={false}
        {...props}
        className="es-search-field-input"
      />
    </label>
  );
}
