import { cx } from "@/shared/lib/cx";
import s from "./logo.module.css";

/**
 * IT다 로고: 초록 장(전임자) 위에 노란 장(후임자)이 포개진 모양.
 * 사이드메뉴 위(`onDark`)에서는 뒷장을 밝은 초록으로 바꾼다.
 */
export function LogoMark({ size = 32, onDark = false, className }: { size?: number; onDark?: boolean; className?: string }) {
  return (
    <svg
      className={cx(s.mark, className)}
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="4" y="7" width="24" height="31" rx="6.5" fill={onDark ? "#4fbf8f" : "var(--nv-pri)"} />
      <rect
        x="18" y="11" width="25" height="31" rx="6.5"
        fill="var(--nv-sun)"
        stroke={onDark ? "var(--nv-side)" : "var(--nv-desk)"}
        strokeWidth="3"
      />
      <path d="M24.5 20.5h12.5M24.5 26.5h12.5M24.5 32.5h7.5" stroke="#0e3b2e" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** 심볼 + "IT다" 글자. */
export function LogoLockup({ height = 26, onDark = false, className }: { height?: number; onDark?: boolean; className?: string }) {
  return (
    <span className={cx(s.lockup, className)} aria-label="IT다">
      <LogoMark size={Math.round(height * 1.23)} onDark={onDark} />
      <b className={s.wordmark} aria-hidden="true">IT다</b>
    </span>
  );
}

/** 시안 LOGO 그대로(색은 webview.css의 `.brand .lg-*`가 칠한다). `<a class="brand">` 안에 `<b>IT다</b>`와 함께 쓴다. */
export function BrandLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect className="lg-back" x="4" y="7" width="24" height="31" rx="6.5" />
      <rect className="lg-front" x="18" y="11" width="25" height="31" rx="6.5" />
      <path className="lg-line" d="M24.5 20.5h12.5M24.5 26.5h12.5M24.5 32.5h7.5" />
    </svg>
  );
}
