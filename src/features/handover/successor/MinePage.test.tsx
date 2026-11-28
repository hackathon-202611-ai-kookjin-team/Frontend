import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import type { HandoverAsked } from "@/domain/types";
import { MinePage } from "./MinePage";

const ASKED: HandoverAsked[] = [
  { question_id: "q1", question: "현장조사 담당자는?", status: "pending", asked_at: "2026-11-28T03:00:00Z" },
  { question_id: "q2", question: "예산 처리 절차는?", status: "answered", asked_at: "2026-11-28T03:00:00Z" },
];

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as unknown as Services;
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <ServicesProvider services={services}>
          <MinePage handoverId="h1" />
        </ServicesProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("MinePage (내가 물어본 것)", () => {
  it("넘긴 질문을 날짜·상태와 함께 보여 준다", async () => {
    renderPage({ getSuccessorAsked: vi.fn(async () => ASKED) });
    expect(await screen.findByText("현장조사 담당자는?")).toBeInTheDocument();
    expect(screen.getByText("답을 기다리고 있어요")).toHaveClass("chip", "gray");
    expect(screen.getByText("답이 왔어요")).toHaveClass("chip", "pri");
    expect(screen.getAllByText("11월 28일 (토)")).toHaveLength(2);
  });

  it("답이 온 질문은 '다시 물어보기'로 같은 질문을 다시 묻고 답을 그 자리에 보여 준다", async () => {
    const askSuccessor = vi.fn(async () => ({
      status: "answered" as const, answer: "예산은 회계과와 협의해요.", sentences: ["s1"], basis: [], forwarded_question_id: null,
    }));
    renderPage({ getSuccessorAsked: vi.fn(async () => ASKED), askSuccessor });
    fireEvent.click(await screen.findByRole("button", { name: "다시 물어보기" }));
    await waitFor(() => expect(askSuccessor).toHaveBeenCalledWith("h1", "예산 처리 절차는?"));
    expect(await screen.findByText("예산은 회계과와 협의해요.")).toBeInTheDocument();
  });

  it("물어본 게 없으면 빈 화면과 인수인계서로 가는 링크를 보여 준다", async () => {
    renderPage({ getSuccessorAsked: vi.fn(async () => []) });
    expect(await screen.findByRole("heading", { name: "아직 물어본 게 없어요" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "인수인계서로 가기" })).toHaveAttribute("href", "/handover/h1/successor");
  });
});
