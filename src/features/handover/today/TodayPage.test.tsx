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
    document_changes: { task_id: "t1", added: ["s1"], updated: [], dropped: 0, raw: 0 },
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
    getHandoverSheet: vi.fn().mockResolvedValue({
      handover_id: "h1",
      today: "2026-11-28",
      progress: 50,
      approved_at: null,
      approval_notes: {},
      tasks: [{ task_id: "t1", name: "민원 처리", progress: 50, gaps: [], sections: {
        exception: [{ id: "s1", text: "예외: 건축과로 보냄", basis: [], edited: false, original_text: null, raw: false, masked: false, pii_check: false }],
      } }],
    }),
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

/** 시안처럼 처음엔 모두 접혀 있다. "첫 질문 볼게요"로 첫 남은 질문을 펼친다. */
async function renderOpen(api: ExplainApi) {
  const view = renderPage(api);
  await userEvent.click(await screen.findByRole("button", { name: "첫 질문 볼게요" }));
  return view;
}

describe("오늘의 질문 화면", () => {
  it("질문마다 업무와 문서 자리를 적는다(시안 ctx)", async () => {
    const api = makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(
        makeToday({
          questions: [
            makeQuestion({ id: "q1", task_id: "t1", task_name: "민원 처리" }),
            makeQuestion({ id: "q2", task_id: "t2", task_name: "문서 관리", kind: "people", turns: [
              { id: "turn2", kind: "main", prompt: "서류 순서는?", quote: null, status: "pending", transcript: null, speech_url: "" },
            ]}),
          ],
          total: 2,
        }),
      ),
    });
    renderPage(api);
    expect(await screen.findByText("민원 처리 › 애매할 때 판단 기준")).toBeInTheDocument();
    expect(await screen.findByText("문서 관리 › 같이 일하는 사람")).toBeInTheDocument();
  });

  it("머리에 날짜·개수·걸리는 시간을, 막대 옆에 답한 수를 보여 준다", async () => {
    renderPage(makeApi());
    expect(await screen.findByText("1일째 · 11월 28일 (토) · 1가지 · 약 8분이면 돼요")).toBeInTheDocument();
    expect(screen.getByLabelText("1개 중 0개 답함")).toHaveTextContent("0 / 1");
    expect(screen.getByRole("button", { name: "첫 질문 볼게요" })).toBeInTheDocument();
  });

  it("질문과 anchor excerpt를 보여 준다", async () => {
    await renderOpen(makeApi());
    expect(await screen.findByText("예외가 있나요?")).toBeInTheDocument();
    expect(await screen.findByText("보통은 건축과로 보내요.")).toBeInTheDocument();
  });

  it("답하고 나면 transcript와 인수인계서 알림이 뜬다", async () => {
    const user = userEvent.setup();
    const api = makeApi();
    await renderOpen(api);
    await user.click(await screen.findByRole("button", { name: "말로 답하기" }));
    await user.click(await screen.findByRole("button", { name: "다 말했어요" }));
    expect(await screen.findAllByText("보통은 건축과로 보내요.")).toHaveLength(2); // anchor + transcript
    // 시안: "인수인계서에 N문장 늘었어요" + 늘어난 문장 그대로
    expect(await screen.findByText("인수인계서에 1문장 늘었어요")).toBeInTheDocument();
    // added는 문장 id라서, 글은 인수인계서에서 찾아 보여 준다(id를 그대로 내보이지 않는다)
    expect(await screen.findByText("예외: 건축과로 보냄")).toBeInTheDocument();
    expect(screen.queryByText("s1")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "인수인계서에서 보기" })).toHaveAttribute("href", "/handover/h1/document");
  });

  it("503 TRANSCRIPTION_FAILED면 에러 메시지가 뜬다", async () => {
    const api = makeApi({
      answerHandoverTurn: vi.fn().mockRejectedValue(
        new ApiError(503, "TRANSCRIPTION_FAILED", "받아쓰지 못했어요. 같은 녹음을 다시 보내 주세요."),
      ),
    });
    await renderOpen(api);
    await screen.findByText("글로 쓸게요");
    await userEvent.click(screen.getByText("글로 쓸게요"));
    await userEvent.type(await screen.findByLabelText("글로 답하기"), "테스트 답");
    await userEvent.click(screen.getByText("이렇게 답할게요"));
    await waitFor(() => expect(screen.getByText(/받아쓰지 못했어요/)).toBeInTheDocument());
  });

  it("남은 질문이 없으면 오늘 끝 안내와 인수인계서 보기를 보여 준다", async () => {
    const api = makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(makeToday({ done: 1, total: 1, questions: [makeQuestion({ status: "answered" })] })),
    });
    renderPage(api);
    expect(await screen.findByText("오늘은 여기까지예요. 고마워요!")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "인수인계서 보기" })).toHaveAttribute("href", "/handover/h1/document");
    expect(screen.getByText("1일째 · 11월 28일 (토) · 1가지 · 오늘 몫은 다 답해 주셨어요")).toBeInTheDocument();
    // 다 답한 질문은 접힌 줄(qrow)로 남는다
    expect(screen.getByText("민원 처리 › 애매할 때 판단 기준 · 답해 주셨어요")).toBeInTheDocument();
  });

  it("글로 쓴 답은 transcript로 보내고, 꼬리질문이 오면 대화에 이어 붙인다", async () => {
    const user = userEvent.setup();
    const answer = vi.fn().mockResolvedValue(
      makeAnswerResult({
        transcript: "보통은 건축과로 보내요.",
        question_done: false,
        document_changes: null,
        next_turn: { id: "turn2", kind: "follow_up", prompt: "'보통은'이라고 하셨는데, 아닌 때는요?", quote: "보통은", status: "pending", transcript: null, speech_url: "" },
      }),
    );
    await renderOpen(makeApi({ answerHandoverTurn: answer }));
    await user.click(await screen.findByText("글로 쓸게요"));
    await user.type(screen.getByLabelText("글로 답하기"), "보통은 건축과로 보내요.");
    await user.click(screen.getByText("이렇게 답할게요"));
    await waitFor(() =>
      expect(answer).toHaveBeenCalledWith("h1", "q1", "turn1", expect.objectContaining({ transcript: "보통은 건축과로 보내요." })),
    );
    expect(await screen.findByText("조금만 더 여쭤볼게요")).toBeInTheDocument();
    // 꼬리질문이 인용한 말은 형광펜으로 칠한다(질문과 내 답 두 곳)
    expect(screen.getAllByText("보통은", { selector: "mark" })).toHaveLength(2);
    // 다음 답은 꼬리질문 턴으로 간다
    expect(screen.getByText("이어서 말씀해 주세요")).toBeInTheDocument();
    await user.click(screen.getByText("글로 쓸게요"));
    await user.type(screen.getByLabelText("글로 답하기"), "민원인이 법인이면 달라요.");
    await user.click(screen.getByText("이렇게 답할게요"));
    await waitFor(() => expect(answer).toHaveBeenLastCalledWith("h1", "q1", "turn2", expect.anything()));
  });

  it("읽어 주기 버튼은 그 턴의 소리 주소를 쓴다", async () => {
    const api = makeApi();
    await renderOpen(api);
    expect(await screen.findByRole("button", { name: /읽어 주기/ })).toBeInTheDocument();
    expect(api.handoverMediaUrl).toHaveBeenCalledWith("h1", "/api/speech/1");
    expect(screen.getByTestId("question-audio")).toHaveAttribute("src", "http://localhost/speech");
  });

  it("처음엔 모두 접어 두고, 첫 질문 볼게요는 첫 질문만, 답하기는 그 질문만 펼친다", async () => {
    const user = userEvent.setup();
    const api = makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(
        makeToday({
          questions: [
            makeQuestion({ id: "q1" }),
            makeQuestion({ id: "q2", anchor: null, turns: [
              { id: "turn2", kind: "main", prompt: "서류 순서는?", quote: null, status: "pending", transcript: null, speech_url: "" },
            ]}),
          ],
          total: 2,
        }),
      ),
    });
    renderPage(api);
    // 처음엔 모두 접혀 있다
    expect(await screen.findAllByRole("button", { name: "답하기" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "말로 답하기" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "첫 질문 볼게요" }));
    expect(await screen.findByRole("button", { name: "말로 답하기" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "말로 답하기" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "답하기" }));
    expect(await screen.findByText("올려 주신 문서가 없는 업무라 기본 질문으로 여쭤봐요")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "말로 답하기" })).toHaveLength(1);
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

    await renderOpen(makeApi());
    await user.click(await screen.findByRole("button", { name: "말로 답하기" }));
    await user.click(await screen.findByRole("button", { name: "다 말했어요" }));

    await waitFor(() => expect(recorderStop).toHaveBeenCalled());
    expect(callOrder).toEqual(["recorder.stop", "track.stop"]);
  });

  it("anchor가 있으면 쪽 그림(AnchorHighlight)이 그려진다", async () => {
    const api = makeApi({
      handoverPageImageUrl: vi.fn().mockReturnValue("/api/handovers/h1/documents/d1/pages/1.png?w=1200&token=tok"),
    });
    await renderOpen(api);
    await screen.findByText("예외가 있나요?");
    const img = screen.getByRole("img", { name: /3조/ });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", expect.stringContaining("/pages/1.png"));
  });

  it("내일 여쭤봐 주세요는 later로 미루고 목록을 다시 불러온다", async () => {
    const user = userEvent.setup();
    const getToday = vi
      .fn()
      .mockResolvedValueOnce(makeToday())
      .mockResolvedValue(makeToday({ done: 0, questions: [makeQuestion({ status: "skipped" })] }));
    const skip = vi.fn().mockResolvedValue(makeQuestion({ status: "skipped" }));
    await renderOpen(makeApi({ getHandoverToday: getToday, skipHandoverQuestion: skip }));
    await user.click(await screen.findByRole("button", { name: "내일 여쭤봐 주세요" }));
    expect(skip).toHaveBeenCalledWith("h1", "q1", "later");
    expect(await screen.findByText("민원 처리 › 애매할 때 판단 기준 · 내일 다시 여쭤볼게요")).toBeInTheDocument();
    expect(getToday).toHaveBeenCalledTimes(2);
  });

  it("이 업무엔 없어요는 not_applicable로 적고 카드에 알려 준다", async () => {
    const user = userEvent.setup();
    const skip = vi.fn().mockResolvedValue(makeQuestion({ status: "not_applicable" }));
    await renderOpen(makeApi({ skipHandoverQuestion: skip }));
    await user.click(await screen.findByRole("button", { name: "이 업무엔 없어요" }));
    expect(skip).toHaveBeenCalledWith("h1", "q1", "not_applicable");
    expect(await screen.findByText("이 업무엔 해당하지 않는다고 적어 뒀어요.")).toBeInTheDocument();
  });

  it("미루기가 실패하면 오류 문구를 보여 준다", async () => {
    const user = userEvent.setup();
    const skip = vi.fn().mockRejectedValue(new ApiError(409, "QUESTION_NOT_PENDING", "이미 답한 질문이에요."));
    await renderOpen(makeApi({ skipHandoverQuestion: skip }));
    await user.click(await screen.findByRole("button", { name: "내일 여쭤봐 주세요" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "말로 답하기" })).toBeInTheDocument();
  });

  it("오늘 몫을 끝내도 백엔드에 없는 더 하기 버튼은 보이지 않는다", async () => {
    renderPage(makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(makeToday({ done: 1, total: 1, questions: [makeQuestion({ status: "answered" })] })),
    }));
    expect(await screen.findByText(/오늘은 여기까지예요/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "인수인계서 보기" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "하나 더 답할게요" })).not.toBeInTheDocument();
  });

  // 백엔드에 pull 경로가 생기면 되살린다(TodayPage의 CAN_PULL_MORE)
  it.skip("오늘 몫을 끝내면 하나 더 답할게요로 다음 질문을 당겨 펼친다", async () => {
    const user = userEvent.setup();
    const doneToday = makeToday({ done: 1, total: 1, questions: [makeQuestion({ status: "answered" })] });
    const pulled = makeToday({
      done: 1,
      total: 2,
      questions: [
        makeQuestion({ status: "answered" }),
        makeQuestion({ id: "q9", turns: [
          { id: "turn9", kind: "main", prompt: "당겨 온 질문이에요?", quote: null, status: "pending", transcript: null, speech_url: "" },
        ]}),
      ],
    });
    const pull = vi.fn().mockResolvedValue(pulled);
    const getToday = vi.fn().mockResolvedValueOnce(doneToday).mockResolvedValue(pulled);
    renderPage(makeApi({ getHandoverToday: getToday, pullHandoverQuestion: pull }));
    await user.click(await screen.findByRole("button", { name: "하나 더 답할게요" }));
    expect(pull).toHaveBeenCalledWith("h1");
    expect(await screen.findByText("당겨 온 질문이에요?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "말로 답하기" })).toBeInTheDocument();
  });

  // 백엔드에 pull 경로가 생기면 되살린다(TodayPage의 CAN_PULL_MORE)
  it.skip("더 당겨 올 질문이 없으면(409 NOTHING_TO_PULL) 그 문구를 보여 준다", async () => {
    const user = userEvent.setup();
    const pull = vi.fn().mockRejectedValue(new ApiError(409, "NOTHING_TO_PULL", "nothing"));
    renderPage(makeApi({
      getHandoverToday: vi.fn().mockResolvedValue(makeToday({ done: 1, total: 1, questions: [makeQuestion({ status: "answered" })] })),
      pullHandoverQuestion: pull,
    }));
    await user.click(await screen.findByRole("button", { name: "하나 더 답할게요" }));
    expect(await screen.findByText("더 당겨 올 질문이 없어요.")).toBeInTheDocument();
  });
});
