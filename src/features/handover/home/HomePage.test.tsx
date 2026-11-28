import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import { HomePage } from "./HomePage";

const sent = (id: string, text: string, added_on: string) => ({ id, text, added_on, basis: [], edited: false, original_text: null, raw: false, masked: false, pii_check: false, changed_after_approval: false, is_new_today: false });
const empty = { procedure: [], exceptions: [], people: [], schedule: [], mistakes: [] };

function renderHome(left: number) {
  const api = {
    getHandover: vi.fn().mockResolvedValue({ id: "h1", owner_name: "김민수", today: "2026-11-30", day_index: 3, complete_by: "2026-12-07", departure_date: "2026-12-10", progress: 30 }),
    getHandoverToday: vi.fn().mockResolvedValue({
      today: "2026-11-30", day_index: 3, estimated_minutes: 8, done: 4 - left, total: 4,
      questions: Array.from({ length: 4 }, (_, i) => ({ id: `q${i}`, kind: "people", status: i < left ? "pending" : "answered" })),
    }),
    getHandoverSheet: vi.fn().mockResolvedValue({
      handover_id: "h1", today: "2026-11-30", progress: 35, approved_at: null,
      tasks: [{ task_id: "t1", name: "위반건축물 민원", progress: 35, gaps: ["people"], sections: {
        ...empty,
        procedure: [sent("s1", "오래된 문장", "2026-11-28"), sent("s2", "어제 문장", "2026-11-29")],
        exceptions: [sent("s3", "오늘 문장", "2026-11-30")],
      } }],
    }),
  };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <ServicesProvider services={{ api } as any}>
        <MemoryRouter><HomePage handoverId="h1" /></MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("홈(시안 vHome)", () => {
  it("인사·통계·일정 막대·최근 문장을 서버 값으로 그린다", async () => {
    renderHome(2);
    expect(await screen.findByRole("heading", { level: 1, name: "김민수 님, 오늘은 3일째예요" })).toBeInTheDocument();
    expect(screen.getByText("11월 30일 (월) · 발령까지 10일 · 완성 목표 12월 7일 (월)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /오늘 질문 답하기/ })).toHaveAttribute("href", "/handover/h1/today");
    expect(await screen.findByText("2가지 남았어요")).toBeInTheDocument();
    expect(screen.getByText("약 4분 · 답하러 가기 ›")).toBeInTheDocument();
    expect(await screen.findByText("35%")).toBeInTheDocument();
    expect(screen.getByText("문장 3개 · 보기 ›")).toBeInTheDocument();
    expect(screen.getByText("1곳")).toBeInTheDocument();
    expect(screen.getByText("12.7에 넘겨요 ›")).toBeInTheDocument();
    // 시작일 = 오늘 - (3-1)일, 완성 목표 10일째, 발령 13일째
    expect(screen.getByText("이야기 나누는 10일")).toBeInTheDocument();
    expect(screen.getByText("후임자 미리보기 3일")).toBeInTheDocument();
    expect(screen.getByText("11.28 시작")).toBeInTheDocument();
    const recent = screen.getAllByRole("button").map((b) => b.querySelector("p")?.textContent);
    expect(recent).toEqual(["오늘 문장", "어제 문장", "오래된 문장"]);
    expect(screen.getByText("위반건축물 민원 › 애매할 때 판단 기준 · 11.30")).toBeInTheDocument();
  });

  it("오늘 질문을 다 답하면 '다 답하셨어요'이고 답하기 버튼은 없다", async () => {
    renderHome(0);
    expect(await screen.findByText("다 답하셨어요")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /오늘 질문 답하기/ })).toBeNull();
  });
});
