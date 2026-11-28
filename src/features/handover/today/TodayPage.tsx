import { useCallback, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi, useServices } from "@/services/ServicesContext";
import { openMicrophone, MediaRecorderAudioRecorder } from "@/services/media/browserMedia";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import type { HandoverQuestion, HandoverTurn, HandoverAnswerResult } from "@/domain/types";
import { AnchorHighlight } from "../AnchorHighlight";
import { DemoNextDay } from "../DemoNextDay";
import { OwnerShell } from "../OwnerNav";
import s from "./today.module.css";

export function TodayPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const qc = useQueryClient();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const { data: today, isPending, isError, error } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
  });

  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
  }, [qc, handoverId]);

  if (isPending) return <p className={s.loadingText}>불러오는 중…</p>;
  if (isError) return <p className={s.errorPage}>{handoverErrorMessage(error)}</p>;

  if (today.done === today.total && today.total > 0) {
    return <DonePage handoverId={handoverId} today={today} handover={handover} />;
  }

  // task_name별로 묶기
  const groups = groupByTask(today.questions);

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
    >
      <main className={s.page}>
        {/* 페이지 헤더 */}
        <div className={s.ph}>
          <div>
            <h1 className={s.phTitle}>오늘의 질문</h1>
            <p className={s.phSub}>
              {today.done}/{today.total}개 · 약 {today.estimated_minutes}분
            </p>
          </div>
          {handover && (
            <Link to={`/handover/${handoverId}/document`} className={s.docLink}>
              인수인계서 {Math.round(handover.progress * 100)}%
            </Link>
          )}
        </div>

        {/* 업무별 질문 목록 */}
        <div className={s.qlist}>
          {groups.map(({ taskName, questions }) => (
            <div key={taskName} className={s.taskGroup}>
              <span className={s.taskName}>{taskName}</span>
              <div className={s.questionList}>
                {questions.map((q) => (
                  <QuestionCard
                    key={q.id}
                    handoverId={handoverId}
                    question={q}
                    onAnswered={invalidate}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        {handover?.demo && <DemoNextDay handoverId={handoverId} />}
      </main>
    </OwnerShell>
  );
}

// ── 질문 카드 ──────────────────────────────────────────────────

type QuestionState =
  | { kind: "idle" }
  | { kind: "recording"; stream: MediaStream; recorder: MediaRecorderAudioRecorder }
  | { kind: "sending"; blob: Blob; durationSec: number; attemptId: string }
  | { kind: "result"; result: HandoverAnswerResult; blob?: Blob; attemptId?: string }
  | { kind: "error"; blob?: Blob; attemptId?: string };

function QuestionCard({
  handoverId,
  question,
  onAnswered,
}: {
  handoverId: string;
  question: HandoverQuestion;
  onAnswered: () => void;
}) {
  const api = useApi();
  const services = useServices();
  const navigate = useNavigate();

  const isDone = question.status === "answered";
  const pendingTurn = question.turns.find((t) => t.status === "pending");

  const [state, setState] = useState<QuestionState>({ kind: "idle" });
  const [deviceText, setDeviceText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showTextInput, setShowTextInput] = useState(false);
  const [textDraft, setTextDraft] = useState("");
  const transcriberRef = useRef<ReturnType<typeof services.createTranscriber> | null>(null);

  // 현재 보여줄 턴: result가 있으면 next_turn, 아니면 pending 턴
  const currentTurn: HandoverTurn | null =
    state.kind === "result" && state.result.next_turn
      ? state.result.next_turn
      : pendingTurn ?? null;

  const sendAnswer = useCallback(
    async (input: { blob?: Blob; duration_sec?: number; attempt_id: string; transcript?: string }) => {
      if (!currentTurn) return;
      setErrorMsg(null);
      try {
        const result = await api.answerHandoverTurn(handoverId, question.id, currentTurn.id, {
          audio: input.blob,
          duration_sec: input.duration_sec,
          client_attempt_id: input.attempt_id,
          device_transcript: deviceText || undefined,
          transcript: input.transcript,
        });
        setState({ kind: "result", result, blob: input.blob, attemptId: input.attempt_id });
        if (result.question_done) onAnswered();
      } catch (e) {
        const code = e instanceof ApiError ? e.code : null;
        if (code === "ANSWER_IN_PROGRESS") {
          // 보내기 버튼 잠금은 sending 상태가 처리 — 이미 돌아왔으면 무시
        } else {
          setErrorMsg(handoverErrorMessage(e));
          setState((prev) =>
            prev.kind === "sending"
              ? { kind: "error", blob: prev.blob, attemptId: prev.attemptId }
              : { kind: "idle" },
          );
        }
      }
    },
    [api, handoverId, question.id, currentTurn, deviceText, onAnswered],
  );

  const startRecording = async () => {
    setErrorMsg(null);
    setDeviceText("");
    try {
      const stream = await openMicrophone();
      const recorder = new MediaRecorderAudioRecorder(stream);
      recorder.start();
      setState({ kind: "recording", stream, recorder });

      // 브라우저 받아쓰기
      const t = services.createTranscriber();
      if (t.supported) {
        transcriberRef.current = t;
        t.start((text) => setDeviceText(text));
      }
    } catch (e) {
      setErrorMsg(handoverErrorMessage(e));
    }
  };

  const stopRecording = async () => {
    if (state.kind !== "recording") return;
    transcriberRef.current?.stop();
    transcriberRef.current = null;
    const { blob, durationSec } = await state.recorder.stop();
    state.stream.getTracks().forEach((t) => t.stop());
    const attemptId = crypto.randomUUID();
    setState({ kind: "sending", blob, durationSec, attemptId });
    await sendAnswer({ blob, duration_sec: durationSec, attempt_id: attemptId });
  };

  const retryWithSameBlob = () => {
    const s = state;
    if ((s.kind !== "result" && s.kind !== "error") || !s.blob || !s.attemptId) return;
    setState({ kind: "sending", blob: s.blob, durationSec: 0, attemptId: s.attemptId });
    void sendAnswer({ blob: s.blob, attempt_id: s.attemptId });
  };

  const sendTextAnswer = () => {
    if (!textDraft.trim()) return;
    const attemptId = crypto.randomUUID();
    setState({ kind: "sending", blob: undefined as unknown as Blob, durationSec: 0, attemptId });
    void sendAnswer({ transcript: textDraft.trim(), attempt_id: attemptId });
  };

  const isSending = state.kind === "sending";
  const result = state.kind === "result" ? state.result : null;
  const canRetryBlob =
    (state.kind === "result" || state.kind === "error") && !!state.blob && errorMsg?.includes("받아쓰지 못했어요");

  return (
    <div
      className={s.questionCard}
      data-active={!isDone && !!currentTurn ? "true" : "false"}
      data-done={isDone ? "true" : "false"}
    >
      {/* 문서 짚기 */}
      {currentTurn && question.anchor && (
        <AnchorHighlight
          handoverId={handoverId}
          anchor={question.anchor}
          className={s.anchorImg}
        />
      )}

      {/* 질문 글 */}
      {currentTurn && (
        <>
          {currentTurn.kind === "follow_up" && currentTurn.quote && (
            <div className={s.turnQuote}>"{currentTurn.quote}"라고 하셨는데…</div>
          )}
          <p className={s.turnPrompt}>{currentTurn.prompt}</p>
          <AudioPlayer handoverId={handoverId} turn={currentTurn} />
        </>
      )}

      {isDone && !currentTurn && <p className={s.transcriptLabel}>완료된 질문</p>}

      {/* 이전 답 결과 */}
      {result && result.transcript && (
        <div>
          <div className={s.transcriptLabel}>들은 말</div>
          <div className={s.transcript}>{result.transcript}</div>
        </div>
      )}

      {/* 인수인계서 알림 */}
      {result && (result.document_changes?.added.length ?? 0) > 0 && (
        <Link to={`/handover/${handoverId}/document`} className={s.docNotice}>
          <span>인수인계서에 문장이 늘었어요</span>
          <span>→</span>
        </Link>
      )}

      {/* 에러 */}
      {errorMsg && (
        <div className={s.errorRow}>
          <span className={s.errorMsg}>{errorMsg}</span>
          {canRetryBlob && (
            <button type="button" className={s.retryBtn} onClick={retryWithSameBlob}>
              다시 보내기
            </button>
          )}
        </div>
      )}

      {/* 녹음 UI */}
      {currentTurn && !isDone && (
        <>
          {state.kind === "idle" || state.kind === "error" || (state.kind === "result" && result?.next_turn) ? (
            <button
              type="button"
              className={s.recordBtn}
              onClick={() => void startRecording()}
            >
              말로 답하기
            </button>
          ) : state.kind === "recording" ? (
            <div className={s.recordingRow}>
              {deviceText && <div className={s.deviceTranscript}>{deviceText}</div>}
              <button type="button" className={s.stopBtn} onClick={() => void stopRecording()}>
                다 말했어요
              </button>
            </div>
          ) : isSending ? (
            <button type="button" className={s.recordBtn} disabled>
              전송 중…
            </button>
          ) : null}

          {/* 타자로 답하기 */}
          {(state.kind === "idle" || state.kind === "error" || (state.kind === "result" && result?.next_turn)) && (
            <>
              {!showTextInput ? (
                <button
                  type="button"
                  style={{ background: "none", border: "none", color: "var(--gray-400)", fontSize: 13, cursor: "pointer", alignSelf: "flex-start" }}
                  onClick={() => setShowTextInput(true)}
                >
                  타자로 답하기
                </button>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <textarea
                    className={s.textInput}
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                    placeholder="답을 입력해 주세요"
                  />
                  <button
                    type="button"
                    className={s.sendTextBtn}
                    onClick={sendTextAnswer}
                    disabled={!textDraft.trim()}
                  >
                    보내기
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* 다음 질문으로 (question_done이지만 아직 목록 새로고침 전) */}
      {result?.question_done && !result.next_turn && (
        <button
          type="button"
          className={s.recordBtn}
          onClick={() => { setState({ kind: "idle" }); setErrorMsg(null); void navigate(0); }}
          style={{ background: "var(--ok)" }}
        >
          다음 질문
        </button>
      )}
    </div>
  );
}

// ── 오디오 재생 ──────────────────────────────────────────────

function AudioPlayer({ handoverId, turn }: { handoverId: string; turn: HandoverTurn }) {
  const api = useApi();
  const [failed, setFailed] = useState(false);
  if (failed || !turn.speech_url) {
    return <span className={s.audioError}>소리 없이 글로 진행해요</span>;
  }
  return (
    <div className={s.audioRow}>
      <audio
        src={api.handoverMediaUrl(handoverId, turn.speech_url)}
        controls
        onError={() => setFailed(true)}
        style={{ flex: 1, height: 36 }}
      />
    </div>
  );
}

// ── 오늘 끝 화면 ──────────────────────────────────────────────

function DonePage({
  handoverId,
  today,
  handover,
}: {
  handoverId: string;
  today: import("@/domain/types").HandoverToday;
  handover: import("@/domain/types").Handover | undefined;
}) {
  const tomorrowCount = handover
    ? Math.min(
        handover.plan.questions_per_day,
        handover.plan.total_questions - handover.plan.answered,
      )
    : null;

  const addedCount = today.questions.flatMap((q) =>
    q.turns.filter((t) => t.status === "answered"),
  ).length;

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
    >
      <main className={s.page}>
        <div className={s.ph}>
          <h1 className={s.phTitle}>오늘은 끝났어요 🎉</h1>
        </div>

        <div className={s.doneNote}>
          <b>오늘 수고하셨어요!</b>
          <div className={s.doneStats}>
            <div className={s.statRow}>
              <span>오늘 답한 질문</span>
              <span className={s.statVal}>{today.done}개</span>
            </div>
            {addedCount > 0 && (
              <div className={s.statRow}>
                <span>인수인계서에 늘어난 문장</span>
                <span className={s.statVal}>{addedCount}개</span>
              </div>
            )}
            {handover && (
              <div className={s.statRow}>
                <span>인수인계서</span>
                <span className={s.statVal}>{Math.round(handover.progress * 100)}%</span>
              </div>
            )}
            {tomorrowCount !== null && tomorrowCount > 0 && (
              <div className={s.statRow}>
                <span>내일 질문</span>
                <span className={s.statVal}>{tomorrowCount}개</span>
              </div>
            )}
          </div>
        </div>

        {/* 업무별 진행률 */}
        {handover && handover.tasks.length > 0 && (
          <div className={s.taskProgressList}>
            {handover.tasks.map((task) => (
              <div key={task.id} className={s.taskProgressRow}>
                <span className={s.taskProgressLabel}>{task.name}</span>
                <div className={s.progressBar}>
                  <div className={s.progressFill} style={{ width: `${Math.round(task.progress * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className={s.doneActions}>
          <Link to={`/handover/${handoverId}/document`} className={s.primaryBtn}>
            인수인계서 보기
          </Link>
        </div>

        {handover?.demo && <DemoNextDay handoverId={handoverId} />}
      </main>
    </OwnerShell>
  );
}

// ── 헬퍼 ──────────────────────────────────────────────────────

function groupByTask(questions: HandoverQuestion[]) {
  const map = new Map<string, { taskName: string; questions: HandoverQuestion[] }>();
  for (const q of questions) {
    if (!map.has(q.task_id)) map.set(q.task_id, { taskName: q.task_name, questions: [] });
    map.get(q.task_id)!.questions.push(q);
  }
  return [...map.values()];
}
