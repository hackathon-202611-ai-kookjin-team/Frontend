import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi, useServices } from "@/services/ServicesContext";
import { openMicrophone, MediaRecorderAudioRecorder } from "@/services/media/browserMedia";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import type {
  HandoverAnswerResult,
  HandoverQuestion,
  HandoverSheet,
  HandoverTurn,
} from "@/domain/types";
import { AnchorHighlight } from "../AnchorHighlight";
import { DemoNextDay } from "../DemoNextDay";
import s from "./today.module.css";

/**
 * 오늘의 질문(#5). HandoverShell 안에 그린다(바깥 메뉴는 셸이 그린다).
 * 시안 vToday·qCard를 그대로 옮겼다: 문서 짚기 → 읽어 주기 → 말로 답하기 → 꼬리질문 → 인수인계서에 N문장 늘었어요 → 오늘 끝.
 */
/**
 * 더 하기(`POST …/questions/pull`)는 `API.md` §8에 있지만 백엔드에 아직 경로가 없어 404가 난다(2026-11-29 확인).
 * 백엔드에 생기면 true로 바꾸고 아래 건너뛴 테스트 두 개를 되살린다.
 */
const CAN_PULL_MORE: boolean = false;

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

  // 펼쳐 둔 질문. 시안처럼 처음엔 모두 접어 두고 "첫 질문 볼게요"·"답하기"로 펼친다.
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  // 이 화면에서 한 번이라도 답했는지(머리 버튼 "첫 질문 볼게요" → "다음 질문").
  const [answeredHere, setAnsweredHere] = useState(false);
  const [pullError, setPullError] = useState<string | null>(null);

  const activate = useCallback((id: string | null) => {
    setActiveId(id);
    if (id) requestAnimationFrame(() => document.getElementById(`card-${id}`)?.scrollIntoView?.({ block: "center", behavior: "smooth" }));
  }, []);

  const onChanged = useCallback(
    (questionId: string | null) => {
      // 다 답한 카드는 목록이 새로 와도 펼친 채 둔다(인수인계서에 늘어난 문장을 보여 줘야 한다).
      setActiveId(questionId);
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
    },
    [qc, handoverId],
  );

  // 더 하기: 오늘 몫을 끝낸 뒤 다음 날 질문 하나를 오늘로 당긴다.
  const pull = async () => {
    setPulling(true);
    setPullError(null);
    try {
      const next = await api.pullHandoverQuestion(handoverId);
      qc.setQueryData(["handover", handoverId, "today"], next);
      activate(next.questions.find((q) => q.status === "pending")?.id ?? null);
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
    } catch (e) {
      setPullError(handoverErrorMessage(e));
    } finally {
      setPulling(false);
    }
  };

  if (isPending) {
    return (
      <div className="page">
        <div className="card empty-state" role="status">
          <p>오늘의 질문을 불러오는 중이에요…</p>
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className="page">
        <div className="card empty-state" role="alert">
          <p>{handoverErrorMessage(error)}</p>
          <button type="button" className="btn line small" onClick={() => void refetch()}>
            다시 불러오기
          </button>
        </div>
      </div>
    );
  }

  const questions = today.questions;
  const open = questions.filter((q) => q.status === "pending");
  const left = open.length;
  const doneCount = questions.length - left;
  const dayDone = questions.length > 0 && left === 0;
  const effectiveActive = activeId;
  const anyAnswered = answeredHere || questions.some((q) => q.turns.some((t) => t.status === "answered"));
  const ownerName = handover?.owner_name ?? null;

  const sub = [
    `${today.day_index}일째`,
    fmtDate(today.today),
    `${questions.length}가지`,
    left ? `약 ${today.estimated_minutes}분이면 돼요` : "오늘 몫은 다 답해 주셨어요",
  ].join(" · ");

  const goNext = () => {
    const n = open.find((q) => q.id !== effectiveActive) ?? open[0];
    if (n) activate(n.id);
  };

  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>오늘의 질문</h1>
          <p>{sub}</p>
        </div>
        {left > 0 && (
          <div className="ph-act">
            <button type="button" className="btn primary" onClick={goNext}>
              {anyAnswered ? "다음 질문" : "첫 질문 볼게요"}
            </button>
          </div>
        )}
      </div>

      <div className="row" style={{ gap: 12 }}>
        <div className="bar" style={{ flex: 1 }}>
          <i style={{ width: `${questions.length ? (doneCount / questions.length) * 100 : 0}%` }} />
        </div>
        <b style={{ fontVariantNumeric: "tabular-nums" }} aria-label={`${questions.length}개 중 ${doneCount}개 답함`}>
          {doneCount} / {questions.length}
        </b>
      </div>

      {questions.length > 0 ? (
        <div className="qlist">
          {questions.map((q) => (
            <QuestionCard
              key={q.id}
              handoverId={handoverId}
              question={q}
              ownerName={ownerName}
              active={effectiveActive === q.id}
              nextId={open.find((o) => o.id !== q.id)?.id ?? null}
              onActivate={activate}
              onChanged={onChanged}
              onAnswer={() => setAnsweredHere(true)}
            />
          ))}
        </div>
      ) : (
        <div className="card empty-state">
          <h2>오늘은 여쭤볼 게 없어요</h2>
          <p>내일 또 몇 가지 여쭤볼게요.</p>
        </div>
      )}

      {dayDone && (
        <div className="note-bar" role="status">
          <span>
            <b>오늘은 여기까지예요. 고마워요!</b> 덕분에 후임자가 한 가지 덜 헤매겠어요.
          </span>
          <div className="row">
            {CAN_PULL_MORE && (
              <button type="button" className="btn soft small" onClick={() => void pull()} disabled={pulling}>
                {pulling ? "가져오는 중…" : "하나 더 답할게요"}
              </button>
            )}
            <Link className="btn line small" to={`/handover/${handoverId}/document`}>
              인수인계서 보기
            </Link>
          </div>
        </div>
      )}
      {pullError && (
        <p className="err" role="alert">
          {pullError}
        </p>
      )}

      {handover?.demo && <DemoNextDay handoverId={handoverId} />}
    </div>
  );
}

