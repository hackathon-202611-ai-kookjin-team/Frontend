// 인수인계서·빈 칸 화면이 함께 쓰는 것: 시안(webview)의 칸 이름·날짜 표기·아이콘.
import { Link } from "react-router";
import type { HandoverQuestion, HandoverQuestionKind, HandoverSectionKey, HandoverToday } from "@/domain/types";

/** 시안 SECS의 칸 이름(순서도 시안 그대로). */
export const SECTIONS: { key: HandoverSectionKey; name: string }[] = [
  { key: "procedure", name: "일의 순서" },
  { key: "exceptions", name: "애매할 때 판단 기준" },
  { key: "people", name: "같이 일하는 사람" },
  { key: "schedule", name: "꼭 챙길 일정" },
  { key: "mistakes", name: "자주 하는 실수" },
];

/** 오늘의 질문 종류 → 그 답이 들어갈 칸. 다시 묻기·후임자 질문은 칸이 정해져 있지 않다. */
export const KIND_SECTION: Partial<Record<HandoverQuestionKind, HandoverSectionKey>> = {
  practice: "procedure",
  exception: "exceptions",
  people: "people",
  schedule: "schedule",
  mistake: "mistakes",
};

/** "2026-12-03" → "12월 3일 (목)" (시안 fmtD) */
export function fmtD(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
}

/** 시안 아이콘 I.chev / I.play / I.stop */
export function ChevIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M7 4l13 8-13 8z" fill="currentColor" />
    </svg>
  );
}

export function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}

/** 오늘 몫에서 아직 답하지 않은, 이 업무·이 칸을 채울 질문들 */
export function pendingFor(today: HandoverToday | undefined, taskId: string, key: HandoverSectionKey): HandoverQuestion[] {
  return (today?.questions ?? []).filter((q) => q.task_id === taskId && q.status === "pending" && KIND_SECTION[q.kind] === key);
}

/**
 * 시안 qCard(답하기 전 모습). 답은 오늘의 질문 화면에서 받으므로 [답하기]는 그 화면으로 간다.
 * 질문 문장은 API가 준 본 질문(`turns[0].prompt`) 그대로.
 */
export function PendingQCard({ q, todayPath }: { q: HandoverQuestion; todayPath: string }) {
  const started = q.turns.some((t) => t.status === "answered");
  const label = q.kind === "successor" ? "후임자가 궁금해해요" : q.kind === "reask" ? "조금 더 여쭤볼게요" : "여쭤볼게요";
  return (
    <div className="qcard" id={`card-${q.id}`}>
      <span className="qlabel">{label}</span>
      <p className="qc-q">{q.turns[0]?.prompt ?? ""}</p>
      <div className="row">
        <Link className="btn primary small" to={todayPath}>{started ? "이어서 답하기" : "답하기"}</Link>
        {started && <span className="sub">답하시던 중이에요</span>}
      </div>
    </div>
  );
}
