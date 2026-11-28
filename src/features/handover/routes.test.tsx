import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import { clearHandoverTokenMemory, loadHandoverToken } from "@/services/api/handoverToken";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { vi } from "vitest";
import { HandoverSheetRoute, HandoverSuccessorRoute, HandoverTodayRoute } from "./routes";

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname + l.search}</output>;
}

function makeServices() {
  const api = {
    getHandover: vi.fn().mockResolvedValue({ id: "h1", progress: 0, tasks: [], plan: { questions_per_day: 4, total_questions: 10, answered: 0 } }),
    getHandoverSheet: vi.fn().mockResolvedValue({ handover_id: "h1", today: "2026-11-28", progress: 0, approved_at: null, approval_notes: { gaps: 0, raw_sentences: 0, pii_check_sentences: 0, audio_pii_notice: true }, tasks: [] }),
    getHandoverToday: vi.fn().mockResolvedValue({ today: "2026-11-28", day_index: 1, estimated_minutes: 8, done: 0, total: 0, questions: [] }),
    handoverMediaUrl: vi.fn().mockReturnValue(""),
    getSuccessorSheet: vi.fn().mockResolvedValue(null),
    askSuccessor: vi.fn(),
    getSuccessorAsked: vi.fn().mockResolvedValue([]),
  } as unknown as ExplainApi;
  return { api, createTranscriber: () => ({ supported: false, start: vi.fn(), stop: vi.fn() }), questionSpeaker: undefined };
}

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={makeServices() as any}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/handover/:handoverId/today" element={<HandoverTodayRoute />} />
            <Route path="/handover/:handoverId/document" element={<HandoverSheetRoute />} />
            <Route path="/handover/:handoverId/successor" element={<HandoverSuccessorRoute />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  localStorage.clear();
  clearHandoverTokenMemory();
});

describe("전임자 메뉴(셸)", () => {
  it("오늘의 질문 화면에서는 오늘의 질문 메뉴만 지금 화면이다(홈은 end)", async () => {
    renderAt("/handover/h1/today");
    const today = await screen.findByRole("link", { name: /^오늘의 질문/ });
    const sheet = screen.getByRole("link", { name: /^전체 보기/ });
    const home = screen.getByRole("link", { name: "홈" });
    expect(today).toHaveAttribute("aria-current", "page");
    expect(sheet).not.toHaveAttribute("aria-current");
    expect(home).not.toHaveAttribute("aria-current");
    expect(today).toHaveAttribute("href", "/handover/h1/today");
    expect(sheet).toHaveAttribute("href", "/handover/h1/document");
    expect(home).toHaveAttribute("href", "/handover/h1");
  });

  it("인수인계서 화면에서는 전체 보기만 지금 화면이다", () => {
    renderAt("/handover/h1/document");
    expect(screen.getByRole("link", { name: /^전체 보기/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /^오늘의 질문/ })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "홈" })).not.toHaveAttribute("aria-current");
  });
});

describe("후임자 링크", () => {
  it("?token=을 후임자 토큰으로 보관하고 주소에서 지운다(다른 쿼리는 남긴다)", async () => {
    renderAt("/handover/h1/successor?token=suc-abc&from=mail");
    expect(loadHandoverToken("h1", "successor")).toBe("suc-abc");
    expect(loadHandoverToken("h1", "owner")).toBeNull();
    expect(await screen.findByText("/handover/h1/successor?from=mail")).toBeInTheDocument();
  });

  it("토큰 없이 다시 열면 보관한 토큰을 그대로 둔다", () => {
    localStorage.setItem("seolmyeong.handoverToken.successor.h1", "kept");
    renderAt("/handover/h1/successor");
    expect(loadHandoverToken("h1", "successor")).toBe("kept");
    expect(screen.getByTestId("where")).toHaveTextContent("/handover/h1/successor");
  });
});
