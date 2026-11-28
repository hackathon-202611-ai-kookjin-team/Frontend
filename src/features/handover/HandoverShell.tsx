import { useState, useEffect } from "react";
import { NavLink, useParams, useLocation } from "react-router";
import { LogoLockup } from "@/shared/ui/Logo";
import { NvToastHost } from "@/shared/ui/NvToast";
import type { ReactNode } from "react";
import s from "./handoverShell.module.css";

interface Props {
  children: ReactNode;
  /** 전임자(owner) or 후임자(successor) */
  role?: "owner" | "successor";
}

/**
 * 넘겨줘 앱 틀.
 * - 넓은 화면: 왼쪽 252px 초록 사이드메뉴 + 오른쪽 작업 화면
 * - 좁은 화면(container ≤ 900px): 초록 상단 바 + 왼쪽에서 밀려나오는 서랍 + 아래 탭바
 * container query 기준이라 웹↔앱 보기 전환 때도 동일하게 작동한다.
 */
export function HandoverShell({ children, role = "owner" }: Props) {
  const { handoverId = "" } = useParams();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // 경로 바뀌면 서랍 닫기
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  // 현재 페이지 이름
  const pageName = getPageName(location.pathname, handoverId);

  const base = handoverId ? `/handover/${encodeURIComponent(handoverId)}` : "/handover";
  // 후임자는 전임자 화면(`base`)을 열 수 없다(전임자 토큰이 없다). 후임자 쪽 홈·메뉴는 모두 후임자 화면으로 간다.
  const successorHome = handoverId ? `${base}/successor` : "/handover";
  const home = role === "successor" ? successorHome : base;

  return (
    <div className={s.screen} id="screen">
      <div className={`${s.shell} ${drawerOpen ? s.navOpen : ""}`}>
        {/* ── 사이드메뉴 (넓은) / 서랍 (좁은) ── */}
        <aside className={s.side} aria-label="메뉴">
          <NavLink to={home} className={s.brand} aria-label="넘겨줘 홈">
            <LogoLockup onDark />
          </NavLink>

          {/* 역할 전환 */}
          <div className={s.role}>
            <NavLink to={base} className={({ isActive }) => `${s.roleTab} ${isActive && role === "owner" ? s.roleActive : ""}`}>
              전임자
            </NavLink>
            <NavLink to={handoverId ? successorHome : "#"} className={({ isActive }) => `${s.roleTab} ${isActive && role === "successor" ? s.roleActive : ""}`}>
              후임자
            </NavLink>
          </div>

          {role === "owner" ? (
            <OwnerMenu base={base} />
          ) : (
            <SuccessorMenu home={successorHome} />
          )}

          {/* 하단 고정 */}
          {handoverId && (
            <div className={s.sideFooter}>
              <p className={s.motto}>AI는 질문만 해요. 노하우는 전임자의 것이에요.</p>
            </div>
          )}
        </aside>

        {/* 서랍 뒤 스크림 */}
        <div className={s.scrim} onClick={() => setDrawerOpen(false)} aria-hidden />

        {/* ── 모바일 상단 바 ── */}
        <div className={s.mobileTop}>
          <button type="button" className={s.menuBtn} onClick={() => setDrawerOpen((v) => !v)} aria-label="메뉴 열기" aria-expanded={drawerOpen}>
            <MenuIcon />
          </button>
          <NavLink to={home} className={s.mobileBrand} aria-label="넘겨줘 홈">
            <LogoLockup onDark height={22} />
          </NavLink>
          <span className={s.mobilePage}>{pageName}</span>
        </div>

        {/* ── 작업 화면 ── */}
        <main className={s.main}>
          {children}
        </main>

        {/* ── 모바일 아래 탭바 ── */}
        {role === "owner" ? (
          <OwnerTabBar base={base} />
        ) : (
          <SuccessorTabBar home={successorHome} />
        )}
      </div>

      <NvToastHost />
    </div>
  );
}

function OwnerMenu({ base }: { base: string }) {
  return (
    <nav className={s.nav}>
      <span className={s.navGroup}>인터뷰</span>
      <NavLink to={base} end className={s.navItem}>
        <QuestionIcon /> 오늘의 질문
      </NavLink>
      <span className={s.navGroup}>인수인계서</span>
      <NavLink to={`${base}/document`} className={s.navItem}>
        <DocIcon /> 전체 보기
      </NavLink>
    </nav>
  );
}

function SuccessorMenu({ home }: { home: string }) {
  return (
    <nav className={s.nav}>
      <NavLink to={home} className={s.navItem}>
        <DocIcon /> 인수인계서
      </NavLink>
    </nav>
  );
}

function OwnerTabBar({ base }: { base: string }) {
  return (
    <nav className={s.tabbar} aria-label="하단 탭">
      <NavLink to={base} end className={s.tab}>
        <QuestionIcon /><span>질문</span>
      </NavLink>
      <NavLink to={`${base}/document`} className={s.tab}>
        <DocIcon /><span>인수인계서</span>
      </NavLink>
    </nav>
  );
}

function SuccessorTabBar({ home }: { home: string }) {
  return (
    <nav className={s.tabbar} aria-label="하단 탭">
      <NavLink to={home} className={s.tab}>
        <DocIcon /><span>인수인계서</span>
      </NavLink>
    </nav>
  );
}

function getPageName(pathname: string, handoverId: string): string {
  if (pathname.endsWith("/document")) return "인수인계서";
  if (pathname.endsWith("/successor")) return "후임자 화면";
  if (pathname.includes(handoverId) && handoverId) return "오늘의 질문";
  if (pathname.endsWith("/new")) return "시작 설정";
  return "넘겨줘";
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M3 5h14M3 10h14M3 15h14" />
    </svg>
  );
}

function QuestionIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 2C5.58 2 2 5.58 2 10s3.58 8 8 8 8-3.58 8-8-3.58-8-8-8z" />
      <path d="M10 11.5V12M10 8a2 2 0 0 1 0 4" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 2h7l4 4v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" />
      <path d="M12 2v4h4M7 10h6M7 13h4" />
    </svg>
  );
}
