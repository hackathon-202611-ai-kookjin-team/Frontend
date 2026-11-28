import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { BrandLogo } from "@/shared/ui/Logo";
import { NvToastHost } from "@/shared/ui/NvToast";
import { I } from "./home/icons";
import { fmtS, gapCount, handoverDays, leftToday, parseDay, waitingFromSuccessor } from "./home/handoverDays";

interface Props {
  children: ReactNode;
  /** 전임자(owner) or 후임자(successor) */
  role?: "owner" | "successor";
}

/** 시안 TITLES: 모바일 상단 바에 쓰는 지금 화면 이름. */
const TITLES: Record<string, string> = {
  "": "홈", today: "오늘의 질문", history: "답한 기록", document: "인수인계서", gaps: "빈 칸", files: "업무 문서·목록",
  inbox: "받은 질문", settings: "일정·계획", successor: "인수인계서", "successor/asked": "내가 물어본 것",
};

/**
 * IT다 앱 틀(시안 `shellHTML` + `sideHTML`).
 * - 넓은 화면: 왼쪽 초록 메뉴(`.side`) + 작업 화면(`.mainwrap`)
 * - 좁은 화면(#screen ≤ 900px): 초록 상단 바(`.mtop`) + 왼쪽에서 밀려나오는 서랍 + 뒤 가림막(`.scrim`)
 */
export function HandoverShell({ children, role = "owner" }: Props) {
  const { handoverId = "" } = useParams();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  // 경로 바뀌면 서랍 닫기
  useEffect(() => { setNavOpen(false); }, [location.pathname]);
  // Esc로 서랍 닫기(시안 keydown)
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setNavOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const base = handoverId ? `/handover/${encodeURIComponent(handoverId)}` : "/handover";
  // 후임자는 전임자 화면(`base`)을 열 수 없다(전임자 토큰이 없다). 후임자 쪽 로고·메뉴는 모두 후임자 화면으로 간다.
  const successorHome = handoverId ? `${base}/successor` : "/handover";
  const home = role === "successor" ? successorHome : base;
  const rest = location.pathname.startsWith(base) ? location.pathname.slice(base.length).replace(/^\/|\/$/g, "") : "";
  const title = TITLES[rest] ?? "";

  return (
    <div className="screen" id="screen">
      {/* 시안 CSS의 모바일 치수(--m-*)는 `#app`에 걸려 있다. */}
      <div id="app">
      <div className={`shell${navOpen ? " nav-open" : ""}`}>
        <aside className="side" aria-label="메뉴">
          <Link className="brand" to={home} aria-label="IT다 처음으로"><BrandLogo /><b>IT다</b></Link>
          <div className="role">
            <Link to={base} aria-current={role === "owner" ? "page" : undefined}>전임자</Link>
            <Link to={successorHome} aria-current={role === "successor" ? "page" : undefined}>후임자</Link>
          </div>
          {role === "owner"
            ? <OwnerSide handoverId={handoverId} base={base} />
            : <SuccessorSide handoverId={handoverId} home={successorHome} />}
        </aside>
        <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />
        <div className="mainwrap">
          <header className="mtop">
            <button type="button" className="menu" onClick={() => setNavOpen(true)} aria-label="메뉴 열기" aria-expanded={navOpen}>{I.menu}</button>
            <Link className="brand" to={home} aria-label="IT다 처음으로"><BrandLogo /><b>IT다</b></Link>
            <span className="pg">{title}</span>
          </header>
          <main id="main">{children}</main>
        </div>
      </div>
      </div>
      <NvToastHost />
    </div>
  );
}

function NavItem({ to, icon, label, extra, end }: { to: string; icon: ReactNode; label: string; extra?: ReactNode; end?: boolean }) {
  return <NavLink to={to} end={end}>{icon}<span>{label}</span>{extra}</NavLink>;
}
const cnt = (n: number) => (n ? <span className="cnt">{n}</span> : null);

function OwnerSide({ handoverId, base }: { handoverId: string; base: string }) {
  const api = useApi();
  const enabled = !!handoverId;
  const hq = useQuery({ queryKey: ["handover", handoverId], queryFn: () => api.getHandover(handoverId), enabled });
  const tq = useQuery({ queryKey: ["handover", handoverId, "today"], queryFn: () => api.getHandoverToday(handoverId), enabled });
  const sq = useQuery({ queryKey: ["handover", handoverId, "sheet"], queryFn: () => api.getHandoverSheet(handoverId), enabled });
  const left = leftToday(tq.data), gaps = gapCount(sq.data), waiting = waitingFromSuccessor(tq.data);
  const pct = sq.data?.progress ?? hq.data?.progress;
  const approvedAt = sq.data?.approved_at ?? null;
  const h = hq.data;
  const d = h ? handoverDays(h) : null;

  return (
    <>
      <nav className="nav">
        <NavItem to={base} end icon={I.home} label="홈" />
        <div className="ngrp">인터뷰</div>
        <NavItem to={`${base}/today`} icon={I.mic} label="오늘의 질문" extra={cnt(left)} />
        <NavItem to={`${base}/history`} icon={I.clock} label="답한 기록" />
        <div className="ngrp">인수인계서</div>
        <NavItem to={`${base}/document`} icon={I.doc} label="전체 보기" extra={pct === undefined ? null : <span className="meta">{pct}%</span>} />
        <NavItem to={`${base}/gaps`} icon={I.gap} label="빈 칸" extra={cnt(gaps)} />
        <div className="ngrp">자료</div>
        <NavItem to={`${base}/files`} icon={I.folder} label="업무 문서·목록" />
        <div className="ngrp">후임자</div>
        <NavItem to={`${base}/inbox`} icon={I.inbox} label="받은 질문" extra={cnt(waiting)} />
        <div className="ngrp">설정</div>
        <NavItem to={`${base}/settings`} icon={I.cal} label="일정·계획" />
      </nav>
      <div className="side-foot">
        {d && (
          <>
            <span>{d.day <= d.cd ? `${d.day}일째 · 완성 목표 ${fmtS(d.complete)}` : `완성 목표일 지남 · 발령 ${fmtS(d.dep)}`}</span>
            <div className="bar"><i style={{ width: `${Math.min(100, (d.day / Math.max(1, d.cd)) * 100)}%` }} /></div>
          </>
        )}
        {approvedAt
          ? <span className="done">✓ {fmtS(parseDay(approvedAt))}에 후임자에게 넘겼어요</span>
          : <Link className="btn sun block small" to={`${base}/document?approve=1`}>후임자에게 넘기기</Link>}
        <p className="motto">AI는 질문만 해요. 노하우는 {h?.owner_name ? `${h.owner_name} 님의` : "전임자의"} 것이에요.</p>
      </div>
    </>
  );
}

function SuccessorSide({ handoverId, home }: { handoverId: string; home: string }) {
  const api = useApi();
  // 후임자 토큰으로 열 수 있는 것만 부른다(전임자 API는 부르지 않는다).
  const aq = useQuery({ queryKey: ["handover", handoverId, "asked"], queryFn: () => api.getSuccessorAsked(handoverId), enabled: !!handoverId });
  return (
    <>
      <nav className="nav">
        <NavItem to={home} end icon={I.doc} label="인수인계서" />
        <NavItem to={handoverId ? `${home}/asked` : home} icon={I.chat} label="내가 물어본 것" extra={cnt(aq.data?.length ?? 0)} />
      </nav>
      <div className="side-foot">
        <p className="motto">AI는 질문만 했어요. 모든 내용은 전임자가 직접 말씀하신 거예요.</p>
      </div>
    </>
  );
}
