import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { ApiError } from "@/services/api/ExplainApi";

vi.mock("@/services/media/browserMedia", () => ({
  openMicrophone: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }),
  MediaRecorderAudioRecorder: vi.fn().mockImplementation(function () {
    return {
      start: vi.fn(),
      stop: vi.fn().mockResolvedValue({ blob: new Blob(["audio"]), durationSec: 2 }),
    };
  }),
}));
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import type { ExplainApi } from "@/services/api/ExplainApi";
import type { HandoverToday, HandoverQuestion, HandoverAnswerResult, Handover } from "@/domain/types";
import { TodayPage } from "./TodayPage";

function makeQuestion(over: Partial<HandoverQuestion> = {}): HandoverQuestion {
  return {
    id: "q1",
    task_id: "t1",
    task_name: "민원 처리",
    kind: "exception",
    status: "pending",
    scheduled_date: "2026-11-28",
    anchor: { kind: "region", document_id: "d1", page: 1, block: 1, region_kind: null, box: null, label: "3조", excerpt: "보통은 건축과로 보내요." },
    turns: [
      { id: "turn1", kind: "main", prompt: "예외가 있나요?", quote: null, status: "pending", transcript: null, speech_url: "/api/speech/1" },
    ],
    ...over,
  };
}

function makeToday(over: Partial<HandoverToday> = {}): HandoverToday {
  return {
    today: "2026-11-28",
    day_index: 1,
    estimated_minutes: 8,
    done: 0,
    total: 1,
    questions: [makeQuestion()],
    ...over,
  };
}

function makeHandover(): Handover {
  return {
    id: "h1",
    title: "건축과",
    owner_name: "김지원",
    departure_date: "2026-12-15",
    complete_by: "2026-12-12",
    today: "2026-11-28",
    day_index: 1,
    phase: "interview",
    demo: false,
    progress: 30,
    owner_token: null,
    successor_token: null,
    successor_url: null,
    created_at: "2026-11-28T00:00:00Z",
    tasks_status: "ready",
    documents: [],
    tasks: [{ id: "t1", name: "민원 처리", order: 1, source: "document", progress: 30 }],
    plan: { questions_per_day: 4, suggested_per_day: 4, total_questions: 10, answered: 2, days: 3, finish_date: "2026-12-01" },
  };
}

function makeAnswerResult(over: Partial<HandoverAnswerResult> = {}): HandoverAnswerResult {
  return {
    question_id: "q1",
    turn_id: "turn1",
    answer_id: "a1",
    transcript: "보통은 건축과로 보내요.",
    masked: false,
    pii_check: false,
    next_turn: null,
    question_done: true,
    document_changes: { task_id: "t1", added: ["예외: 건축과로 보냄"], updated: [], dropped: 0, raw: 0 },
    progress: 50,
    ...over,
  };
}

function makeApi(overrides: Partial<ExplainApi> = {}): ExplainApi {
  return {
    getHandover: vi.fn().mockResolvedValue(makeHandover()),
    getHandoverToday: vi.fn().mockResolvedValue(makeToday()),
    answerHandoverTurn: vi.fn().mockResolvedValue(makeAnswerResult()),
    handoverMediaUrl: vi.fn().mockReturnValue("http://localhost/speech"),
    handoverPageImageUrl: vi.fn().mockReturnValue("/api/handovers/h1/documents/d1/pages/1.png?w=1200&token=tok"),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...overrides,
  } as unknown as ExplainApi;
}

