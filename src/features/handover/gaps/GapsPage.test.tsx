import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import type { ExplainApi } from "@/services/api/ExplainApi";
import type { HandoverSheet, HandoverToday } from "@/domain/types";
import { FAKE_SHEET } from "../sheet/fixtures";
import { GapsPage } from "./GapsPage";

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const services = { api } as any;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={["/handover/h1/gaps"]}>
          <Routes>
            <Route path="/handover/:id/gaps" element={<GapsPage handoverId="h1" />} />
            <Route path="/handover/:id/today" element={<p>오늘의 질문 화면</p>} />
          </Routes>
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

const TODAY: HandoverToday = {
  today: "2026-11-28",
  day_index: 1,
  estimated_minutes: 5,
  done: 0,
  total: 1,
  questions: [
    {
      id: "q9",
      task_id: "t1",
      task_name: FAKE_SHEET.tasks[0]!.name,
      kind: "practice",
      status: "pending",
      scheduled_date: "2026-11-28",
      anchor: null,
      turns: [
        { id: "q9-t1", kind: "main", prompt: "민원 접수는 실제로 어떤 순서로 하세요?", quote: null, status: "pending", transcript: null, speech_url: "/s" },
      ],
    },
  ],
};

describe("빈 칸 화면", () => {
  it("업무마다 비어 있는 칸만 시안 이름으로 모으고, 총 개수를 제목에 보여 준다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => FAKE_SHEET),
      getHandoverToday: vi.fn(async () => TODAY),
    });
    const total = FAKE_SHEET.tasks.reduce((n, t) => n + t.gaps.length, 0);
    expect(await screen.findByRole("heading", { level: 1, name: `빈 칸 ${total}곳` })).toBeInTheDocument();

    const t1 = FAKE_SHEET.tasks[0]!;
    const group = screen.getByRole("region", { name: t1.name });
    expect(within(group).getByText(`${t1.gaps.length}곳 비어 있어요`)).toBeInTheDocument();
    expect(within(group).getByText("일의 순서")).toBeInTheDocument();
    // 오늘 몫에 이 칸(일의 순서) 질문이 있으면 시안처럼 질문 카드로 보여 준다(빈 칸 줄 대신)
    expect(within(group).getByText("민원 접수는 실제로 어떤 순서로 하세요?")).toBeInTheDocument();
    expect(within(group).getByRole("link", { name: "답하기" })).toHaveAttribute("href", "/handover/h1/today");
    expect(within(group).queryAllByText("아직 비어 있어요")).toHaveLength(t1.gaps.length - 1);

    const t2 = FAKE_SHEET.tasks[1]!;
    const g2 = screen.getByRole("region", { name: t2.name });
    expect(within(g2).getAllByText("아직 비어 있어요")).toHaveLength(t2.gaps.length);
  });

  it("빈 칸 줄의 [오늘 질문에서 채우기]를 누르면 오늘의 질문으로 간다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => FAKE_SHEET),
      getHandoverToday: vi.fn(async () => TODAY),
    });
    fireEvent.click((await screen.findAllByRole("button", { name: "오늘 질문에서 채우기" }))[0]!);
    expect(await screen.findByText("오늘의 질문 화면")).toBeInTheDocument();
  });

  it("빈 칸이 없으면 시안의 빈 상태와 인수인계서 링크를 보여 준다", async () => {
    const full: HandoverSheet = { ...FAKE_SHEET, tasks: FAKE_SHEET.tasks.map((t) => ({ ...t, gaps: [] })) };
    renderPage({
      getHandoverSheet: vi.fn(async () => full),
      getHandoverToday: vi.fn(async () => TODAY),
    });
    expect(await screen.findByText("빈 칸이 하나도 없어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "인수인계서 보기" })).toHaveAttribute("href", "/handover/h1/document");
  });
});
