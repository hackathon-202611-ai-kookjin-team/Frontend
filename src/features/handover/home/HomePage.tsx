import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { HandoverSectionKey, HandoverSheet } from "@/domain/types";
import { I } from "./icons";
import { dayDiff, fmtD, fmtS, gapCount, handoverDays, leftToday, parseDay, SECTION_NAME, waitingFromSuccessor } from "./handoverDays";

/** 최근에 채워진 문장(시안 recent): 추가된 날 최신 순, 같은 날이면 뒤에 있는 것 먼저, 4개. */
function recentSentences(sheet: HandoverSheet | undefined) {
  if (!sheet) return [];
  const all = sheet.tasks.flatMap((t) =>
    (Object.keys(SECTION_NAME) as HandoverSectionKey[]).flatMap((k) =>
      (t.sections[k] ?? []).map((s) => ({ s, task: t.name, sec: k }))));
  return all
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => b.s.added_on.slice(0, 10).localeCompare(a.s.added_on.slice(0, 10)) || b.i - a.i)
    .slice(0, 4);
}

/** 전임자 홈(시안 vHome). */
export function HomePage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const navigate = useNavigate();
  const base = `/handover/${encodeURIComponent(handoverId)}`;
  const hq = useQuery({ queryKey: ["handover", handoverId], queryFn: () => api.getHandover(handoverId) });
  const tq = useQuery({ queryKey: ["handover", handoverId, "today"], queryFn: () => api.getHandoverToday(handoverId) });
  const sq = useQuery({ queryKey: ["handover", handoverId, "sheet"], queryFn: () => api.getHandoverSheet(handoverId) });

  if (hq.isError) {
    return <div className="page"><div className="card"><h2>인수인계를 열지 못했어요</h2><p className="sub">{handoverErrorMessage(hq.error)}</p></div></div>;
  }
  const h = hq.data;
  if (!h) return <div className="page" aria-busy="true"><p className="sub">불러오는 중이에요…</p></div>;

  const d = handoverDays(h);
  const sheet = sq.data;
  const left = leftToday(tq.data), gaps = gapCount(sheet), waiting = waitingFromSuccessor(tq.data);
  const approved = !!sheet?.approved_at;
  const pct = sheet?.progress ?? h.progress;
  const sentCount = sheet ? sheet.tasks.reduce((a, t) => a + Object.values(t.sections).reduce((b, ss) => b + ss.length, 0), 0) : 0;
  const recent = recentSentences(sheet);
  const minutes = tq.data && tq.data.total ? Math.max(1, Math.round((tq.data.estimated_minutes * left) / tq.data.total)) : left * 2;

  const title = d.day <= d.cd ? `${h.owner_name} 님, 오늘은 ${d.day}일째예요` : d.day < d.dd ? "후임자가 미리 읽고 있어요" : "발령일이 됐어요";
  const sub = `${fmtD(d.today)} · 발령까지 ${Math.max(0, dayDiff(d.today, d.dep))}일 · 완성 목표 ${fmtD(d.complete)}`;
  const approve = `${base}/document?approve=1`;
  const act = left
    ? <Link className="btn primary" to={`${base}/today`}>{I.mic} 오늘 질문 답하기</Link>
    : !approved && d.day >= d.cd ? <Link className="btn primary" to={approve}>후임자에게 넘기기</Link> : null;
  const nowLeft = ((Math.min(d.day, d.dd) - 0.5) / Math.max(1, d.dd)) * 100;

  return (
    <div className="page">
      <div className="ph">
        <div><h1>{title}</h1><p>{sub}</p></div>
        {act && <div className="ph-act">{act}</div>}
      </div>
      <div className="stats">
        <Link className="stat hot" to={`${base}/today`}>
          <span className="sub">오늘의 질문</span>
          <b>{left ? `${left}가지 남았어요` : "다 답하셨어요"}</b>
          <span>{left ? `약 ${minutes}분 · 답하러 가기 ›` : "다음 질문은 내일 ›"}</span>
        </Link>
        <Link className="stat" to={`${base}/document`}>
          <span className="sub">인수인계서</span>
          <b>{pct}%</b>
          <div className="bar"><i style={{ width: `${pct}%` }} /></div>
          <span>문장 {sentCount}개 · 보기 ›</span>
        </Link>
        <Link className="stat" to={`${base}/gaps`}>
          <span className="sub">빈 칸</span>
          <b>{gaps}곳</b>
          <span>{gaps ? "채우러 가기 ›" : "다 채워졌어요"}</span>
        </Link>
        <Link className="stat" to={`${base}/inbox`}>
          <span className="sub">후임자</span>
          <b>{approved ? (waiting ? `질문 ${waiting}개` : "넘겼어요") : "넘기기 전"}</b>
          <span>{approved ? (waiting ? "답하러 가기 ›" : "받은 질문 ›") : `${fmtS(d.complete)}에 넘겨요 ›`}</span>
        </Link>
      </div>
      <div className="card">
        <div className="tl">
          <span className="tl-now" style={{ left: `calc(${Math.min(100, nowLeft)}% - 1px)` }} />
          <div className="tl-bar">
            <span className="tl-int" style={{ flex: d.cd }}>이야기 나누는 {d.cd}일</span>
            <span className="tl-pre" style={{ flex: Math.max(0, d.dd - d.cd) }}>후임자 미리보기 {d.dd - d.cd}일</span>
          </div>
          <div className="tl-cap"><span>{fmtS(d.start)} 시작</span><span>{fmtS(d.complete)} 완성 목표</span><span>{fmtS(d.dep)} 발령</span></div>
        </div>
      </div>
      <section className="card">
        <div className="row between"><h2>최근에 채워진 문장</h2><Link className="link" to={`${base}/document`}>인수인계서 전체 보기 ›</Link></div>
        <div>
          {recent.length === 0 && <p className="sub">아직 채워진 문장이 없어요. 오늘 질문에 답하시면 여기에 보여요.</p>}
          {recent.map(({ s, task, sec }) => (
            <button key={s.id} type="button" className="fitem" style={{ width: "100%" }} onClick={() => void navigate(`${base}/document#sent-${s.id}`)}>
              <small>{task} › {SECTION_NAME[sec]} · {fmtS(parseDay(s.added_on))}</small>
              <p>{s.text}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
