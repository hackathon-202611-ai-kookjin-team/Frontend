import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/services/api/ExplainApi";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import type {
  HandoverAskResult,
  HandoverAsked,
  HandoverSuccessorSheet,
} from "@/domain/types";
import { SuccessorPage } from "./SuccessorPage";

function makeSheet(overrides: Partial<HandoverSuccessorSheet> = {}): HandoverSuccessorSheet {
  return {
    handover_id: "h1",
    today: "2026-11-28",
    progress: 0,
    approved_at: null,
    tasks: [
      {
        task_id: "t1",
        name: "민원 처리",
        progress: 0,
        gaps: [],
        sections: {
          procedure: [{ id: "s1", text: "민원을 접수한다.", edited: false, raw: false, changed_after_approval: false, masked: false, pii_check: false, added_on: "2026-11-28", is_new_today: false, basis: [] }],
          exceptions: [],
          people: [],
          schedule: [],
          mistakes: [],
        },
      },
    ],
    ...overrides,
  };
}

function makeAnswered(overrides: Partial<HandoverAskResult & { status: "answered" }> = {}): HandoverAskResult {
  return {
    status: "answered",
    answer: "민원 접수 담당자에게 연락하세요.",
    sentences: ["s1"],
    basis: [{ answer_id: "a1", quote: "민원을 접수한다.", start_ms: null, end_ms: null }],
    forwarded_question_id: null,
    ...overrides,
  } as HandoverAskResult;
}

function makeForwarded(): HandoverAskResult {
  return {
    status: "forwarded",
    answer: null,
    sentences: [],
    basis: [],
    forwarded_question_id: "fq1",
  };
}

function makeAsked(): HandoverAsked[] {
  return [
    { question_id: "q1", question: "현장조사 담당자는?", status: "pending", asked_at: "2026-11-28T00:00:00Z" },
    { question_id: "q2", question: "예산 처리 절차는?", status: "answered", asked_at: "2026-11-28T00:00:00Z" },
  ];
}

function fakeApi(overrides: Partial<ExplainApi> = {}) {
  return {
    getSuccessorSheet: vi.fn(async () => makeSheet()),
    askSuccessor: vi.fn(async () => makeAnswered()),
    getSuccessorAsked: vi.fn(async () => makeAsked()),
    handoverMediaUrl: vi.fn(() => "blob:test"),
    handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=suc-tok"),
    ...overrides,
  } as unknown as ExplainApi;
}

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as unknown as Services;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <SuccessorPage handoverId="h1" />
      </ServicesProvider>
    </QueryClientProvider>
  );
}

describe("SuccessorPage", () => {
  it("answered: 질문 말풍선에 후임자가 물은 질문이 표시된다", async () => {
    const api = fakeApi();
    renderPage(api);

    const input = screen.getByPlaceholderText("예) 현장조사는 누구랑 같이 나가요?");
    fireEvent.change(input, { target: { value: "민원 담당자는 누구예요?" } });
    fireEvent.click(screen.getByRole("button", { name: "→" }));

    expect(await screen.findByText("민원 담당자는 누구예요?")).toBeInTheDocument();
    expect(screen.getByText("민원 접수 담당자에게 연락하세요.")).toBeInTheDocument();
  });

  it("answered: 근거 문장 버튼이 렌더링된다", async () => {
    const api = fakeApi();
    renderPage(api);

    fireEvent.change(screen.getByPlaceholderText("예) 현장조사는 누구랑 같이 나가요?"), {
      target: { value: "질문" },
    });
    fireEvent.click(screen.getByRole("button", { name: "→" }));

    expect(await screen.findByRole("button", { name: "근거 문장 1" })).toBeInTheDocument();
  });

  it("answered: 근거 문장 버튼을 클릭하면 sheet 탭으로 전환된다", async () => {
    const api = fakeApi();
    renderPage(api);

    fireEvent.change(screen.getByPlaceholderText("예) 현장조사는 누구랑 같이 나가요?"), {
      target: { value: "질문" },
    });
    fireEvent.click(screen.getByRole("button", { name: "→" }));

    const basisBtn = await screen.findByRole("button", { name: "근거 문장 1" });
    fireEvent.click(basisBtn);

    await waitFor(() => {
      expect(screen.getByText("민원을 접수한다.")).toBeInTheDocument();
    });
  });

  it("forwarded: 전임자에게 넘겼다는 메시지를 표시한다", async () => {
    const api = fakeApi({ askSuccessor: vi.fn(async () => makeForwarded()) });
    renderPage(api);

    fireEvent.change(screen.getByPlaceholderText("예) 현장조사는 누구랑 같이 나가요?"), {
      target: { value: "모르는 질문" },
    });
    fireEvent.click(screen.getByRole("button", { name: "→" }));

    expect(await screen.findByText("인수인계서에 없어서 전임자에게 물어봤어요")).toBeInTheDocument();
  });

  it("forwarded: 질문 말풍선에 후임자가 물은 질문이 표시된다", async () => {
    const api = fakeApi({ askSuccessor: vi.fn(async () => makeForwarded()) });
    renderPage(api);

    fireEvent.change(screen.getByPlaceholderText("예) 현장조사는 누구랑 같이 나가요?"), {
      target: { value: "모르는 질문이에요" },
    });
    fireEvent.click(screen.getByRole("button", { name: "→" }));

    expect(await screen.findByText("모르는 질문이에요")).toBeInTheDocument();
  });

  it("AskedPanel: 넘긴 질문 목록과 상태를 표시한다", async () => {
    const api = fakeApi();
    renderPage(api);

    // 물어보기 탭에서 넘긴 질문 패널은 aside에 있음
    await waitFor(() => {
      expect(screen.getByText("현장조사 담당자는?")).toBeInTheDocument();
      expect(screen.getByText("기다리는 중")).toBeInTheDocument();
      expect(screen.getByText("✓ 답이 생겼어요")).toBeInTheDocument();
    });
  });

  it("승인 완료 후 HWPX 내려받기 버튼이 헤더에 표시된다", async () => {
    renderPage(fakeApi());
    const link = await screen.findByRole("link", { name: "한글로 내려받기" });
    expect(link).toHaveAttribute("href", "/api/handovers/h1/export.hwpx?token=suc-tok");
    expect(link).toHaveAttribute("download");
  });

  it("승인 전(NOT_APPROVED_YET)이면 HWPX 버튼이 없다", async () => {
    const api = fakeApi({
      getSuccessorSheet: vi.fn().mockRejectedValue(
        new ApiError(409, "NOT_APPROVED_YET", "전임자가 아직 승인하지 않았어요."),
      ),
    });
    renderPage(api);
    // 버튼이 없는지 — sheet 쿼리 오류가 settling될 때까지 기다린 뒤 확인
    await waitFor(() => expect(screen.queryByRole("link", { name: "한글로 내려받기" })).toBeNull());
  });
});
