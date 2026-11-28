import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import type { Handover } from "@/domain/types";
import { ApiError, type ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import { SetupPage as StartPage } from "./SetupPage";

function makeHandover(overrides: Partial<Handover> = {}): Handover {
  return {
    id: "h1",
    title: "복지 담당 주무관",
    owner_name: "김국진",
    departure_date: "2026-12-15",
    complete_by: "2026-12-12",
    today: "2026-11-28",
    day_index: 0,
    phase: "setup",
    demo: false,
    progress: 0,
    owner_token: null,
    successor_token: null,
    successor_url: null,
    created_at: "2026-11-28T10:00:00Z",
    tasks_status: "ready",
    documents: [{ id: "d1", name: "매뉴얼.pdf", kind: "manual", pages: 10, status: "ready" }],
    tasks: [
      { id: "t1", name: "민원 처리", order: 1, source: "document", progress: 0 },
      { id: "t2", name: "예산 관리", order: 2, source: "document", progress: 0 },
    ],
    plan: {
      questions_per_day: 4,
      suggested_per_day: 4,
      total_questions: 20,
      answered: 0,
      days: 5,
      finish_date: "2026-12-05",
    },
    ...overrides,
  };
}

function fakeApi(overrides: Partial<ExplainApi> = {}) {
  return {
    createHandover: vi.fn(async () => makeHandover()),
    updateHandoverPlan: vi.fn(async (_id: string, input: { questions_per_day: number }) =>
      makeHandover({ plan: { questions_per_day: input.questions_per_day, suggested_per_day: 4, total_questions: 20, answered: 0, days: Math.ceil(20 / input.questions_per_day), finish_date: "2026-12-10" } })
    ),
    startHandover: vi.fn(async () => makeHandover({ phase: "interview" })),
    ...overrides,
  };
}

function HandoverStub() {
  return <p>인터뷰 화면</p>;
}

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as Services;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={["/new"]}>
          <Routes>
            <Route path="/new" element={<StartPage />} />
            <Route path="/handover/:id" element={<HandoverStub />} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

// 화면(SetupPage)과 같은 한국 시간 기준 "오늘 + 4일". UTC(toISOString)로 구하면 00:00~09:00에 하루 어긋나 실패한다.
const minDate = () => {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4);
  return d.toISOString().slice(0, 10);
};

describe("시작 설정 화면", () => {
  it("제목·이름·발령일 없이 제출하면 오류를 보여 준다", async () => {
    renderPage(fakeApi());
    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));
    expect(await screen.findByText("자리 이름을 입력해 주세요.")).toBeInTheDocument();
    expect(screen.getByText("전임자 이름을 입력해 주세요.")).toBeInTheDocument();
    expect(screen.getByText("발령일을 골라 주세요.")).toBeInTheDocument();
  });

  it("유효한 입력으로 제출하면 결과 화면으로 넘어간다", async () => {
    const api = fakeApi();
    renderPage(api);

    await userEvent.type(screen.getByPlaceholderText("예: 복지 담당 주무관"), "복지 담당 주무관");
    await userEvent.type(screen.getByPlaceholderText("예: 김국진"), "김국진");
    fireEvent.change(screen.getByLabelText(/발령일/), { target: { value: minDate() } });

    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));

    expect(await screen.findByText("업무 목록 (2개)")).toBeInTheDocument();
    expect(screen.getByText("민원 처리")).toBeInTheDocument();
    expect(api.createHandover).toHaveBeenCalledOnce();
  });

  it("DEPARTURE_TOO_SOON 오류면 안내 문구를 보여 준다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () => {
        throw new ApiError(422, "DEPARTURE_TOO_SOON", "너무 이름");
      }),
    });
    renderPage(api);

    await userEvent.type(screen.getByPlaceholderText("예: 복지 담당 주무관"), "자리");
    await userEvent.type(screen.getByPlaceholderText("예: 김국진"), "이름");
    fireEvent.change(screen.getByLabelText(/발령일/), { target: { value: minDate() } });
    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));

    expect(
      await screen.findByText("발령일은 오늘부터 4일 뒤 이후로 골라 주세요.")
    ).toBeInTheDocument();
  });

  it("결과 화면에서 계획 적용 버튼을 누르면 updateHandoverPlan을 호출한다", async () => {
    const api = fakeApi();
    renderPage(api);

    await userEvent.type(screen.getByPlaceholderText("예: 복지 담당 주무관"), "자리");
    await userEvent.type(screen.getByPlaceholderText("예: 김국진"), "이름");
    fireEvent.change(screen.getByLabelText(/발령일/), { target: { value: minDate() } });
    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));

    await screen.findByText("업무 목록 (2개)");

    fireEvent.click(screen.getByLabelText("하루 질문 수 늘리기"));
    fireEvent.click(screen.getByRole("button", { name: "적용" }));

    await waitFor(() => expect(api.updateHandoverPlan).toHaveBeenCalledWith("h1", { questions_per_day: 5 }));
  });

  it("시작 버튼을 누르면 startHandover를 호출하고 인터뷰 화면으로 이동한다", async () => {
    const api = fakeApi();
    renderPage(api);

    await userEvent.type(screen.getByPlaceholderText("예: 복지 담당 주무관"), "자리");
    await userEvent.type(screen.getByPlaceholderText("예: 김국진"), "이름");
    fireEvent.change(screen.getByLabelText(/발령일/), { target: { value: minDate() } });
    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));

    await screen.findByText("업무 목록 (2개)");
    fireEvent.click(screen.getByRole("button", { name: "시작" }));

    expect(await screen.findByText("인터뷰 화면")).toBeInTheDocument();
    expect(api.startHandover).toHaveBeenCalledWith("h1");
  });

  it("tasks_status가 failed면 업무를 직접 추가하라는 안내와 입력 필드를 보여 준다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () => makeHandover({ tasks_status: "failed", tasks: [] })),
    });
    renderPage(api);

    await userEvent.type(screen.getByPlaceholderText("예: 복지 담당 주무관"), "자리");
    await userEvent.type(screen.getByPlaceholderText("예: 김국진"), "이름");
    fireEvent.change(screen.getByLabelText(/발령일/), { target: { value: minDate() } });
    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));

    expect(await screen.findByText("문서에서 업무를 찾지 못했어요. 직접 추가해 주세요.")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("업무 이름 (예: 민원 접수·처리)")).toBeInTheDocument();
  });

  it("failed 문서에 '읽지 못했어요'를 표시한다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () =>
        makeHandover({
          documents: [{ id: "d1", name: "불량.pdf", kind: "manual", pages: 0, status: "failed" }],
        })
      ),
    });
    renderPage(api);

    await userEvent.type(screen.getByPlaceholderText("예: 복지 담당 주무관"), "자리");
    await userEvent.type(screen.getByPlaceholderText("예: 김국진"), "이름");
    fireEvent.change(screen.getByLabelText(/발령일/), { target: { value: minDate() } });
    fireEvent.click(screen.getByRole("button", { name: "문서 분석 시작" }));

    expect(await screen.findByText("읽지 못했어요")).toBeInTheDocument();
  });
});
