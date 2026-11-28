import type { ReactNode } from "react";
import { cx } from "@/shared/lib/cx";
import s from "./nvChip.module.css";

export type NvChipVariant = "pri" | "gray" | "sun" | "after";

export function NvChip({ variant = "gray", children, className }: { variant?: NvChipVariant; children: ReactNode; className?: string }) {
  return (
    <span className={cx(s.chip, s[variant], className)}>
      {children}
    </span>
  );
}
