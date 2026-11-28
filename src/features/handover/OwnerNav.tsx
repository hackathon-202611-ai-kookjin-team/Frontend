import { useState } from "react";
import { NavLink } from "react-router";
import { LogoMark } from "@/shared/ui/Logo";
import s from "./ownerNav.module.css";

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span className={s.badge}>{count > 99 ? "99+" : count}</span>;
}

/** 전임자/후임자 공용 쉘 레이아웃 — 왼쪽 사이드바 + 오른쪽 콘텐츠 영역 */
export function OwnerShell({
  handoverId,
  role = "owner",
  title,
  progress = 0,
  daysLeft,
  badges = {},
  onHandover,
  children,
}: {
  handoverId: string;
  role?: "owner" | "successor";
  title?: string;
  progress?: number;
  daysLeft?: number;
  /** 내비 항목별 뱃지 카운트 */
  badges?: {
    today?: number;
    document?: number;
    blanks?: number;
    files?: number;
    received?: number;
    asked?: number;
  };
  /** "후임자에게 넘기기" 버튼 클릭 핸들러 */
  onHandover?: () => void;
  children: React.ReactNode;
}) {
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
          <LogoMark size={28} onDark />
          <b>넘겨줘</b>
        </a>
        {title && <span className={s.pgLabel}>{title}</span>}
      </div>

      {/* 사이드바 */}
      <aside className={s.side} aria-label="내비게이션">
        <a href="/handover" className={s.brand}>
          <LogoMark size={30} onDark />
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
                <span className={s.navLabel}>인수인계서</span>
                <Badge count={badges.document ?? 0} />
              </NavLink>
              <span className={s.ngrp}>질문</span>
              <NavLink
                to={`${base}/successor?tab=asked`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className={s.navLabel}>내가 물어본 것</span>
                <Badge count={badges.asked ?? 0} />
              </NavLink>
            </>
          ) : (
            <>
              {/* 그룹 1: 홈 */}
              <NavLink
                to={base}
                end
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                <span className={s.navLabel}>홈</span>
              </NavLink>

              {/* 그룹 2: 인터뷰 */}
              <span className={s.ngrp}>인터뷰</span>
              <NavLink
                to={`${base}`}
                end
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>
                <span className={s.navLabel}>오늘의 질문</span>
                <Badge count={badges.today ?? 0} />
              </NavLink>
              <NavLink
                to={`${base}/history`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
                <span className={s.navLabel}>답한 기록</span>
              </NavLink>

              {/* 그룹 3: 인수인계서 */}
              <span className={s.ngrp}>인수인계서</span>
              <NavLink
                to={`${base}/document`}
                end
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" />
                </svg>
                <span className={s.navLabel}>전체 보기</span>
                <Badge count={badges.document ?? 0} />
              </NavLink>
              <NavLink
                to={`${base}/document/blanks`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 9h1M14 9h1M9 14h6" />
                </svg>
                <span className={s.navLabel}>빈 칸</span>
                <Badge count={badges.blanks ?? 0} />
              </NavLink>

              {/* 그룹 4: 자료 */}
              <span className={s.ngrp}>자료</span>
              <NavLink
                to={`${base}/files`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><polyline points="13 2 13 9 20 9" />
                </svg>
                <span className={s.navLabel}>업무 문서·목록</span>
                <Badge count={badges.files ?? 0} />
              </NavLink>

              {/* 그룹 5: 후임자 */}
              <span className={s.ngrp}>후임자</span>
              <NavLink
                to={`${base}/questions`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className={s.navLabel}>받은 질문</span>
                <Badge count={badges.received ?? 0} />
              </NavLink>

              {/* 그룹 6: 설정 */}
              <span className={s.ngrp}>설정</span>
              <NavLink
                to={`${base}/setup`}
                className={({ isActive }) => `${s.navLink} ${isActive ? s.navActive : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span className={s.navLabel}>일정·계획</span>
              </NavLink>
            </>
          )}
        </nav>

        {/* 하단 */}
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
              <button
                className={s.handoverBtn}
                onClick={onHandover}
                disabled={!onHandover}
              >
                후임자에게 넘기기
              </button>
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
