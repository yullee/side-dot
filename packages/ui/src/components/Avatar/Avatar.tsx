"use client";

import { useState, type ComponentProps } from "react";

export interface AvatarProps extends Omit<ComponentProps<"span">, "children"> {
  name: string;
  src?: string | null;
  size?: "xs" | "sm" | "md";
}

function initials(name: string) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

export function Avatar({
  name,
  src,
  size = "md",
  className,
  ...props
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src && src !== failedSrc;

  return (
    <span
      {...props}
      className={className ? `es-avatar ${className}` : "es-avatar"}
      data-size={size}
    >
      {showImage ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailedSrc(src)}
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) setFailedSrc(src);
          }}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
