import type { ComponentProps } from "react";

import styles from "./AppLogo.module.css";

type Props = Omit<ComponentProps<"svg">, "children"> & { size?: number };

export function AppLogo({ size = 24, className, ...props }: Props) {
  return (
    <svg
      {...props}
      className={className ? `${styles.root} ${className}` : styles.root}
      viewBox="0 0 24 24"
      width={size}
      height={size}
    >
      <rect className={styles.block} x={2} y={9} width={13} height={6} rx={3} />
      <circle className={styles.dot} cx={19.5} cy={12} r={2.8} />
    </svg>
  );
}
