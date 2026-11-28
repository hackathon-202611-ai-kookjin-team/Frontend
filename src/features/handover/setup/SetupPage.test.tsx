import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import type { Handover, UpdateHandoverTasksInput } from "@/domain/types";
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
      finish_date: "2026-12-02",
    },
    ...overrides,
  };
}

function fakeApi(overrides: Partial<ExplainApi> = {}) {
  return {
    createHandover: vi.fn(async () => makeHandover()),
    updateHandoverPlan: vi.fn(async (_id: string, input: { questions_per_day: number }) =>
      makeHandover({
        plan: {
          questions_per_day: input.questions_per_day,
          suggested_per_day: 4,
          total_questions: 20,
          answered: 0,
          days: Math.ceil(20 / input.questions_per_day),
          finish_date: "2026-12-10",
        },
      }),
    ),
    updateHandoverTasks: vi.fn(async (_id: string, input: UpdateHandoverTasksInput) =>
      makeHandover({
        tasks: input.tasks.map((t, i) => ({ id: t.id ?? `n${i}`, name: t.name, order: i + 1, source: t.id ? "document" : "manual", progress: 0 })),
      }),
    ),
    startHandover: vi.fn(async () => makeHandover({ phase: "interview" })),
    ...overrides,
  };
}

function HandoverStub() {
  return <p>홈 화면</p>;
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

// 화면(SetupPage)과 같은 한국 시간 기준 "오늘 + n일". UTC(toISOString)로 구하면 00:00~09:00에 하루 어긋나 실패한다.
const kstPlus = (n: number) => {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const minDate = () => kstPlus(4);

const nextBtn = () => screen.getByRole("button", { name: "다음" });

/** 1단계를 채우고 2단계로 */
async function fillStep1AndNext() {
  await userEvent.type(screen.getByLabelText("자리 이름"), "복지 담당 주무관");
  await userEvent.type(screen.getByLabelText("전임자 이름"), "김국진");
  fireEvent.change(screen.getByLabelText("발령일"), { target: { value: minDate() } });
  fireEvent.click(nextBtn());
  await screen.findByText("보고 계신 업무 문서를 주세요");
}

/** 2단계에서 문서를 하나 넣고 "업무 찾아 주세요" → 3단계 목록까지 기다린다 */
async function uploadAndWaitTasks() {
  const file = new File(["%PDF"], "매뉴얼.pdf", { type: "application/pdf" });
  await userEvent.upload(screen.getByLabelText("업무 문서 고르기"), file);
  fireEvent.click(screen.getByRole("button", { name: "업무 찾아 주세요" }));
  await screen.findByText("이런 업무를 맡고 계시네요");
  await screen.findByDisplayValue("민원 처리");
}

describe("시작 설정 화면", () => {
  it("시안의 머리말·4단계 표시를 그린다", () => {
    renderPage(fakeApi());
    expect(screen.getByRole("heading", { level: 1, name: "시작하기 전에 몇 가지만 알려 주세요" })).toBeInTheDocument();
    const steps = screen.getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual(["1단계떠나는 날", "2단계업무 문서", "3단계맡은 업무", "4단계여쭤볼 계획"]);
    expect(steps[0]).toHaveAttribute("aria-current", "step");
    expect(steps[1]).toBeDisabled();
    expect(screen.getByText("언제 떠나세요?")).toBeInTheDocument();
  });

  it("발령일이 없거나 너무 가까우면 다음으로 못 가고, 이름·자리가 비면 오류를 보여 준다", async () => {
    renderPage(fakeApi());
    expect(nextBtn()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("발령일"), { target: { value: kstPlus(3) } });
    expect(screen.getByText(/너무 가까워요\. 이야기 나눌 날이 없어요\./)).toBeInTheDocument();
    expect(nextBtn()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("발령일"), { target: { value: minDate() } });
    expect(nextBtn()).toBeEnabled();
    expect(screen.getByText("인수인계서 완성 목표")).toBeInTheDocument();
    expect(screen.getByText("3일")).toBeInTheDocument();
    fireEvent.click(nextBtn());
    expect(await screen.findByText("자리 이름을 입력해 주세요.")).toBeInTheDocument();
    expect(screen.getByText("전임자 이름을 입력해 주세요.")).toBeInTheDocument();
    expect(screen.queryByText("보고 계신 업무 문서를 주세요")).not.toBeInTheDocument();
  });

  it("문서를 올리면 createHandover로 업무를 찾고 3단계에 목록을 보여 준다", async () => {
    const api = fakeApi();
    renderPage(api);

    await fillStep1AndNext();
    expect(screen.getByRole("button", { name: "업무 찾아 주세요" })).toBeDisabled();
    await uploadAndWaitTasks();

    expect(screen.getByDisplayValue("예산 관리")).toBeInTheDocument();
    expect(api.createHandover).toHaveBeenCalledOnce();
    expect(api.createHandover).toHaveBeenCalledWith(
      expect.objectContaining({ title: "복지 담당 주무관", owner_name: "김국진", departure_date: minDate(), kinds: ["manual"] }),
    );
    // 만든 뒤에는 1·2단계로 돌아가 다시 올릴 수 없다
    const steps = screen.getAllByRole("listitem");
    expect(steps[0]).toBeDisabled();
    expect(steps[1]).toBeDisabled();
  });

  it("문서를 읽는 동안 뼈대와 기다림 문구를 보여 준다", async () => {
    let resolve!: (h: Handover) => void;
    const api = fakeApi({ createHandover: vi.fn(() => new Promise<Handover>((r) => (resolve = r))) });
    renderPage(api);

    await fillStep1AndNext();
    await userEvent.upload(screen.getByLabelText("업무 문서 고르기"), new File(["x"], "업무분장표.hwpx"));
    fireEvent.click(screen.getByRole("button", { name: "업무 찾아 주세요" }));

    expect(await screen.findByText(/문서를 읽고 맡은 업무를 찾고 있어요/)).toBeInTheDocument();
    expect(nextBtn()).toBeDisabled();
    resolve(makeHandover());
    expect(await screen.findByDisplayValue("민원 처리")).toBeInTheDocument();
  });

  it("DEPARTURE_TOO_SOON 오류면 1단계로 돌아가 안내 문구를 보여 준다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () => {
        throw new ApiError(422, "DEPARTURE_TOO_SOON", "너무 이름");
      }),
    });
    renderPage(api);

    await fillStep1AndNext();
    await userEvent.upload(screen.getByLabelText("업무 문서 고르기"), new File(["x"], "a.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "업무 찾아 주세요" }));

    expect(await screen.findByText("발령일은 오늘부터 4일 뒤 이후로 골라 주세요.")).toBeInTheDocument();
    expect(screen.getByText("언제 떠나세요?")).toBeInTheDocument();
  });

  it("문서 없이 하면 업무 이름을 모아 task_names로 만들고 4단계로 간다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () =>
        makeHandover({ documents: [], tasks: [{ id: "t9", name: "건축 허가 사전 상담", order: 1, source: "manual", progress: 0 }] }),
      ),
    });
    renderPage(api);

    await fillStep1AndNext();
    fireEvent.click(screen.getByRole("button", { name: "문서 없이 할게요" }));
    expect(await screen.findByText("맡고 계신 업무 이름을 알려 주세요")).toBeInTheDocument();
    expect(screen.getByText("업무가 하나는 있어야 여쭤볼 수 있어요.")).toBeInTheDocument();
    expect(nextBtn()).toBeDisabled();

    await userEvent.type(screen.getByLabelText("새 업무 이름"), "건축 허가 사전 상담");
    fireEvent.click(screen.getByRole("button", { name: "넣기" }));
    expect(screen.getByDisplayValue("건축 허가 사전 상담")).toBeInTheDocument();
    expect(api.createHandover).not.toHaveBeenCalled();

    fireEvent.click(nextBtn());
    expect(await screen.findByText("하루에 4가지씩 여쭤볼게요")).toBeInTheDocument();
    expect(api.createHandover).toHaveBeenCalledWith(
      expect.objectContaining({ files: [], kinds: [], task_names: ["건축 허가 사전 상담"] }),
    );
  });

  it("업무 순서를 바꾸고 지우고 넣고 이름을 고치면 updateHandoverTasks를 부른다", async () => {
    const api = fakeApi();
    renderPage(api);
    await fillStep1AndNext();
    await uploadAndWaitTasks();

    fireEvent.click(screen.getByRole("button", { name: "예산 관리 위로" }));
    await waitFor(() =>
      expect(api.updateHandoverTasks).toHaveBeenLastCalledWith("h1", {
        tasks: [
          { id: "t2", name: "예산 관리" },
          { id: "t1", name: "민원 처리" },
        ],
      }),
    );

    await screen.findByRole("button", { name: "민원 처리 지우기" });
    await waitFor(() => expect(screen.getByRole("button", { name: "민원 처리 지우기" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "민원 처리 지우기" }));
    await waitFor(() => expect(api.updateHandoverTasks).toHaveBeenLastCalledWith("h1", { tasks: [{ id: "t2", name: "예산 관리" }] }));

    await waitFor(() => expect(screen.getByLabelText("새 업무 이름")).toBeEnabled());
    await userEvent.type(screen.getByLabelText("새 업무 이름"), "현장 조사");
    fireEvent.click(screen.getByRole("button", { name: "넣기" }));
    await waitFor(() =>
      expect(api.updateHandoverTasks).toHaveBeenLastCalledWith("h1", {
        tasks: [
          { id: "t2", name: "예산 관리" },
          { id: null, name: "현장 조사" },
        ],
      }),
    );

    await waitFor(() => expect(screen.getByLabelText("업무 1 이름")).toBeEnabled());
    const first = screen.getByLabelText("업무 1 이름");
    await userEvent.clear(first);
    await userEvent.type(first, "예산 편성");
    fireEvent.blur(first);
    await waitFor(() =>
      expect(api.updateHandoverTasks).toHaveBeenLastCalledWith("h1", {
        tasks: [
          { id: "t2", name: "예산 편성" },
          { id: "n1", name: "현장 조사" },
        ],
      }),
    );
  });

  it("4단계에서 하루 개수를 바꾸면 바로 updateHandoverPlan을 부르고 날짜별 막대를 그린다", async () => {
    const api = fakeApi();
    renderPage(api);
    await fillStep1AndNext();
    await uploadAndWaitTasks();
    fireEvent.click(nextBtn());

    expect(await screen.findByText("하루에 4가지씩 여쭤볼게요")).toBeInTheDocument();
    expect(screen.getByText(/업무 2개에 20가지를 중요한 업무부터 나눠 뒀어요/)).toBeInTheDocument();
    const days = screen.getByLabelText("날짜별로 여쭤볼 개수");
    expect(within(days).getByText("11.28")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("하루 개수 늘리기"));
    await waitFor(() => expect(api.updateHandoverPlan).toHaveBeenCalledWith("h1", { questions_per_day: 5 }));
    expect(await screen.findByText("하루에 5가지씩 여쭤볼게요")).toBeInTheDocument();
  });

  it("완성 목표보다 늦어지면 경고를 보여 준다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () =>
        makeHandover({ plan: { questions_per_day: 1, suggested_per_day: 4, total_questions: 40, answered: 0, days: 40, finish_date: "2027-01-06" } }),
      ),
    });
    renderPage(api);
    await fillStep1AndNext();
    await uploadAndWaitTasks();
    fireEvent.click(nextBtn());

    expect(await screen.findByText(/이대로면 완성 목표\(12월 12일 \(토\)\)보다 \d+일 늦어요/)).toBeInTheDocument();
  });

  it("'이렇게 시작할게요'를 누르면 startHandover를 부르고 홈으로 간다", async () => {
    const api = fakeApi();
    renderPage(api);
    await fillStep1AndNext();
    await uploadAndWaitTasks();
    fireEvent.click(nextBtn());

    fireEvent.click(await screen.findByRole("button", { name: "이렇게 시작할게요" }));
    expect(await screen.findByText("홈 화면")).toBeInTheDocument();
    expect(api.startHandover).toHaveBeenCalledWith("h1");
  });

  it("시작이 ALREADY_STARTED면 홈으로, NO_TASKS면 안내를 보여 준다", async () => {
    const noTasks = fakeApi({
      startHandover: vi.fn(async () => {
        throw new ApiError(422, "NO_TASKS", "x");
      }),
    });
    const { unmount } = renderPage(noTasks);
    await fillStep1AndNext();
    await uploadAndWaitTasks();
    fireEvent.click(nextBtn());
    fireEvent.click(await screen.findByRole("button", { name: "이렇게 시작할게요" }));
    expect(await screen.findByText("업무가 하나 이상 있어야 시작할 수 있어요.")).toBeInTheDocument();
    unmount();

    const started = fakeApi({
      startHandover: vi.fn(async () => {
        throw new ApiError(409, "ALREADY_STARTED", "x");
      }),
    });
    renderPage(started);
    await fillStep1AndNext();
    await uploadAndWaitTasks();
    fireEvent.click(nextBtn());
    fireEvent.click(await screen.findByRole("button", { name: "이렇게 시작할게요" }));
    expect(await screen.findByText("홈 화면")).toBeInTheDocument();
  });

  it("tasks_status가 failed면 업무를 직접 추가하라는 안내와 입력 필드를 보여 준다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () => makeHandover({ tasks_status: "failed", tasks: [] })),
    });
    renderPage(api);
    await fillStep1AndNext();
    await userEvent.upload(screen.getByLabelText("업무 문서 고르기"), new File(["x"], "a.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "업무 찾아 주세요" }));

    expect(await screen.findByText("문서에서 업무를 찾지 못했어요. 직접 추가해 주세요.")).toBeInTheDocument();
    expect(screen.getByLabelText("새 업무 이름")).toBeInTheDocument();
  });

  it("failed 문서에 '읽지 못했어요'를 표시한다", async () => {
    const api = fakeApi({
      createHandover: vi.fn(async () =>
        makeHandover({ documents: [{ id: "d1", name: "불량.pdf", kind: "manual", pages: 0, status: "failed" }] }),
      ),
    });
    renderPage(api);
    await fillStep1AndNext();
    await userEvent.upload(screen.getByLabelText("업무 문서 고르기"), new File(["x"], "불량.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "업무 찾아 주세요" }));

    expect(await screen.findByText("읽지 못했어요")).toBeInTheDocument();
  });
});
