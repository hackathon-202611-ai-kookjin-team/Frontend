import { cx } from "@/shared/lib/cx";
import s from "./nvProgressBar.module.css";

export function NvProgressBar({ value, max = 100, className }: { value: number; max?: number; className?: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className={cx(s.bar, className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i className={s.fill} style={{ width: `${pct}%` }} />
    </div>
  );
}