function renderPage(api: ExplainApi) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const transcriber = { supported: false, start: vi.fn(), stop: vi.fn() };
  const services = {
    api,
    createTranscriber: () => transcriber,
    questionSpeaker: undefined,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={["/handover/h1"]}>
          <Routes>
            <Route path="/handover/:handoverId" element={<TodayPage handoverId="h1" />} />
            <Route path="/handover/h1/document" element={<div>인수인계서</div>} />
          </Routes>
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("오늘의 질문 화면", () => {
  it("오늘 목록을 업무별로 묶어서 보여 준다", async () => {
    const api = makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(
        makeToday({
          questions: [
            makeQuestion({ id: "q1", task_id: "t1", task_name: "민원 처리" }),
            makeQuestion({ id: "q2", task_id: "t2", task_name: "문서 관리", turns: [
              { id: "turn2", kind: "main", prompt: "서류 순서는?", quote: null, status: "pending", transcript: null, speech_url: "" },
            ]}),
          ],
          total: 2,
        }),
      ),
    });
    renderPage(api);
    expect(await screen.findByText("민원 처리")).toBeInTheDocument();
    expect(await screen.findByText("문서 관리")).toBeInTheDocument();
  });

  it("인수인계서 진행률은 서버 값(0~100)을 그대로 보여 준다", async () => {
    renderPage(makeApi());
    // 서버 progress 30 → "30%" (예전에는 100을 또 곱해 "3000%"로 나왔다)
    expect(await screen.findByText("인수인계서 30% 찼어요")).toBeInTheDocument();
  });

  it("질문과 anchor excerpt를 보여 준다", async () => {
    renderPage(makeApi());
    expect(await screen.findByText("예외가 있나요?")).toBeInTheDocument();
    expect(await screen.findByText("보통은 건축과로 보내요.")).toBeInTheDocument();
  });

  it("답하고 나면 transcript와 인수인계서 알림이 뜬다", async () => {
    const user = userEvent.setup();
    const api = makeApi();
    renderPage(api);
    await screen.findByText("말로 답하기");
    await user.click(screen.getByText("말로 답하기"));
    await user.click(await screen.findByText("다 말했어요"));
    expect(await screen.findAllByText("보통은 건축과로 보내요.")).toHaveLength(2); // anchor + transcript
    expect(await screen.findByText("인수인계서에 문장이 늘었어요")).toBeInTheDocument();
  });

  it("503 TRANSCRIPTION_FAILED면 에러 메시지가 뜬다", async () => {
    const api = makeApi({
      answerHandoverTurn: vi.fn().mockRejectedValue(
        new ApiError(503, "TRANSCRIPTION_FAILED", "받아쓰지 못했어요. 같은 녹음을 다시 보내 주세요."),
      ),
    });
    renderPage(api);
    await screen.findByText("타자로 답하기");
    await userEvent.click(screen.getByText("타자로 답하기"));
    await userEvent.type(await screen.findByPlaceholderText("답을 입력해 주세요"), "테스트 답");
    await userEvent.click(screen.getByText("보내기"));
    await waitFor(() => expect(screen.getByText(/받아쓰지 못했어요/)).toBeInTheDocument());
  });

  it("done === total이면 오늘 끝 화면을 보여 준다", async () => {
    const api = makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(makeToday({ done: 1, total: 1 })),
    });
    renderPage(api);
    expect(await screen.findByText("오늘은 끝났어요")).toBeInTheDocument();
    expect(screen.getByText("인수인계서 보기")).toBeInTheDocument();
  });

  it("녹음 멈출 때 recorder.stop()이 트랙 정지보다 먼저 불린다", async () => {
    const user = userEvent.setup();
    const callOrder: string[] = [];
    const trackStop = vi.fn(() => { callOrder.push("track.stop"); });
    const recorderStop = vi.fn().mockImplementation(async () => {
      callOrder.push("recorder.stop");
      return { blob: new Blob(["audio"]), durationSec: 2 };
    });

    // 모듈 최상단 mock을 이 테스트에서만 덮어 쓴다
    const { openMicrophone, MediaRecorderAudioRecorder } = await import("@/services/media/browserMedia");
    vi.mocked(openMicrophone).mockResolvedValueOnce(
      { getTracks: () => [{ stop: trackStop }] } as unknown as MediaStream,
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(MediaRecorderAudioRecorder).mockImplementationOnce(function (this: any) {
      this.start = vi.fn();
      this.stop = recorderStop;
    } as unknown as typeof MediaRecorderAudioRecorder);

    renderPage(makeApi());
    await screen.findByText("말로 답하기");
    await user.click(screen.getByText("말로 답하기"));
    await user.click(await screen.findByText("다 말했어요"));

    await waitFor(() => expect(recorderStop).toHaveBeenCalled());
    expect(callOrder).toEqual(["recorder.stop", "track.stop"]);
  });

  it("anchor가 있으면 쪽 그림(AnchorHighlight)이 그려진다", async () => {
    const api = makeApi({
      handoverPageImageUrl: vi.fn().mockReturnValue("/api/handovers/h1/documents/d1/pages/1.png?w=1200&token=tok"),
    });
    renderPage(api);
    await screen.findByText("예외가 있나요?");
    const img = screen.getByRole("img", { name: /3조/ });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", expect.stringContaining("/pages/1.png"));
  });
});
