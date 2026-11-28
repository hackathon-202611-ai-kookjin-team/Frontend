import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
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
    approved_at: "2026-11-28T09:00:00Z",
    tasks: [
      {
        task_id: "t1",
        name: "민원 처리",
        progress: 0,
        gaps: [],
        sections: {
          procedure: [
            { id: "s1", text: "민원을 접수한다.", edited: false, raw: false, changed_after_approval: false, masked: false, pii_check: false, added_on: "2026-11-28", is_new_today: false, basis: [] },
            { id: "s2", text: "도로 점용은 건설과로 넘긴다.", edited: true, raw: false, changed_after_approval: true, masked: false, pii_check: false, added_on: "2026-11-28", is_new_today: false,
              basis: [{ answer_id: "a7", question_id: "q1", turn_id: "tu1", quote: "도로를 점용한 경우는 건설과로 넘겨요", start_ms: 2100, end_ms: 5400 }] },
          ],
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
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <ServicesProvider services={services}>
          <SuccessorPage handoverId="h1" />
        </ServicesProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

const PLACEHOLDER = "예) 현장조사는 누구랑 같이 나가요?";

/** 승인 뒤 처음 들어오면 봉투가 먼저 나온다. 열고 나서 인수인계서·물어보기가 보인다. */
async function openEnvelope() {
  fireEvent.click(await screen.findByRole("button", { name: "열어 볼게요" }));
  return screen.findByPlaceholderText(PLACEHOLDER, {}, { timeout: 3000 });
}

async function askQuestion(text: string) {
  const input = await openEnvelope();
  fireEvent.change(input, { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "물어보기" }));
}

beforeEach(() => {
  sessionStorage.clear();
});

describe("SuccessorPage", () => {
  it("승인 뒤 처음 들어오면 봉투(전임자가 넘겨줬어요)를 보여 주고, 열면 인수인계서가 나온다", async () => {
    renderPage(fakeApi());
    expect(await screen.findByRole("heading", { name: "전임자가 인수인계서를 넘겨줬어요" })).toBeInTheDocument();
    expect(screen.getByText("11월 28일 (토)에 직접 확인하고 도장을 찍었어요")).toBeInTheDocument();
    expect(screen.queryByText("민원을 접수한다.")).toBeNull();

    await openEnvelope();
    expect(screen.getByText("민원을 접수한다.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "궁금한 건 물어보세요" })).toBeInTheDocument();
  });

  it("봉투는 한 번 열면 같은 탭에서 다시 들어와도 바로 인수인계서가 나온다", async () => {
    const first = renderPage(fakeApi());
    await openEnvelope();
    first.unmount();

    renderPage(fakeApi());
    expect(await screen.findByText("민원을 접수한다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "열어 볼게요" })).toBeNull();
  });

  it("읽기 전용: 문장을 누르면 원래 말씀과 녹음 듣기가 나오고, 고치기 버튼은 없다", async () => {
    const api = fakeApi();
    renderPage(api);
    await openEnvelope();

    const sentence = screen.getByRole("button", { name: /도로 점용은 건설과로 넘긴다\./ });
    expect(sentence).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(sentence);

    expect(sentence).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("도로를 점용한 경우는 건설과로 넘겨요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "녹음 듣기" })).toBeInTheDocument();
    expect(api.handoverMediaUrl).toHaveBeenCalledWith("h1", "/api/handovers/h1/answers/a7/audio", "successor");
    expect(screen.queryByRole("button", { name: /고칠게요|고치기|저장/ })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "문장 고치기" })).toBeNull();
  });

  it("승인 뒤 바뀐 문장에는 '넘긴 뒤 바뀜', 고친 문장에는 '직접 고치셨어요' 표시가 붙는다", async () => {
    renderPage(fakeApi());
    await openEnvelope();
    expect(screen.getByText("넘긴 뒤 바뀜")).toHaveClass("chip", "after");
    expect(screen.getByText("직접 고치셨어요")).toHaveClass("chip", "gray");
  });

  it("빈 칸은 숨기지 않고 '아직 채우지 않은 칸'으로 보여 준다", async () => {
    renderPage(fakeApi());
    await openEnvelope();
    expect(screen.getAllByText("전임자가 아직 채우지 않은 칸이에요. 궁금하면 물어보세요.")).toHaveLength(4);
  });

  it("answered: 질문 말풍선에 후임자가 물은 질문이 표시된다", async () => {
    renderPage(fakeApi());
    await askQuestion("민원 담당자는 누구예요?");

    expect(await screen.findByText("민원 담당자는 누구예요?")).toBeInTheDocument();
    expect(await screen.findByText("민원 접수 담당자에게 연락하세요.")).toBeInTheDocument();
  });

  it("answered: 근거 문장 버튼이 렌더링된다", async () => {
    renderPage(fakeApi());
    await askQuestion("질문");

    expect(await screen.findByRole("button", { name: "민원 처리 › 일의 순서에서 보기" })).toBeInTheDocument();
    // 근거 문장을 답 안에 그대로 인용한다
    expect(screen.getByText("민원을 접수한다.", { selector: "blockquote" })).toBeInTheDocument();
  });

  it("answered: 근거 문장 버튼을 누르면 인수인계서의 그 문장으로 옮겨 짚는다", async () => {
    const scroll = vi.fn();
    const orig = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scroll;
    try {
      renderPage(fakeApi());
      await askQuestion("질문");

      const basisBtn = await screen.findByRole("button", { name: "민원 처리 › 일의 순서에서 보기" });
      scroll.mockClear();
      fireEvent.click(basisBtn);

      await waitFor(() => {
        const wrap = screen.getByRole("button", { name: /^민원을 접수한다\./ }).closest("[data-sid='s1']");
        expect(wrap).toHaveClass("sent-wrap", "flash");
        expect(scroll.mock.contexts).toContain(wrap);
      });
    } finally {
      Element.prototype.scrollIntoView = orig;
    }
  });

  it("answered: 녹음 구간이 있는 근거는 전임자 목소리로 듣기를 보여 준다", async () => {
    const api = fakeApi({
      askSuccessor: vi.fn(async () =>
        makeAnswered({ basis: [{ answer_id: "a9", quote: "접수하고 바로 넘겨요", start_ms: 1000, end_ms: 4000 }] }),
      ),
    });
    renderPage(api);
    await askQuestion("질문");

    expect(await screen.findByText("전임자 목소리로 듣기 · 0:03")).toBeInTheDocument();
    expect(api.handoverMediaUrl).toHaveBeenCalledWith("h1", "/api/handovers/h1/answers/a9/audio", "successor");
  });

  it("forwarded: 전임자에게 넘겼다는 메시지를 표시한다", async () => {
    const api = fakeApi({ askSuccessor: vi.fn(async () => makeForwarded()) });
    renderPage(api);
    await askQuestion("모르는 질문");

    expect(await screen.findByText("인수인계서엔 아직 이 내용이 없어요")).toBeInTheDocument();
    expect(screen.getByText(/지어내지 않고, 전임자에게 대신 여쭤봤어요/)).toBeInTheDocument();
    // 넘긴 뒤 목록을 다시 불러온다
    await waitFor(() => expect(api.getSuccessorAsked).toHaveBeenCalledTimes(2));
  });

  it("forwarded: 질문 말풍선에 후임자가 물은 질문이 표시된다", async () => {
    const api = fakeApi({ askSuccessor: vi.fn(async () => makeForwarded()) });
    renderPage(api);
    await askQuestion("모르는 질문이에요");

    expect(await screen.findByText("모르는 질문이에요")).toBeInTheDocument();
  });

  it("넘긴 질문이 있으면 '내가 물어본 것' 화면으로 가는 링크를 보여 준다", async () => {
    renderPage(fakeApi());
    await openEnvelope();
    const link = await screen.findByRole("link", { name: "전임자에게 여쭤본 것 2개 보기 ›" });
    expect(link).toHaveAttribute("href", "/handover/h1/successor/asked");
  });

  it("넘긴 질문에 전임자가 답하면 대화에 '답해 주셨어요'와 다시 물어보기가 나온다", async () => {
    const api = fakeApi({
      askSuccessor: vi.fn(async () => makeForwarded()),
      getSuccessorAsked: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([{ question_id: "fq1", question: "모르는 질문", status: "answered", asked_at: "2026-11-28T00:00:00Z" }]),
    });
    renderPage(api);
    await askQuestion("모르는 질문");

    expect(await screen.findByText("전임자가 답해 주셨어요")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다시 물어보기" }));
    await waitFor(() => expect(api.askSuccessor).toHaveBeenLastCalledWith("h1", "모르는 질문"));
  });

  it("물어본 목록은 이 화면에 두지 않는다(내가 물어본 것 화면으로 옮김)", async () => {
    renderPage(fakeApi());
    await openEnvelope();
    await screen.findByRole("link", { name: /전임자에게 여쭤본 것/ });
    expect(screen.queryByText("현장조사 담당자는?")).toBeNull();
  });

  it("승인 완료 후 HWPX 내려받기 버튼이 헤더에 표시된다", async () => {
    renderPage(fakeApi());
    await openEnvelope();
    const link = await screen.findByRole("link", { name: "한글로 내려받기" });
    expect(link).toHaveAttribute("href", "/api/handovers/h1/export.hwpx?token=suc-tok");
    expect(link).toHaveAttribute("download");
  });

  it("승인 전(NOT_APPROVED_YET)이면 '아직 전임자가 정리하고 계세요'와 다시 보기 버튼만 있고 HWPX 버튼·물어보기는 없다", async () => {
    const getSuccessorSheet = vi.fn().mockRejectedValue(
      new ApiError(409, "NOT_APPROVED_YET", "전임자가 아직 승인하지 않았어요."),
    );
    renderPage(fakeApi({ getSuccessorSheet }));

    expect(await screen.findByRole("heading", { name: "아직 전임자가 정리하고 계세요" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "한글로 내려받기" })).toBeNull();
    expect(screen.queryByPlaceholderText(PLACEHOLDER)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "넘겨줬는지 다시 볼게요" }));
    await waitFor(() => expect(getSuccessorSheet).toHaveBeenCalledTimes(2));
  });
});
