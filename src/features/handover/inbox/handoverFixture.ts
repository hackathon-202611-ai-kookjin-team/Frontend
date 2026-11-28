// 전임자 화면 테스트(받은 질문·업무 문서·일정)가 같이 쓰는 Handover 예시.
import type { Handover } from "@/domain/types";

export function makeHandover(over: Partial<Handover> = {}): Handover {
  return {
    id: "h1", title: "건축과", owner_name: "김지원", departure_date: "2026-12-15", complete_by: "2026-12-12",
    today: "2026-12-03", day_index: 3, phase: "preview", demo: true, progress: 40,
    owner_token: null, successor_token: null, successor_url: null, created_at: "2026-12-01T00:00:00Z",
    tasks_status: "ready", documents: [], tasks: [],
    plan: { questions_per_day: 4, suggested_per_day: 4, total_questions: 20, answered: 8, days: 3, finish_date: "2026-12-05" },
    ...over,
  };
}
