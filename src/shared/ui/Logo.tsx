import { cx } from "@/shared/lib/cx";
import s from "./logo.module.css";

// 서비스 로고 "겹친 두 장": 초록 장(전임자) 위에 노란 장(후임자)이 포개진 모양.
// - `LogoMark`: 심볼만. 좁은 곳.
// - `LogoLockup`: 심볼 + "넘겨줘" 글자. 서비스 이름이 들어가는 모든 자리.

export function LogoMark({ size = 24, className, onDark }: { size?: number; className?: string; onDark?: boolean }) {
  return (
    <svg
      className={cx(s.mark, className)}
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      {/* 뒷장(전임자): 초록. 사이드바 위에서는 밝은 초록 */}
      <rect x="4" y="7" width="24" height="31" rx="6.5" fill={onDark ? "#4fbf8f" : "var(--pri)"} />
      {/* 앞장(후임자): 노란, 테두리는 바탕색으로 두 장이 떨어져 보이게 */}
      <rect x="18" y="11" width="25" height="31" rx="6.5" fill="var(--sun)" stroke={onDark ? "var(--side)" : "var(--desk)"} strokeWidth="3" />
      {/* 글줄 */}
      <path
        d="M24.5 20.5h12.5M24.5 26.5h12.5M24.5 32.5h7.5"
        stroke="#0e3b2e"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LogoLockup({ height = 26, className, onDark }: { height?: number; className?: string; onDark?: boolean }) {
  const size = Math.round(height * (48 / 48));
  return (
    <span className={cx(s.lockup, className)}>
      <LogoMark size={size} onDark={onDark} />
      <b className={s.wordmark}>넘겨줘</b>
      <span className="visually-hidden">넘겨줘</span>
    </span>
  );
}
