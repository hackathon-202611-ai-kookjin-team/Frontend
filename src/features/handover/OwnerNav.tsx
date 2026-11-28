import { useState } from "react";
import { NavLink } from "react-router";
import s from "./ownerNav.module.css";

interface Props {
  handoverId: string;
  role?: "owner" | "successor";
  title?: string;
  progress?: number;
  daysLeft?: number;
}

const LOGO = (
  <svg viewBox="0 0 32 32" aria-hidden="true" className={s.logoSvg}>
    <rect className={s.lgBg} width="32" height="32" rx="9" />
    <path className={s.lgBubble} d="M10 8.5h12a3.5 3.5 0 0 1 3.5 3.5v6.5a3.5 3.5 0 0 1-3.5 3.5h-5.6l-4.3 3.3c-.6.4-1.3 0-1.3-.6V22H10a3.5 3.5 0 0 1-3.5-3.5V12A3.5 3.5 0 0 1 10 8.5z" />
    <path className={s.lgArrow} d="M11.5 15.25h8.5M16.75 12l3.25 3.25-3.25 3.25" />
  </svg>
);

/** 전임자/후임자 공용 쉘 레이아웃 — 왼쪽 사이드바 + 오른쪽 콘텐츠 영역 */
export function OwnerShell({
  handoverId,
  role = "owner",
  title,
  progress = 0,
  daysLeft,
  children,
}: Props & { children: React.ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  const base = `/handover/${encodeURIComponent(handoverId)}`;
  const pct = Math.round(progress * 100);
  const isSuccessor = role === "successor";

  return (
    <div className={s.shell} data-nav-open={navOpen || undefined}>
      {/* 모바일 상단 바 */}
      <div className={s.mtop}>
        <button
          className={s.menuBtn}
          aria-label="메뉴 열기"
          aria-expanded={navOpen}
          onClick={() => setNavOpen(true)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <a href="/handover" className={s.brand}>
          {LOGO}
          <b>넘겨줘</b>
        </a>
        {title && <span className={s.pgLabel}>{title}</span>}
      </div>

      {/* 사이드바 */}
      <aside className={s.side} aria-label="내비게이션">
        <a href="/handover" className={s.brand}>
          {LOGO}
          <b>넘겨줘</b>
        </a>

        {/* 역할 전환 */}
        <div className={s.role}>
          <a
            href={base}
            className={`${s.roleTab} ${!isSuccessor ? s.roleActive : ""}`}
          >
            전임자
          </a>
          <a
            href={`${base}/successor`}
            className={`${s.roleTab} ${isSuccessor ? s.roleActive : ""}`}
          >
            후임자
          </a>
        </div>

        {/* 내비 링크 */}
        <nav className={s.nav} aria-label="인수인계 메뉴">
          {isSuccessor ? (
            <>
              <span className={s.ngrp}>인수인계서</span>
              <NavLink
                to={`${base}/successor`}
                end
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" />
                </svg>
                인수인계서
              </NavLink>
              <NavLink
                to={`${base}/successor?tab=asked`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                내가 물어본 것
              </NavLink>
            </>
          ) : (
            <>
              <span className={s.ngrp}>진행</span>
              <NavLink
                to={base}
                end
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18" />
                </svg>
                오늘의 질문
              </NavLink>
              <NavLink
                to={`${base}/document`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" />
                </svg>
                인수인계서
              </NavLink>
            </>
          )}
        </nav>

        {/* 하단 정보 */}
        <div className={s.sideFoot}>
          {title && <b>{title}</b>}
          {!isSuccessor && (
            <>
              <div className={s.progressBar}>
                <i style={{ width: `${pct}%` }} />
              </div>
              <span className={s.progressLabel}>
                {pct >= 100 ? (
                  <span className={s.done}>완성 ✓</span>
                ) : (
                  `${pct}% 채워짐`
                )}
                {daysLeft != null && daysLeft > 0 && ` · ${daysLeft}일 남음`}
              </span>
              <p className={s.motto}>전임자의 말이 곧 인수인계서가 됩니다</p>
            </>
          )}
          {isSuccessor && (
            <p className={s.motto}>AI는 질문만 해요. 모든 내용은 전임자님이 직접 말씀하신 거예요.</p>
          )}
        </div>
      </aside>

      {/* 스크림 (모바일 메뉴 열렸을 때) */}
      <div
        className={s.scrim}
        aria-hidden
        onClick={() => setNavOpen(false)}
      />

      {/* 메인 콘텐츠 */}
      <div className={s.mainwrap}>
        {children}
      </div>
    </div>
  );
}

/** 하위 호환용 — TodayPage·SheetPage 등에서 직접 쓰던 OwnerNav 대체 */
export function OwnerNav(_props: { handoverId: string }) {
  return null;
}
