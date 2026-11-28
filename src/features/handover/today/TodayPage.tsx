import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi, useServices } from "@/services/ServicesContext";
import { openMicrophone, MediaRecorderAudioRecorder } from "@/services/media/browserMedia";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import type {
  Handover,
  HandoverAnswerResult,
  HandoverQuestion,
  HandoverSheet,
  HandoverToday,
  HandoverTurn,
} from "@/domain/types";
import { NvButton, NvLinkButton } from "@/shared/ui/NvButton";
import { NvProgressBar } from "@/shared/ui/NvProgressBar";
import { AnchorHighlight } from "../AnchorHighlight";
import { DemoNextDay } from "../DemoNextDay";
import s from "./today.module.css";

/**
 * 오늘의 질문(#5). HandoverShell 안에 그린다(바깥 메뉴·탭은 셸이 그린다).
 * 시안 vToday·qCard 흐름: 문서 짚기 → 읽어 주기 → 말로 답하기 → 꼬리질문 → 인수인계서에 N문장 늘었어요 → 오늘 끝.
 */
export function TodayPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const qc = useQueryClient();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const { data: today, isPending, isError, error, refetch } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
  });

  // 펼쳐 둔 질문. undefined면 아직 고르지 않은 것(첫 남은 질문을 펼친다), null이면 모두 접은 것.
  const [activeId, setActiveId] = useState<string | null | undefined>(undefined);

  const onAnswered = useCallback(
    (questionId: string) => {
      // 다 답한 카드는 목록이 새로 와도 펼친 채 둔다(인수인계서에 늘어난 문장을 보여 줘야 한다).
      setActiveId(questionId);
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
    },
    [qc, handoverId],
  );

  if (isPending) {
    return (
      <div className={s.page}>
        <div className={s.stateBox} role="status">
          <p className={s.stateText}>오늘의 질문을 불러오는 중이에요…</p>
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className={s.page}>
        <div className={s.stateBox} role="alert">
          <p className={s.stateText}>{handoverErrorMessage(error)}</p>
          <NvButton variant="line" size="sm" onClick={() => void refetch()}>
            다시 불러오기
          </NvButton>
        </div>
      </div>
    );
  }

  const questions = today.questions;
  const open = questions.filter((q) => q.status === "pending");
  const dayDone = today.total > 0 && today.done === today.total;
  const effectiveActive = activeId === undefined ? (open[0]?.id ?? null) : activeId;
  const groups = groupByTask(questions);
  const ownerName = handover?.owner_name ?? null;

  const sub = [
    `${today.day_index}일째`,
    fmtDate(today.today),
    `${today.total}가지`,
    dayDone ? "오늘 몫은 다 답해 주셨어요" : `약 ${today.estimated_minutes}분이면 돼요`,
  ].join(" · ");

  return (
    <div className={s.page}>
      <header className={s.ph}>
        <div>
          <h1 className={s.title}>오늘의 질문</h1>
          <p className={s.sub}>{sub}</p>
        </div>
        {handover && (
          <Link to={`/handover/${handoverId}/document`} className={s.docLink}>
            <span className={s.docLinkTitle}>인수인계서 {Math.round(handover.progress)}% 찼어요</span>
            <span className={s.docLinkMeta}>누르면 인수인계서 보기 ›</span>
          </Link>
        )}
      </header>

      {today.total > 0 && (
        <div className={s.progressRow}>
          <NvProgressBar value={today.done} max={today.total} className={s.progressBar} />
          <b className={s.progressNum} aria-label={`${today.total}개 중 ${today.done}개 답함`}>
            {today.done} / {today.total}
          </b>
        </div>
      )}

      {dayDone && <DaySummary handoverId={handoverId} today={today} handover={handover} />}

      {questions.length === 0 ? (
        <div className={s.emptyCard}>
          <h2 className={s.emptyTitle}>오늘은 여쭤볼 게 없어요</h2>
          <p className={s.emptyText}>내일 또 몇 가지 여쭤볼게요.</p>
        </div>
      ) : (
        <div className={s.groups}>
          {groups.map(({ taskId, taskName, questions: qs }) => {
            const answered = qs.filter((q) => q.status !== "pending").length;
            return (
              <section key={taskId} className={s.group} aria-label={taskName}>
                <h2 className={s.groupHead}>
                  <span className={s.groupName}>{taskName}</span>
                  <span className={s.groupMeta}>
                    {qs.length}가지 · {answered}개 답함
                  </span>
                </h2>
                <div className={s.qlist}>
                  {qs.map((q) => (
                    <QuestionCard
                      key={q.id}
                      handoverId={handoverId}
                      question={q}
                      ownerName={ownerName}
                      active={effectiveActive === q.id}
                      nextId={open.find((o) => o.id !== q.id)?.id ?? null}
                      onActivate={setActiveId}
                      onAnswered={onAnswered}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {handover?.demo && (
        <div className={s.demo}>
          <DemoNextDay handoverId={handoverId} />
        </div>
      )}
    </div>
  );
}

// ── 질문 카드 ──────────────────────────────────────────────────

type QuestionState =
  | { kind: "idle" }
  | { kind: "typing" }
  | { kind: "recording"; stream: MediaStream; recorder: MediaRecorderAudioRecorder }
  | { kind: "sending"; blob?: Blob; durationSec: number; attemptId: string }
  | { kind: "error"; blob?: Blob; attemptId?: string };

function QuestionCard({
  handoverId,
  question,
  ownerName,
  active,
  nextId,
  onActivate,
  onAnswered,
}: {
  handoverId: string;
  question: HandoverQuestion;
  ownerName: string | null;
  active: boolean;
  nextId: string | null;
  onActivate: (id: string | null) => void;
  onAnswered: (questionId: string) => void;
}) {
  const api = useApi();
  const services = useServices();

  const [state, setState] = useState<QuestionState>({ kind: "idle" });
  const [results, setResults] = useState<HandoverAnswerResult[]>([]);
  const [localTurns, setLocalTurns] = useState<HandoverTurn[]>([]);
  const [localAnswers, setLocalAnswers] = useState<Record<string, string>>({});
  const [deviceText, setDeviceText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState("");
  const [srcOpen, setSrcOpen] = useState(false);
  const transcriberRef = useRef<ReturnType<typeof services.createTranscriber> | null>(null);
  const srcRef = useRef<HTMLDivElement>(null);

  // 접힌 문서 그림 안에서 짚은 곳이 가운데 오게 한다(창은 움직이지 않는다).
  useEffect(() => {
    const wrap = srcRef.current;
    const fig = wrap?.querySelector("figure");
    const img = fig?.querySelector("img");
    if (!fig || !img) return;
    const center = () => {
      const box = img.nextElementSibling as HTMLElement | null;
      if (!box) return;
      fig.scrollTop = Math.max(0, box.offsetTop + box.offsetHeight / 2 - fig.clientHeight / 2);
    };
    if (img.complete) center();
    img.addEventListener("load", center);
    return () => img.removeEventListener("load", center);
  }, [active, srcOpen, question.anchor]);

  // 서버가 준 턴 + 이 화면에서 받은 꼬리질문. 답은 서버 값이 없으면 방금 받은 들은 말로 채운다.
  const turns = mergeTurns(question.turns, localTurns).map((t) => {
    const local = localAnswers[t.id];
    return {
      ...t,
      transcript: t.transcript ?? local ?? null,
      answered: t.status === "answered" || local !== undefined,
    };
  });
  const localDone = results.some((r) => r.question_done);
  const isDone = question.status !== "pending" || localDone;
  const currentTurn: HandoverTurn | null = isDone ? null : (turns.find((t) => !t.answered) ?? null);
  const firstTurn = turns[0] ?? null;
  const added = results.flatMap((r) => r.document_changes?.added ?? []);
  // added는 문장 id다. 글은 인수인계서 화면과 같은 쿼리로 찾아 보여 준다(늘어난 게 있을 때만 부른다).
  const { data: sheet } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
    enabled: isDoneFor(results) && added.length > 0,
  });
  const addedTexts = sheet ? findSentenceTexts(sheet, added) : [];
  const updatedCount = results.reduce((n, r) => n + (r.document_changes?.updated.length ?? 0), 0);
  const startedThread = turns.some((t) => t.answered);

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
        const answeredTurnId = result.turn_id || currentTurn.id;
        setLocalAnswers((prev) => ({ ...prev, [answeredTurnId]: result.transcript }));
        const nextTurn = result.next_turn;
        if (nextTurn) setLocalTurns((prev) => [...prev.filter((t) => t.id !== nextTurn.id), nextTurn]);
        setResults((prev) => [...prev, result]);
        setTextDraft("");
        setState({ kind: "idle" });
        if (result.question_done) onAnswered(question.id);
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
    if (state.kind !== "error" || !state.blob || !state.attemptId) return;
    setState({ kind: "sending", blob: state.blob, durationSec: 0, attemptId: state.attemptId });
    void sendAnswer({ blob: state.blob, attempt_id: state.attemptId });
  };

  const sendTextAnswer = () => {
    if (!textDraft.trim()) return;
    const attemptId = crypto.randomUUID();
    setState({ kind: "sending", durationSec: 0, attemptId });
    void sendAnswer({ transcript: textDraft.trim(), attempt_id: attemptId });
  };

  const canRetryBlob = state.kind === "error" && !!state.blob && !!errorMsg?.includes("받아쓰지 못했어요");
  const label = cardLabel(question);
  // 업무 이름은 묶음 제목에 있으니 카드에는 문서의 자리만 적는다.
  const ctx = question.anchor?.label ?? null;

  // ── 접힌 모습 ──
  if (!active) {
    if (isDone) {
      const note =
        question.status === "skipped"
          ? "내일 다시 여쭤볼게요"
          : question.status === "not_applicable"
            ? "이 업무엔 없다고 적어 뒀어요"
            : "답해 주셨어요";
      return (
        <div className={s.qrow} data-later={question.status === "skipped" ? "true" : "false"}>
          <i className={s.qrowMark} aria-hidden>
            {question.status === "skipped" ? <ChevronIcon /> : <CheckIcon />}
          </i>
          <div className={s.qrowBody}>
            <span className={s.ctx}>{ctx ? `${ctx} · ${note}` : note}</span>
            <p className={s.qrowText}>{firstTurn?.prompt}</p>
          </div>
          {localDone && (
            <button type="button" className={s.qrowOpen} onClick={() => onActivate(question.id)}>
              다시 보기
            </button>
          )}
        </div>
      );
    }
    return (
      <div className={s.qcard}>
        {ctx && <span className={s.ctx}>{ctx}</span>}
        <span className={s.qlabel}>{label}</span>
        <p className={s.qcQ}>{firstTurn?.prompt}</p>
        <div className={s.row}>
          <NvButton size="sm" onClick={() => onActivate(question.id)}>
            {startedThread ? "이어서 답하기" : "답하기"}
          </NvButton>
          {startedThread && <span className={s.subText}>답하시던 중이에요</span>}
        </div>
      </div>
    );
  }

  // ── 펼친 모습 ──
  const speakTurn = currentTurn ?? firstTurn;

  let ctl: ReactNode = null;
  if (isDone) {
    ctl = (
      <div className={s.doneNote} role="status">
        <b className={s.doneNoteTitle}>
          {added.length > 0
            ? `인수인계서에 ${added.length}문장 늘었어요`
            : updatedCount > 0
              ? `인수인계서 문장 ${updatedCount}개를 고쳤어요`
              : localDone && results.some((r) => r.document_changes === null)
                ? "고마워요. 정리가 끝나면 인수인계서에 적어 둘게요."
                : "고마워요. 답해 주신 내용은 인수인계서에 있어요."}
        </b>
        {addedTexts.length > 0 && <span className={s.doneNoteSub}>이렇게 적었어요</span>}
        {addedTexts.map((text, i) => (
          <blockquote key={i} className={s.doneQuote}>
            {text}
          </blockquote>
        ))}
        <div className={s.row}>
          {nextId ? (
            <NvButton size="sm" onClick={() => onActivate(nextId)}>
              다음 질문으로
            </NvButton>
          ) : (
            <span className={s.subText}>오늘 여쭤볼 건 다 끝났어요.</span>
          )}
          <NvLinkButton to={`/handover/${handoverId}/document`} variant="line" size="sm">
            인수인계서에서 보기
          </NvLinkButton>
          <NvButton variant="soft" size="sm" onClick={() => onActivate(null)}>
            접기
          </NvButton>
        </div>
      </div>
    );
  } else if (state.kind === "sending") {
    ctl = (
      <div className={s.typing} role="status">
        <i />
        <i />
        <i />
        <span>말씀하신 걸 적고 있어요</span>
      </div>
    );
  } else if (state.kind === "recording") {
    ctl = (
      <div className={s.ctl}>
        <RecordTimer />
        <div className={s.wave} aria-hidden>
          {WAVE.map((h, i) => (
            <span key={i} style={{ "--i": i, "--h": h } as CSSProperties} />
          ))}
        </div>
        <p className={s.live} aria-live="polite">
          {deviceText ? `“${deviceText}”` : ""}
        </p>
        <button type="button" className={s.micBtn} onClick={() => void stopRecording()}>
          <span className={`${s.mic} ${s.micRec}`} aria-hidden>
            <StopIcon />
          </span>
          <span className={s.micCap}>다 말했어요</span>
        </button>
        <span className={s.subText}>천천히 말씀하셔도 돼요. 시간 제한은 없어요.</span>
      </div>
    );
  } else if (state.kind === "typing" && currentTurn) {
    ctl = (
      <form
        className={s.typebox}
        onSubmit={(e) => {
          e.preventDefault();
          sendTextAnswer();
        }}
      >
        <label className={s.vh} htmlFor={`typed-${question.id}`}>
          글로 답하기
        </label>
        <textarea
          id={`typed-${question.id}`}
          className={s.textInput}
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          placeholder="생각나시는 대로 적어 주세요."
          autoFocus
        />
        <div className={`${s.row} ${s.rowEnd}`}>
          <NvButton variant="soft" size="sm" onClick={() => setState({ kind: "idle" })}>
            취소
          </NvButton>
          <NvButton type="submit" size="sm" disabled={!textDraft.trim()}>
            이렇게 답할게요
          </NvButton>
        </div>
      </form>
    );
  } else if (currentTurn) {
    ctl = (
      <div className={s.ctl}>
        <button type="button" className={s.micBtn} onClick={() => void startRecording()}>
          <span className={s.mic} aria-hidden>
            <MicIcon />
          </span>
          <span className={s.micCap}>말로 답하기</span>
        </button>
        <span className={s.subText}>{startedThread ? "이어서 말씀해 주세요" : "편하게 말씀해 주세요"}</span>
        <div className={s.minor}>
          <button type="button" onClick={() => setState({ kind: "typing" })}>
            글로 쓸게요
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`${s.qcard} ${s.active}`} data-has-src={question.anchor ? "true" : "false"}>
      {/* 문서 짚기 */}
      <div className={s.srcCol}>
        {question.anchor ? (
          <div ref={srcRef} className={s.qcSrc} data-open={srcOpen ? "true" : "false"}>
            <span className={s.srcHead}>
              <span className={s.srcName}>
                <FileIcon /> {question.anchor.label}
              </span>
              <button
                type="button"
                className={s.srcToggle}
                aria-expanded={srcOpen}
                onClick={() => setSrcOpen((v) => !v)}
              >
                {srcOpen ? "접기" : "펼치기"}
              </button>
            </span>
            <AnchorHighlight handoverId={handoverId} anchor={question.anchor} className={s.anchor} />
          </div>
        ) : (
          <div className={s.qcSrc}>
            <span className={s.srcHead}>{noSourceText(question)}</span>
          </div>
        )}
      </div>

      <div className={s.talkCol}>
        <span className={s.qlabel}>
          <span>{label}</span>
          {speakTurn && <SpeakButton key={speakTurn.id} handoverId={handoverId} turn={speakTurn} />}
        </span>

        <div className={s.thread}>
          {turns.map((t, i) => {
            const nextQuote = turns[i + 1]?.quote ?? null;
            return (
              <div key={t.id} className={s.turn}>
                {i === 0 ? (
                  <p className={s.qcQ}>{t.prompt}</p>
                ) : (
                  <div className={`${s.bubble} ${s.bubbleAi}`}>
                    <span className={s.whoAi}>조금만 더 여쭤볼게요</span>
                    <span>{highlight(t.prompt, t.quote)}</span>
                  </div>
                )}
                {t.answered && t.transcript && (
                  <div className={`${s.bubble} ${s.bubbleMe}`}>
                    <span className={s.who}>{ownerName ? `${ownerName} 님` : "답하신 말"}</span>
                    <span>{highlight(t.transcript, nextQuote)}</span>
                  </div>
                )}
              </div>
            );
          })}
          {!isDone && added.length > 0 && (
            <Link to={`/handover/${handoverId}/document`} className={s.grewPill}>
              인수인계서에 {added.length}문장 늘었어요 ›
            </Link>
          )}
        </div>

        {errorMsg && (
          <div className={s.errorRow} role="alert">
            <span className={s.errorMsg}>{errorMsg}</span>
            {canRetryBlob && (
              <NvButton variant="line" size="sm" onClick={retryWithSameBlob}>
                다시 보내기
              </NvButton>
            )}
          </div>
        )}

        {ctl}
      </div>
    </div>
  );
}

// ── 읽어 주기 ──────────────────────────────────────────────

function SpeakButton({ handoverId, turn }: { handoverId: string; turn: HandoverTurn }) {
  const api = useApi();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  if (failed || !turn.speech_url) {
    return <span className={s.speakOff}>소리 없이 글로 진행해요</span>;
  }

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      el.currentTime = 0;
      setPlaying(false);
      return;
    }
    try {
      const p = el.play();
      if (p && typeof p.catch === "function") p.catch(() => setPlaying(false));
    } catch {
      setPlaying(false);
    }
  };

  return (
    <>
      <button type="button" className={s.speak} onClick={toggle} aria-pressed={playing}>
        <SoundIcon />
        {playing ? "멈추기" : "읽어 주기"}
      </button>
      <audio
        ref={audioRef}
        src={api.handoverMediaUrl(handoverId, turn.speech_url)}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setFailed(true)}
        data-testid="question-audio"
        hidden
      />
    </>
  );
}

// ── 녹음 시간 ──────────────────────────────────────────────

function RecordTimer() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className={s.recSt}>
      듣고 있어요 · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
    </div>
  );
}

// ── 오늘 끝 ──────────────────────────────────────────────

function DaySummary({
  handoverId,
  today,
  handover,
}: {
  handoverId: string;
  today: HandoverToday;
  handover: Handover | undefined;
}) {
  const tomorrowCount = handover
    ? Math.min(handover.plan.questions_per_day, handover.plan.total_questions - handover.plan.answered)
    : null;

  // 오늘 답한 턴 수(꼬리질문 답 포함).
  const addedCount = today.questions.flatMap((q) => q.turns.filter((t) => t.status === "answered")).length;

  return (
    <section className={s.doneCard} aria-labelledby="today-done-title">
      <div className={s.doneHead}>
        <div>
          <h2 id="today-done-title" className={s.doneTitle}>
            오늘은 끝났어요
          </h2>
          <p className={s.doneLead}>고마워요. 덕분에 후임자가 한 가지 덜 헤매겠어요.</p>
        </div>
        <NvLinkButton to={`/handover/${handoverId}/document`} variant="line" size="sm">
          인수인계서 보기
        </NvLinkButton>
      </div>

      <dl className={s.stats}>
        <div className={s.stat}>
          <dt>오늘 답한 질문</dt>
          <dd>{today.done}개</dd>
        </div>
        {addedCount > 0 && (
          <div className={s.stat}>
            <dt>답한 말 (꼬리질문 포함)</dt>
            <dd>{addedCount}개</dd>
          </div>
        )}
        {handover && (
          <div className={s.stat}>
            <dt>인수인계서</dt>
            <dd>{Math.round(handover.progress)}%</dd>
          </div>
        )}
        {tomorrowCount !== null && tomorrowCount > 0 && (
          <div className={s.stat}>
            <dt>내일 질문</dt>
            <dd>{tomorrowCount}개</dd>
          </div>
        )}
      </dl>

      {handover && handover.tasks.length > 0 && (
        <div className={s.taskProgressList}>
          {handover.tasks.map((task) => (
            <div key={task.id} className={s.taskProgressRow}>
              <span className={s.taskProgressLabel}>{task.name}</span>
              <NvProgressBar value={task.progress} className={s.taskBar} />
              <span className={s.taskPct}>{Math.round(task.progress)}%</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ── 헬퍼 ──────────────────────────────────────────────────────

const WAVE = Array.from({ length: 28 }, (_, i) => (0.3 + Math.abs(Math.sin(i * 1.7)) * 0.7).toFixed(2));

function cardLabel(q: HandoverQuestion) {
  if (q.kind === "successor") return "후임자가 궁금해해요";
  if (q.kind === "reask") return "비어 있는 칸이라 여쭤봐요";
  return "여쭤볼게요";
}

function noSourceText(q: HandoverQuestion) {
  if (q.kind === "successor") return "후임자가 인수인계서에서 답을 못 찾았어요";
  if (q.kind === "reask") return "이 칸이 아직 비어 있어서 여쭤봐요";
  return "올려 주신 문서가 없는 업무라 기본 질문으로 여쭤봐요";
}

function isDoneFor(results: HandoverAnswerResult[]) {
  return results.some((r) => r.question_done);
}

function findSentenceTexts(sheet: HandoverSheet, ids: string[]) {
  const byId = new Map<string, string>();
  for (const task of sheet.tasks) {
    for (const list of Object.values(task.sections)) {
      for (const sent of list ?? []) byId.set(sent.id, sent.text);
    }
  }
  return ids.map((id) => byId.get(id)).filter((v): v is string => !!v);
}

function mergeTurns(server: HandoverTurn[], local: HandoverTurn[]) {
  const ids = new Set(server.map((t) => t.id));
  return [...server, ...local.filter((t) => !ids.has(t.id))];
}

/** text 안의 quote 첫 자리를 형광펜으로 칠한다. */
function highlight(text: string, quote: string | null): ReactNode {
  if (!quote) return text;
  const i = text.indexOf(quote);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className={s.hlMe}>{quote}</mark>
      {text.slice(i + quote.length)}
    </>
  );
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}월 ${d}일 (${WEEK[day]})`;
}

function groupByTask(questions: HandoverQuestion[]) {
  const map = new Map<string, { taskId: string; taskName: string; questions: HandoverQuestion[] }>();
  for (const q of questions) {
    if (!map.has(q.task_id)) map.set(q.task_id, { taskId: q.task_id, taskName: q.task_name, questions: [] });
    map.get(q.task_id)!.questions.push(q);
  }
  return [...map.values()];
}

// ── 작은 그림(장식) ──────────────────────────────────────────

function Svg({ children, size = 16, fill = false }: { children: ReactNode; size?: number; fill?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? "currentColor" : "none"}
      stroke={fill ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}
const MicIcon = () => (
  <Svg size={28}>
    <rect x="9" y="3" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Svg>
);
const StopIcon = () => (
  <Svg size={28} fill>
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </Svg>
);
const SoundIcon = () => (
  <Svg size={14}>
    <path d="M4 9v6h4l5 4V5L8 9z" />
    <path d="M16 9a4 4 0 0 1 0 6" />
  </Svg>
);
const FileIcon = () => (
  <Svg size={14}>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
  </Svg>
);
const CheckIcon = () => (
  <Svg size={12}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
const ChevronIcon = () => (
  <Svg size={12}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);
