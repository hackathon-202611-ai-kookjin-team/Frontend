// 후임자 화면(인수인계서·내가 물어본 것)이 같이 쓰는 조각. 시안(vSucc·vMine)의 클래스 이름을 그대로 쓴다.
import type { HandoverSectionKey } from "@/domain/types";

/** 시안 SECS의 칸 이름. */
export const SECTIONS: { key: HandoverSectionKey; label: string }[] = [
  { key: "procedure", label: "일의 순서" },
  { key: "exceptions", label: "애매할 때 판단 기준" },
  { key: "people", label: "같이 일하는 사람" },
  { key: "schedule", label: "꼭 챙길 일정" },
  { key: "mistakes", label: "자주 하는 실수" },
];
export const SECTION_LABEL = Object.fromEntries(SECTIONS.map((x) => [x.key, x.label])) as Record<string, string>;

export const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** "11월 28일 (토)" — 시안 fmtD */
export function fmtD(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
}

export function mmss(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/* ── 시안 아이콘(I) ── */
const sv = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const SendIcon = () => (
  <svg {...sv} width="18" height="18" strokeWidth={2.4}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const ChevIcon = () => (
  <svg {...sv} strokeWidth={2.4}><path d="M6 9l6 6 6-6" /></svg>
);
export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
);
export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
);
