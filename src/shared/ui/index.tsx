import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "@/shared/lib/cx";
import { LogoLockup } from "./Logo";
import s from "./ui.module.css";

// ── 버튼 ──────────────────────────────────────────────
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "sun" | "soft" | "line";
  size?: "sm" | "md" | "lg";
  block?: boolean;
};

export function Button({ variant = "primary", size = "md", block, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(s.btn, s[variant], size !== "md" && s[size], block && s.block, className)}
      {...rest}
    />
  );
}

// ── 상태 ──────────────────────────────────────────────
export function Loading({ label = "불러오는 중이에요" }: { label?: string }) {
  return (
    <div className={s.state} role="status">
      <div>
        <div className={s.spinner} />
        <p>{label}</p>
      </div>
    </div>
  );
}

/** 버튼처럼 보이는 링크(다른 화면으로 가는 한 가지 행동). */
export function ButtonLink({ to, variant = "primary", children }: { to: string; variant?: "primary" | "sun" | "soft" | "line"; children: ReactNode }) {
  return (
    <Link to={to} className={cx(s.btn, s[variant])}>
      {children}
    </Link>
  );
}

export function ErrorState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className={s.state} role="alert">
      <div>
        <h2>{title}</h2>
        <p>{message}</p>
        {action}
      </div>
    </div>
  );
}

// ── 입력 ──────────────────────────────────────────────
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}</span>
      {children}
      {error ? <span className={s.fieldError}>{error}</span> : hint ? <span className={s.fieldHint}>{hint}</span> : null}
    </label>
  );
}

export const inputClass = s.input;

// ── 상단 바 ───────────────────────────────────────────
/**
 * 화면 윗줄: 로고(누르면 `brandTo`로) + crumb, 오른쪽에 right.
 * brandLink=false면 실수로 나가면 안 되는 곳이라 로고를 링크로 만들지 않는다.
 */
export function TopBar({ crumb, right, brandLink = true, brandTo = "/" }: { crumb?: ReactNode; right?: ReactNode; brandLink?: boolean; brandTo?: string }) {
  return (
    <header className={s.topbar}>
      <div className={s.crumb}>
        {brandLink ? (
          <Link to={brandTo} className={s.brand}>
            <LogoLockup />
          </Link>
        ) : (
          <span className={s.brand}>
            <LogoLockup />
          </span>
        )}
        {crumb}
      </div>
      {right}
    </header>
  );
}
