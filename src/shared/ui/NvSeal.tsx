import { cx } from "@/shared/lib/cx";
import s from "./nvSeal.module.css";

/** 확인 도장. `animate`를 주면 처음 찍힐 때 2.4배에서 줄어드는 애니메이션이 재생된다. */
export function NvSeal({ name, animate = false, className }: { name: string; animate?: boolean; className?: string }) {
  return (
    <div className={cx(s.seal, animate && s.anim, className)} aria-label={`${name} 확인`}>
      <span>{name}</span>
      <span>확인</span>
    </div>
  );
}
