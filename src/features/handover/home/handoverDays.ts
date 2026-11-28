import type { Handover, HandoverSectionKey, HandoverSheet, HandoverToday } from "@/domain/types";

/** "2026-11-28"(또는 ISO 시각)을 그 날의 0시로. */
export function parseDay(s: string): Date {
  if (s.length > 10) {
    const t = new Date(s);
    if (!Number.isNaN(t.getTime())) return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }
  const [y = 1970, m = 1, d = 1] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const dayDiff = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 864e5);
/** 시안 fmtD: "12월 7일 (월)" */
export const fmtD = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
/** 시안 fmtS: "12.7" */
export const fmtS = (d: Date) => `${d.getMonth() + 1}.${d.getDate()}`;

/** 시안 SECS의 칸 이름. */
export const SECTION_NAME: Record<HandoverSectionKey, string> = {
  procedure: "일의 순서",
  exceptions: "애매할 때 판단 기준",
  people: "같이 일하는 사람",
  schedule: "꼭 챙길 일정",
  mistakes: "자주 하는 실수",
};

/**
 * 시안의 날짜 계산(DAY0·completeDay·depDay)을 서버 값으로.
 * - day: 오늘이 며칠째(`day_index`, 1부터)
 * - cd: 완성 목표일이 며칠째, dd: 발령일이 며칠째
 */
export function handoverDays(h: Pick<Handover, "today" | "day_index" | "complete_by" | "departure_date">) {
  const today = parseDay(h.today);
  const start = addDays(today, -(h.day_index - 1));
  const complete = parseDay(h.complete_by);
  const dep = parseDay(h.departure_date);
  const cd = dayDiff(start, complete) + 1;
  const dd = dayDiff(start, dep) + 1;
  return { day: h.day_index, today, start, complete, dep, cd, dd };
}

/** 오늘 아직 답하지 않은 질문 수(시안 openItems). 미룬 질문(skipped)·해당 없음은 뺀다. */
export const leftToday = (t: HandoverToday | undefined) => (t ? t.questions.filter((q) => q.status === "pending").length : 0);

/** 후임자가 넘겨 아직 답하지 않은 질문 수(시안 waiting). 오늘 몫에 들어온 것만 보인다. */
export const waitingFromSuccessor = (t: HandoverToday | undefined) =>
  t ? t.questions.filter((q) => q.kind === "successor" && q.status === "pending").length : 0;

/** 아직 문장이 없는 칸 수(시안 gapCount). */
export const gapCount = (s: HandoverSheet | undefined) => (s ? s.tasks.reduce((a, t) => a + t.gaps.length, 0) : 0);