// ── 질문 카드(시안 qCard·cardInner) ─────────────────────────────

type QuestionState =
  | { kind: "idle" }
  | { kind: "typing" }
  | { kind: "recording"; stream: MediaStream; recorder: MediaRecorderAudioRecorder }
  | { kind: "sending"; blob?: Blob; durationSec: number; attemptId: string }
  | { kind: "skipping" }
  | { kind: "error"; blob?: Blob; attemptId?: string };

function QuestionCard({
  handoverId,
  question,
  ownerName,
  active,
  nextId,
  onActivate,
  onChanged,
  onAnswer,
}: {
  handoverId: string;
  question: HandoverQuestion;
  ownerName: string | null;
  active: boolean;
  nextId: string | null;
  onActivate: (id: string | null) => void;
  onChanged: (keepOpenId: string | null) => void;
  onAnswer: () => void;
}) {
  const api = useApi();
  const services = useServices();

  const [state, setState] = useState<QuestionState>({ kind: "idle" });
  const [results, setResults] = useState<HandoverAnswerResult[]>([]);
  const [localTurns, setLocalTurns] = useState<HandoverTurn[]>([]);
  const [localAnswers, setLocalAnswers] = useState<Record<string, string>>({});
  const [localNa, setLocalNa] = useState(false);
  const [deviceText, setDeviceText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState("");
  const [srcOpen, setSrcOpen] = useState(false);
  const transcriberRef = useRef<ReturnType<typeof services.createTranscriber> | null>(null);
  const srcRef = useRef<HTMLDivElement>(null);

  // 접힌 문서 그림 안에서 짚은 곳이 가운데 오게 한다(창은 움직이지 않는다).
  useEffect(() => {
    const fig = srcRef.current?.querySelector("figure");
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
    // 카드 안 상태가 바뀔 때(답한 뒤 등)도 짚은 곳을 다시 가운데로 둔다.
  }, [active, srcOpen, question.anchor, state.kind, localTurns.length]);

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
  const notApplicable = question.status === "not_applicable" || localNa;
  const isDone = question.status !== "pending" || localDone || localNa;
  const currentTurn: HandoverTurn | null = isDone ? null : (turns.find((t) => !t.answered) ?? null);
  const firstTurn = turns[0] ?? null;
  const added = results.flatMap((r) => r.document_changes?.added ?? []);
  // added는 문장 id다. 글은 인수인계서 화면과 같은 쿼리로 찾아 보여 준다(늘어난 게 있을 때만 부른다).
  const { data: sheet } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
    enabled: localDone && added.length > 0,
  });
  const addedTexts = sheet ? findSentenceTexts(sheet, added) : [];
  const updatedCount = results.reduce((n, r) => n + (r.document_changes?.updated.length ?? 0), 0);
  const startedThread = turns.some((t) => t.answered);
  const docUrl = `/handover/${handoverId}/document`;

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
        onAnswer();
        setTextDraft("");
        setState({ kind: "idle" });
        if (result.question_done) onChanged(question.id);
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
    [api, handoverId, question.id, currentTurn, deviceText, onChanged, onAnswer],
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
    // 녹음기를 먼저 멈춰 마지막 조각까지 받은 뒤 마이크를 끈다.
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

  // 시안 later·na: "내일 여쭤봐 주세요"는 다음 날 맨 앞으로 미루고, "이 업무엔 없어요"는 해당 없음으로 적는다.
  const skip = async (reason: "later" | "not_applicable") => {
    setErrorMsg(null);
    setState({ kind: "skipping" });
    try {
      await api.skipHandoverQuestion(handoverId, question.id, reason);
      setState({ kind: "idle" });
      if (reason === "not_applicable") {
        setLocalNa(true);
        onChanged(question.id);
      } else {
        onChanged(nextId);
      }
    } catch (e) {
      setErrorMsg(handoverErrorMessage(e));
      setState({ kind: "idle" });
    }
  };

  const canRetryBlob = state.kind === "error" && !!state.blob && !!errorMsg?.includes("받아쓰지 못했어요");
  const label = cardLabel(question);
  const sec = SECTION_OF_KIND[question.kind];
  const ctx = sec ? `${question.task_name} › ${sec}` : question.task_name;
  const cardId = `card-${question.id}`;

  // ── 접힌 모습 ──
  if (!active) {
    if (isDone) {
      const later = question.status === "skipped";
      const note = later ? "내일 다시 여쭤볼게요" : notApplicable ? "이 업무엔 없다고 적어 뒀어요" : "답해 주셨어요";
      return (
        <div className={later ? "qrow later" : "qrow"} id={cardId}>
          <i aria-hidden>{later ? "›" : "✓"}</i>
          <div>
            <span className="ctx">
              {ctx} · {note}
            </span>
            <p>{firstTurn?.prompt}</p>
          </div>
        </div>
      );
    }
    return (
      <div className="qcard" id={cardId}>
        <span className="ctx">{ctx}</span>
        <span className="qlabel">{label}</span>
        <p className="qc-q">{firstTurn?.prompt}</p>
        <div className="row">
          <button type="button" className="btn primary small" onClick={() => onActivate(question.id)}>
            {startedThread ? "이어서 답하기" : "답하기"}
          </button>
          {startedThread && <span className="sub">답하시던 중이에요</span>}
        </div>
      </div>
    );
  }

  // ── 펼친 모습 ──
  const speakTurn = currentTurn ?? firstTurn;

  let ctl: ReactNode = null;
  if (isDone) {
    ctl = (
      <div className="done-note" role="status">
        <b>
          {notApplicable
            ? "이 업무엔 해당하지 않는다고 적어 뒀어요."
            : question.status === "skipped"
              ? "내일 다시 여쭤볼게요."
              : added.length > 0
                ? `인수인계서에 ${added.length}문장 늘었어요`
                : updatedCount > 0
                  ? `인수인계서 문장 ${updatedCount}개를 고쳤어요`
                  : localDone && results.some((r) => r.document_changes === null)
                    ? "고마워요. 정리가 끝나면 인수인계서에 적어 둘게요."
                    : "고마워요. 답해 주신 내용은 인수인계서에 있어요."}
        </b>
        {addedTexts.map((text, i) => (
          <blockquote key={i}>{text}</blockquote>
        ))}
        <div className="row">
          {nextId ? (
            <button type="button" className="btn primary small" onClick={() => onActivate(nextId)}>
              다음 질문으로
            </button>
          ) : (
            <span className="sub">오늘 여쭤볼 건 다 끝났어요.</span>
          )}
          {!notApplicable && (
            <Link className="btn line small" to={docUrl}>
              인수인계서에서 보기
            </Link>
          )}
          <button type="button" className="btn soft small" onClick={() => onActivate(null)}>
            접기
          </button>
        </div>
      </div>
    );
  } else if (state.kind === "sending" || state.kind === "skipping") {
    ctl = (
      <div className="typing" role="status" aria-label="정리하는 중">
        <i />
        <i />
        <i />
        <span>{state.kind === "skipping" ? "적어 두고 있어요" : "말씀하신 걸 적고 있어요"}</span>
      </div>
    );
  } else if (state.kind === "recording") {
    ctl = (
      <div className="ctl">
        <RecordTimer />
        <div className="wave" aria-hidden>
          {WAVE.map((h, i) => (
            <span key={i} style={{ "--i": i, "--h": h } as CSSProperties} />
          ))}
        </div>
        <p className="live" aria-live="polite">
          {deviceText ? `“${deviceText}”` : ""}
        </p>
        <button type="button" className="mic rec" aria-label="다 말했어요" onClick={() => void stopRecording()}>
          <StopIcon />
        </button>
        <span className="mic-cap">다 말했어요</span>
        <span className="sub">천천히 말씀하셔도 돼요. 시간 제한은 없어요.</span>
      </div>
    );
  } else if (state.kind === "typing" && currentTurn) {
    ctl = (
      <form
        className="typebox"
        onSubmit={(e) => {
          e.preventDefault();
          sendTextAnswer();
        }}
      >
        <label className="vh" htmlFor={`typed-${question.id}`}>
          글로 답하기
        </label>
        <textarea
          id={`typed-${question.id}`}
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          placeholder="생각나시는 대로 적어 주세요."
          autoFocus
        />
        <div className="row end">
          <button type="button" className="btn soft small" onClick={() => setState({ kind: "idle" })}>
            취소
          </button>
          <button type="submit" className="btn primary small" disabled={!textDraft.trim()}>
            이렇게 답할게요
          </button>
        </div>
      </form>
    );
  } else if (currentTurn) {
    ctl = (
      <div className="ctl">
        <button type="button" className="mic" aria-label="말로 답하기" onClick={() => void startRecording()}>
          <MicIcon />
        </button>
        <span className="mic-cap">{startedThread ? "이어서 말씀해 주세요" : "편하게 말씀해 주세요"}</span>
        <div className="minor">
          <button type="button" onClick={() => setState({ kind: "typing" })}>
            글로 쓸게요
          </button>
          {/* 꼬리질문 중에는 미루지 않는다(서버는 본 질문 단위로 미룬다). */}
          {!startedThread && (
            <>
              <button type="button" onClick={() => void skip("later")}>
                내일 여쭤봐 주세요
              </button>
              <button type="button" onClick={() => void skip("not_applicable")}>
                이 업무엔 없어요
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="qcard active" id={cardId}>
      <span className="ctx">{ctx}</span>
      <span className="qlabel">
        <span>{label}</span>
        {speakTurn && <SpeakButton key={speakTurn.id} handoverId={handoverId} turn={speakTurn} />}
      </span>

      {/* 문서 짚기: 시안처럼 짚은 줄을 형광펜으로 긋고, 그 쪽 그림을 바로 아래 보여 준다. */}
      {question.anchor ? (
        <div ref={srcRef} className={srcOpen ? "qc-src open" : "qc-src"}>
          <span className="s-t">
            <span>
              <FileIcon /> {question.anchor.label} · {question.anchor.page}쪽
            </span>
            <button type="button" aria-expanded={srcOpen} onClick={() => setSrcOpen((v) => !v)}>
              {srcOpen ? "접기" : "앞뒤 문장"}
            </button>
          </span>
          {question.anchor.excerpt && (
            <p>
              <mark className="hl-doc sweep">{question.anchor.excerpt}</mark>
            </p>
          )}
          <AnchorHighlight
            handoverId={handoverId}
            anchor={{ ...question.anchor, excerpt: "" }}
            className={srcOpen ? `${s.anchor} ${s.anchorOpen}` : s.anchor}
          />
        </div>
      ) : (
        <div className="qc-src">
          <span className="s-t">{noSourceText(question)}</span>
        </div>
      )}

      <div className="thread">
        {turns.map((t, i) => {
          const nextQuote = turns[i + 1]?.quote ?? null;
          return [
            i === 0 ? (
              <p key={`${t.id}-q`} className="qc-q">
                {t.prompt}
              </p>
            ) : (
              <div key={`${t.id}-q`} className="bubble ai">
                <span className="who ai">조금만 더 여쭤볼게요</span>
                <span>{highlight(t.prompt, t.quote)}</span>
              </div>
            ),
            t.answered && t.transcript ? (
              <div key={`${t.id}-a`} className="bubble me">
                <span className="who">{ownerName ? `${ownerName} 님` : "답하신 말"}</span>
                <span>{highlight(t.transcript, nextQuote)}</span>
              </div>
            ) : null,
          ];
        })}
        {!isDone && added.length > 0 && (
          <Link to={docUrl} className="link" style={{ justifySelf: "start", fontSize: 13 }}>
            인수인계서에 {added.length}문장 늘었어요 ›
          </Link>
        )}
      </div>

      {errorMsg && (
        <div className="row" role="alert">
          <p className="err">{errorMsg}</p>
          {canRetryBlob && (
            <button type="button" className="btn line small" onClick={retryWithSameBlob}>
              다시 보내기
            </button>
          )}
        </div>
      )}

      {ctl}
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
    return <span className="sub">소리 없이 글로 진행해요</span>;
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
      <button type="button" className="speak" onClick={toggle} aria-pressed={playing}>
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
    <div className="rec-st">
      듣고 있어요 · {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
    </div>
  );
}

// ── 헬퍼 ──────────────────────────────────────────────────────

const WAVE = Array.from({ length: 28 }, (_, i) => (0.3 + Math.abs(Math.sin(i * 1.7)) * 0.7).toFixed(2));

/** 시안 TYPE_SEC·SECS: 질문 종류가 채우는 인수인계서 칸. 다시 묻기·후임자 질문은 칸이 정해져 있지 않다. */
const SECTION_OF_KIND: Partial<Record<HandoverQuestion["kind"], string>> = {
  practice: "일의 순서",
  exception: "애매할 때 판단 기준",
  people: "같이 일하는 사람",
  schedule: "꼭 챙길 일정",
  mistake: "자주 하는 실수",
};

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
      <mark className="hl-me">{quote}</mark>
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

// ── 작은 그림(시안 I.mic·stop·sound·file) ──────────────────────

function Svg({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  return (
    <svg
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
  <Svg>
    <rect x="9" y="3" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Svg>
);
const StopIcon = () => (
  <Svg fill>
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </Svg>
);
const SoundIcon = () => (
  <Svg>
    <path d="M4 9v6h4l5 4V5L8 9z" />
    <path d="M16 9a4 4 0 0 1 0 6" />
  </Svg>
);
const FileIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4" />
  </svg>
);
