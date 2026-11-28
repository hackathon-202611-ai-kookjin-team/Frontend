import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import type { ExplainApi } from "@/services/api/ExplainApi";
import type { HandoverSentence } from "@/domain/types";
import { HistoryPage } from "./HistoryPage";

function sent(over: Partial<HandoverSentence>): HandoverSentence {
  return {
    id: "s1",
    text: "문장",
    basis: [],
    edited: false,
    original_text: null,
    raw: false,
    masked: false,
    pii_check: false,
    changed_after_approval: false,
    added_on: "2026-11-28",
    is_new_today: false,
    ...over,
  };
}

function makeApi(): ExplainApi {
  return {
    getHandover: vi.fn().mockResolvedValue({ id: "h1", owner_name: "김지원", today: "2026-11-29", day_index: 2 }),
    getHandoverToday: vi.fn().mockResolvedValue({
      today: "2026-11-29",
      day_index: 2,
      estimated_minutes: 4,
      done: 1,
      total: 1,
      questions: [
        {
          id: "q1", task_id: "t1", task_name: "민원 처리", kind: "exception", status: "answered", scheduled_date: "2026-11-29", anchor: null,
          turns: [{ id: "turn1", kind: "main", prompt: "예외가 있나요?", quote: null, status: "answered", transcript: "법인이면 달라요.", speech_url: "" }],
        },
      ],
    }),
    getHandoverSheet: vi.fn().mockResolvedValue({
      handover_id: "h1",
      today: "2026-11-29",
      progress: 40,
      approved_at: null,
      approval_notes: { gaps: 0, raw_sentences: 0, pii_check_sentences: 0, audio_pii_notice: true },
      tasks: [
        {
          task_id: "t1", name: "민원 처리", progress: 40, gaps: [],
          sections: {
            procedure: [sent({ id: "s1", text: "민원은 건축과로 보낸다.", added_on: "2026-11-28",
              basis: [{ answer_id: "a0", question_id: "q0", turn_id: "old", quote: "건축과로 보내요", start_ms: null, end_ms: null }] })],
            exceptions: [sent({ id: "s2", text: "법인 민원은 다르게 처리한다.", added_on: "2026-11-29",
              basis: [{ answer_id: "a1", question_id: "q1", turn_id: "turn1", quote: "법인이면 달라요", start_ms: 0, end_ms: 3000 }] })],
            people: [], schedule: [], mistakes: [],
          },
        },
      ],
    }),
    handoverMediaUrl: vi.fn().mockReturnValue("http://localhost/audio"),
  } as unknown as ExplainApi;
}

function renderPage(api: ExplainApi) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const services = { api, createTranscriber: () => ({ supported: false, start: vi.fn(), stop: vi.fn() }) } as any;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter>
          <HistoryPage handoverId="h1" />
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("답한 기록 화면", () => {
  it("인수인계서 문장을 적힌 날별로(최신 먼저) 묶고 몇째 날인지 적는다", async () => {
    renderPage(makeApi());
    const heads = await screen.findAllByRole("heading", { level: 2 });
    expect(heads.map((h) => h.textContent)).toEqual([
      "11월 29일 (일) · 2일째 · 1문장",
      "11월 28일 (토) · 1일째 · 1문장",
    ]);
  });

  it("오늘 문장엔 여쭌 질문·하신 말씀·녹음·적은 문장을 보여 준다", async () => {
    const api = makeApi();
    renderPage(api);
    const item = (await screen.findByText("법인 민원은 다르게 처리한다.")).closest(".hitem") as HTMLElement;
    expect(within(item).getByText("예외가 있나요?")).toBeInTheDocument();
    expect(within(item).getByText("김지원 님이 하신 말씀")).toBeInTheDocument();
    expect(within(item).getByText("법인이면 달라요", { selector: "mark" })).toBeInTheDocument();
    expect(within(item).getByRole("button", { name: "녹음 듣기" })).toBeInTheDocument();
    expect(within(item).getByText("인수인계서에 적은 문장 · 민원 처리 › 애매할 때 판단 기준")).toBeInTheDocument();
    expect(within(item).getByRole("link", { name: "인수인계서에서 보기 ›" })).toHaveAttribute("href", "/handover/h1/document");
    expect(api.handoverMediaUrl).toHaveBeenCalledWith("h1", "/api/handovers/h1/answers/a1/audio", "owner");
  });

  it("지난 날 문장은 질문 글이 없어 말씀과 문장만, 글로 쓴 답이면 녹음 대신 안내를 보여 준다", async () => {
    renderPage(makeApi());
    const item = (await screen.findByText("민원은 건축과로 보낸다.")).closest(".hitem") as HTMLElement;
    expect(within(item).queryByText("AI가 여쭌 것")).not.toBeInTheDocument();
    expect(within(item).getByText("건축과로 보내요", { selector: "mark" })).toBeInTheDocument();
    expect(within(item).getByText("글로 쓰신 답이라 녹음은 없어요.")).toBeInTheDocument();
  });
});
