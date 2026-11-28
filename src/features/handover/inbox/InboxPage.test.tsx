import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import type { HandoverQuestion, HandoverToday } from "@/domain/types";
import { makeHandover } from "./handoverFixture";
import { InboxPage } from "./InboxPage";

function q(id: string, over: Partial<HandoverQuestion> = {}): HandoverQuestion {
  return {
    id, task_id: "t1", task_name: "민원 접수", kind: "successor", status: "pending", scheduled_date: "2026-12-03", anchor: null,
    turns: [{ id: `${id}-t1`, kind: "main", prompt: `${id} 드론을 써도 돼요?`, quote: null, status: "pending", transcript: null, speech_url: "" }],
    ...over,
  };
}

function today(questions: HandoverQuestion[]): HandoverToday {
  return { today: "2026-12-03", day_index: 3, estimated_minutes: 8, done: 0, total: questions.length, questions };
}

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as unknown as Services;
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <ServicesProvider services={services}>
          <InboxPage handoverId="h1" />
        </ServicesProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("InboxPage (받은 질문)", () => {
  it("오늘의 질문 중 후임자가 넘긴 것(kind successor)만 카드로 보여 준다", async () => {
    const regular = q("q9", { kind: "exception" });
    renderPage({
      getHandover: vi.fn(async () => makeHandover()),
      getHandoverToday: vi.fn(async () => today([q("q1"), regular])),
      getHandoverSheet: vi.fn(async () => ({ approved_at: "2026-12-02T03:00:00Z" }) as never),
    });
    expect(await screen.findByText("q1 드론을 써도 돼요?")).toBeInTheDocument();
    expect(screen.queryByText("q9 드론을 써도 돼요?")).toBeNull();
    expect(screen.getByText("후임자가 인수인계서에서 답을 못 찾아 김지원 님께 넘긴 질문이에요.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "12월 2일 (수)에 후임자에게 넘기셨어요" })).toBeInTheDocument();
  });

  it("답하기 → 글로 답하면 answerHandoverTurn으로 보내고 고맙다는 안내를 보여 준다", async () => {
    const pending = q("q1");
    const answered = q("q1", { status: "answered", turns: [{ ...pending.turns[0]!, status: "answered", transcript: "드론은 안 써요." }] });
    const getHandoverToday = vi.fn().mockResolvedValueOnce(today([pending])).mockResolvedValue(today([answered]));
    const answerHandoverTurn = vi.fn(async () => ({}) as never);
    renderPage({
      getHandover: vi.fn(async () => makeHandover()),
      getHandoverToday,
      getHandoverSheet: vi.fn(async () => ({ approved_at: null }) as never),
      answerHandoverTurn,
    });
    fireEvent.click(await screen.findByRole("button", { name: "답하기" }));
    fireEvent.change(screen.getByLabelText("글로 답하기"), { target: { value: "드론은 안 써요." } });
    fireEvent.click(screen.getByRole("button", { name: "이렇게 답할게요" }));
    await waitFor(() => expect(answerHandoverTurn).toHaveBeenCalledWith("h1", "q1", "q1-t1", { transcript: "드론은 안 써요." }));
    expect(await screen.findByText("고마워요. 후임자에게도 답이 생겼다고 알려 줬어요.")).toBeInTheDocument();
  });

  it("넘긴 뒤 기다리는 질문이 없으면 '기다리는 질문이 없어요', 오늘 답한 건 '답해 주신 질문'에 모은다", async () => {
    const done = q("q2", { status: "answered", turns: [{ ...q("q2").turns[0]!, status: "answered", transcript: "건설과로 넘겨요." }] });
    renderPage({
      getHandover: vi.fn(async () => makeHandover()),
      getHandoverToday: vi.fn(async () => today([done])),
      getHandoverSheet: vi.fn(async () => ({ approved_at: null }) as never),
    });
    expect(await screen.findByRole("heading", { name: "기다리는 질문이 없어요" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "답해 주신 질문" })).toBeInTheDocument();
    expect(screen.getByText("건설과로 넘겨요.")).toBeInTheDocument();
  });

  it("넘기기 전이면 '아직 후임자에게 넘기기 전이에요'와 인수인계서로 가는 넘기기 링크를 보여 준다", async () => {
    const getHandoverSheet = vi.fn();
    renderPage({
      getHandover: vi.fn(async () => makeHandover({ phase: "interview" })),
      getHandoverToday: vi.fn(async () => today([])),
      getHandoverSheet,
    });
    expect(await screen.findByRole("heading", { name: "아직 후임자에게 넘기기 전이에요" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "후임자에게 넘기기" })).toHaveAttribute("href", "/handover/h1/document");
    expect(screen.getByText(/완성 목표일은 12월 12일 \(토\)이에요/)).toBeInTheDocument();
    expect(getHandoverSheet).not.toHaveBeenCalled();
  });
});
