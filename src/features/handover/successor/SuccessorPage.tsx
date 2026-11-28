// 후임자 · 인수인계서 (시안 vSucc). 시안 마크업·클래스를 그대로 옮기고 데이터는 후임자 API에서 받는다.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import type { HandoverAskBasis, HandoverAskResult, HandoverAsked, HandoverSectionKey, HandoverSuccessorSentence } from "@/domain/types";
import { HwpxDownloadButton } from "../HwpxDownloadButton";
import { ChevIcon, fmtD, mmss, PauseIcon, PlayIcon, reducedMotion, SECTION_LABEL, SECTIONS, SendIcon } from "./succShared";

/** 이번 방문(탭)에서 봉투를 이미 열었는지. 저장소를 못 쓰면 매번 봉투부터 보여 준다. */
const envKey = (id: string) => `nv.successor.envelopeOpened.${id}`;
function readEnvelopeOpened(id: string): boolean {
  try { return sessionStorage.getItem(envKey(id)) === "1"; } catch { return false; }
}
function saveEnvelopeOpened(id: string) {
  try { sessionStorage.setItem(envKey(id), "1"); } catch { /* 저장 못 해도 화면은 열린다 */ }
}

type LogEntry =
  | { id: number; q: string; state: "wait" }
  | { id: number; q: string; state: "error"; message: string }
  | { id: number; q: string; state: "done"; result: HandoverAskResult };

type FoundSentence = { sent: HandoverSuccessorSentence; task: { name: string }; section: HandoverSectionKey };

interface Props {
  handoverId: string;
}

export function SuccessorPage({ handoverId }: Props) {
  const api = useApi();
  const qc = useQueryClient();
  const [question, setQuestion] = useState("");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [openSentence, setOpenSentence] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const [envelope, setEnvelope] = useState<"closed" | "opening" | "open">(() =>
    readEnvelopeOpened(handoverId) ? "open" : "closed",
  );
  const logEndRef = useRef<HTMLDivElement>(null);
  const sentenceRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const nextId = useRef(1);

  const sheet = useQuery({
    queryKey: ["handover", handoverId, "successor"],
    queryFn: () => api.getSuccessorSheet(handoverId),
    retry: (_count, e) => !(e instanceof ApiError && e.status === 409),
  });

  const asked = useQuery({
    queryKey: ["handover", handoverId, "asked"],
    queryFn: () => api.getSuccessorAsked(handoverId),
  });

  const ask = useMutation({
    mutationFn: (q: string) => api.askSuccessor(handoverId, q),
  });

  useEffect(() => {
    if (log.length) logEndRef.current?.scrollIntoView?.({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [log]);

  const handleAsk = (raw: string) => {
    const q = raw.trim();
    if (!q || ask.isPending) return;
    const id = nextId.current++;
    setLog((l) => [...l, { id, q, state: "wait" }]);
    setQuestion("");
    ask.mutate(q, {
      onSuccess(result) {
        setLog((l) => l.map((e) => (e.id === id ? { id, q, state: "done", result } : e)));
        void qc.invalidateQueries({ queryKey: ["handover", handoverId, "asked"] });
      },
      onError(err) {
        setLog((l) => l.map((e) => (e.id === id ? { id, q, state: "error", message: handoverErrorMessage(err) } : e)));
        setQuestion(q);
      },
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleAsk(question);
  };

  const showSentence = (sentenceId: string) => {
    setOpenSentence(null);
    setFlash((f) => ({ id: sentenceId, n: (f?.n ?? 0) + 1 }));
    requestAnimationFrame(() => {
      sentenceRefs.current
        .get(sentenceId)
        ?.scrollIntoView?.({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
    });
  };

  const openEnvelope = () => {
    saveEnvelopeOpened(handoverId);
    if (reducedMotion()) { setEnvelope("open"); return; }
    setEnvelope("opening");
    window.setTimeout(() => setEnvelope("open"), 1400);
  };

  const sheetData = sheet.data;
  const notApprovedYet = sheet.isError && sheet.error instanceof ApiError && sheet.error.code === "NOT_APPROVED_YET";
  const askedItems = asked.data ?? [];
  const approvedOn = fmtD(sheetData?.approved_at);
  const audioSrc = (answerId: string) =>
    api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${answerId}/audio`, "successor");

  if (sheet.isLoading) {
    return (
      <div className="page">
        <div className="skeleton" aria-busy="true"><i /><i /><small>인수인계서를 불러오고 있어요…</small></div>
      </div>
    );
  }

  if (notApprovedYet) {
    return (
      <div className="page">
        <div className="card gate">
          <h2 style={{ fontSize: 22 }}>아직 전임자가 정리하고 계세요</h2>
          <p style={{ color: "var(--ink-2)" }}>
            전임자가 인수인계서를 넘겨 주시면 여기서 볼 수 있어요. 넘겨받으면 바로 읽고 물어볼 수 있어요.
          </p>
          <button type="button" className="btn primary" onClick={() => void sheet.refetch()} disabled={sheet.isFetching}>
            {sheet.isFetching ? "확인하고 있어요…" : "넘겨줬는지 다시 볼게요"}
          </button>
        </div>
      </div>
    );
  }

  if (sheet.isError || !sheetData) {
    return (
      <div className="page">
        <div className="card gate">
          <h2 style={{ fontSize: 22 }}>인수인계서를 불러오지 못했어요</h2>
          <p className="err">{sheet.isError ? handoverErrorMessage(sheet.error) : "잠시 뒤 다시 시도해 주세요."}</p>
          <button type="button" className="btn primary" onClick={() => void sheet.refetch()}>다시 불러올게요</button>
        </div>
      </div>
    );
  }

  if (envelope !== "open") {
    return (
      <div className="env-stage">
        <div className={envelope === "opening" ? "env open" : "env"} aria-hidden="true">
          <div className="env-back" />
          <div className="letter">
            <b>인수인계서</b>
            <span className="sub">{[sheetData.tasks[0]?.name, "전임자"].filter(Boolean).join(" · ")}</span>
            <i /><i style={{ width: "80%" }} /><i style={{ width: "90%" }} />
          </div>
          <div className="env-front" />
          <div className="flap" />
          <div className="env-seal">확인</div>
        </div>
        <div>
          <h2 style={{ fontSize: 22, letterSpacing: "-0.03em" }}>전임자가 인수인계서를 넘겨줬어요</h2>
          <p className="sub" style={{ fontSize: 14 }}>
            {approvedOn ? `${approvedOn}에 직접 확인하고 도장을 찍었어요` : "직접 확인하고 도장을 찍었어요"}
          </p>
        </div>
        <button type="button" className="btn primary big" onClick={openEnvelope} disabled={envelope === "opening"}>
          열어 볼게요
        </button>
      </div>
    );
  }

  const allSentences: FoundSentence[] = sheetData.tasks.flatMap((t) =>
    SECTIONS.flatMap(({ key }) => t.sections[key].map((sent) => ({ sent, task: t, section: key }))),
  );
  const findSentence = (id: string) => allSentences.find((x) => x.sent.id === id);
  const askedById = new Map(askedItems.map((a) => [a.question_id, a]));
  const sugs = sheetData.tasks.slice(0, 3).map((t) => `${t.name} 일은 어떤 순서로 해요?`);

  return (
    <div className="page wide">
      <div className="ph">
        <div>
          <h1>인수인계서</h1>
          <p>{approvedOn ? `전임자가 ${approvedOn}에 넘겨줬어요` : "전임자가 넘겨줬어요"} · 문장을 누르면 원래 말씀과 녹음이 나와요</p>
        </div>
        <div className="ph-act">
          <HwpxDownloadButton handoverId={handoverId} role="successor" visible />
        </div>
      </div>

      <div className="succ">
        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <div className="chips" aria-label="업무로 이동">
            {sheetData.tasks.map((t, i) => (
              <button
                key={t.task_id}
                type="button"
                onClick={() =>
                  document.getElementById(`task-${t.task_id}`)?.scrollIntoView?.({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" })
                }
              >
                {i + 1}. {t.name}
              </button>
            ))}
          </div>

          <article className="doc" aria-label="인수인계서 (읽기 전용)">
            <header className="doc-head">
              <div>
                <p className="eyebrow">읽기 전용 · 후임자용</p>
                <h2>인수인계서</h2>
                <p className="meta">전임자 → 후임자 · 업무 {sheetData.tasks.length}개 · 문장 {allSentences.length}개</p>
              </div>
              <div className="seal" role="img" aria-label="전임자 확인">전임자<br />확인</div>
            </header>

            {sheetData.tasks.map((task, ti) => {
              const empty = SECTIONS.filter(({ key }) => task.sections[key].length === 0).length;
              return (
                <section key={task.task_id} className="task" id={`task-${task.task_id}`}>
                  <div className="task-h">
                    <h3>{ti + 1}. {task.name}</h3>
                    <span>{task.progress}% · {empty ? `비어 있는 칸 ${empty}` : "다 채워졌어요"}</span>
                  </div>
                  {SECTIONS.map(({ key, label }) => {
                    const sentences = task.sections[key];
                    return (
                      <div key={key} className="sec">
                        <h4>{label}</h4>
                        {sentences.length === 0 ? (
                          <div className="empty"><span>전임자가 아직 채우지 않은 칸이에요. 궁금하면 물어보세요.</span></div>
                        ) : (
                          sentences.map((sent) => (
                            <SentenceRow
                              key={sent.id}
                              sent={sent}
                              open={openSentence === sent.id}
                              flashKey={flash?.id === sent.id ? flash.n : 0}
                              onToggle={() => setOpenSentence((cur) => (cur === sent.id ? null : sent.id))}
                              audioSrc={audioSrc}
                              refCb={(el) => {
                                if (el) sentenceRefs.current.set(sent.id, el);
                                else sentenceRefs.current.delete(sent.id);
                              }}
                            />
                          ))
                        )}
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </article>
        </div>

        <aside className="ask" aria-label="물어보기">
          <div>
            <h2>궁금한 건 물어보세요</h2>
            <p className="sub" style={{ marginTop: 2 }}>인수인계서에 적힌 내용으로만 답해요. 없으면 전임자에게 대신 여쭤볼게요.</p>
          </div>
          <div className="ask-log" aria-live="polite">
            {log.map((e) => (
              <AskEntry
                key={e.id}
                entry={e}
                asked={e.state === "done" && e.result.forwarded_question_id ? askedById.get(e.result.forwarded_question_id) : undefined}
                findSentence={findSentence}
                onCite={showSentence}
                onReask={handleAsk}
                busy={ask.isPending}
                audioSrc={audioSrc}
              />
            ))}
            <div ref={logEndRef} hidden />
          </div>
          {sugs.length > 0 && (
            <div className="sugs">
              {sugs.map((q) => (
                <button key={q} type="button" onClick={() => handleAsk(q)} disabled={ask.isPending}>{q}</button>
              ))}
            </div>
          )}
          <form className="askf" onSubmit={handleSubmit}>
            <label className="vh" htmlFor="askIn">질문</label>
            <input
              id="askIn"
              className="txt"
              size={1}
              placeholder="예) 현장조사는 누구랑 같이 나가요?"
              autoComplete="off"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={ask.isPending}
            />
            <button type="submit" aria-label="물어보기" disabled={ask.isPending || !question.trim()}>
              <SendIcon />
            </button>
          </form>
          {askedItems.length > 0 && (
            <Link className="link" to={`/handover/${handoverId}/successor/asked`}>
              전임자에게 여쭤본 것 {askedItems.length}개 보기 ›
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}

/* ── 문장 한 줄(읽기 전용) + 원래 말씀 — 시안 sentRow·evidence(read) ── */
function SentenceRow({
  sent,
  open,
  flashKey,
  onToggle,
  audioSrc,
  refCb,
}: {
  sent: HandoverSuccessorSentence;
  open: boolean;
  flashKey: number;
  onToggle: () => void;
  audioSrc: (answerId: string) => string;
  refCb: (el: HTMLDivElement | null) => void;
}) {
  const evId = `succ-ev-${sent.id}`;
  const note = sent.edited
    ? "전임자가 직접 고친 문장이에요. 원래 말씀과의 연결은 그대로 남겨 뒀어요."
    : sent.raw
      ? "정리하지 않고 말씀하신 그대로 적어 뒀어요."
      : "이 말씀에서만 옮겨 적었어요. 말씀에 없는 숫자나 부서 이름은 넣지 않아요.";
  const cls = ["sent-wrap", open && "open", flashKey > 0 && "flash"].filter(Boolean).join(" ");
  return (
    // key가 바뀌면 다시 그려서 깜빡임(flash)을 처음부터 다시 튼다
    <div key={flashKey} ref={refCb} data-sid={sent.id} className={cls}>
      <button
        type="button"
        className={sent.raw ? "sent raw" : "sent"}
        aria-expanded={open}
        aria-controls={open ? evId : undefined}
        onClick={onToggle}
      >
        <span className="t">{sent.text}</span>
        <span className="tags">
          {sent.edited && <span className="chip gray">직접 고치셨어요</span>}
          {sent.raw && <span className="chip gray">말씀 그대로</span>}
          {sent.changed_after_approval && <span className="chip after">넘긴 뒤 바뀜</span>}
          <span className="ev-ic">원래 말씀 <ChevIcon /></span>
        </span>
      </button>
      {open && (
        <div className="ev" id={evId}>
          {sent.basis.length === 0 ? (
            <p className="note">이 문장에 연결된 말씀을 찾지 못했어요.</p>
          ) : (
            sent.basis.map((b) => (
              <div key={b.answer_id} style={{ display: "grid", gap: 10 }}>
                <div className="ev-row">
                  <span className="who">전임자가 하신 말씀</span>
                  <p>{b.quote}</p>
                </div>
                {b.start_ms !== null && (
                  <ClipPlayer src={audioSrc(b.answer_id)} startMs={b.start_ms} endMs={b.end_ms} variant="track" />
                )}
              </div>
            ))
          )}
          <p className="note">{note}</p>
        </div>
      )}
    </div>
  );
}

/* ── 물어본 것 한 건 — 시안 askEntry ── */
function AskEntry({
  entry,
  asked,
  findSentence,
  onCite,
  onReask,
  busy,
  audioSrc,
}: {
  entry: LogEntry;
  asked: HandoverAsked | undefined;
  findSentence: (id: string) => FoundSentence | undefined;
  onCite: (sentenceId: string) => void;
  onReask: (q: string) => void;
  busy: boolean;
  audioSrc: (answerId: string) => string;
}) {
  return (
    <>
      <div className="q">{entry.q}</div>
      {entry.state === "wait" && (
        <div className="typing"><i /><i /><i /><span>인수인계서를 찾아보고 있어요</span></div>
      )}
      {entry.state === "error" && (
        <div className="a"><b className="err">답을 받지 못했어요</b><span>{entry.message} 질문은 입력 칸에 다시 넣어 뒀어요.</span></div>
      )}
      {entry.state === "done" && entry.result.status === "answered" && (
        <div className="a">
          <span>{entry.result.answer}</span>
          {entry.result.sentences.length > 0 && (
            <>
              <span className="sub">인수인계서에 이렇게 적혀 있어요</span>
              {entry.result.sentences.map((id) => {
                const found = findSentence(id);
                return found ? <blockquote key={id}>{found.sent.text}</blockquote> : null;
              })}
              <div className="cites">
                {entry.result.sentences.map((id, i) => {
                  const found = findSentence(id);
                  const label = found
                    ? `${found.task.name.split("·")[0]} › ${SECTION_LABEL[found.section] ?? found.section}에서 보기`
                    : `근거 문장 ${i + 1} 보기`;
                  return <button key={id} type="button" onClick={() => onCite(id)}>{label}</button>;
                })}
              </div>
            </>
          )}
          {entry.result.basis.filter((b) => b.start_ms !== null).map((b) => (
            <VoiceCard key={b.answer_id} basis={b} src={audioSrc(b.answer_id)} />
          ))}
        </div>
      )}
      {entry.state === "done" && entry.result.status === "forwarded" && (
        asked?.status === "answered" ? (
          <div className="a got">
            <b style={{ color: "var(--pri-ink)" }}>전임자가 답해 주셨어요</b>
            <span className="sub">인수인계서에도 적어 뒀어요. 다시 물어보면 답을 찾아 드려요.</span>
            <button type="button" className="btn line small" style={{ justifySelf: "start" }} disabled={busy} onClick={() => onReask(entry.q)}>
              다시 물어보기
            </button>
          </div>
        ) : (
          <div className="a">
            <b>인수인계서엔 아직 이 내용이 없어요</b>
            <span>지어내지 않고, 전임자에게 대신 여쭤봤어요. 답이 오면 '내가 물어본 것'에서 알려 드릴게요.</span>
          </div>
        )
      )}
    </>
  );
}

function VoiceCard({ basis, src }: { basis: HandoverAskBasis; src: string }) {
  return <ClipPlayer src={src} startMs={basis.start_ms ?? 0} endMs={basis.end_ms} variant="card" quote={basis.quote} />;
}

/* ── 녹음 듣기: 근거가 된 구간(start_ms~end_ms)만 재생한다 ── */
function ClipPlayer({
  src,
  startMs,
  endMs,
  variant,
  quote,
}: {
  src: string;
  startMs: number;
  endMs: number | null;
  variant: "track" | "card";
  quote?: string;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [failed, setFailed] = useState(false);
  const start = startMs / 1000;
  const end = endMs !== null && endMs > startMs ? endMs / 1000 : null;
  const dur = end !== null ? end - start : null;

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (!a.paused) { a.pause(); return; }
    if (a.currentTime < start || (end !== null && a.currentTime >= end - 0.05)) a.currentTime = start;
    const p = a.play();
    if (p && typeof p.catch === "function") p.catch(() => setFailed(true));
  };

  const onTime = () => {
    const a = audioRef.current;
    if (!a) return;
    setPos(Math.max(0, a.currentTime - start));
    if (end !== null && a.currentTime >= end) { a.pause(); a.currentTime = start; setPos(dur ?? 0); }
  };

  const total = dur ?? 0;
  const pct = total > 0 ? Math.min(100, (pos / total) * 100) : 0;
  const audio = (
    <audio
      ref={audioRef}
      src={src}
      preload="none"
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
      onTimeUpdate={onTime}
      onError={() => setFailed(true)}
    />
  );
  const button = (
    <button type="button" className="play" onClick={toggle} aria-label={playing ? "녹음 멈추기" : "녹음 듣기"} disabled={failed}>
      {playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  );
  const rail = <div className="rail2"><i style={{ width: `${pct}%` }} /></div>;

  if (variant === "card") {
    return (
      <div className="vcard">
        {audio}
        {button}
        <div>
          <b>전임자 목소리로 듣기{dur !== null ? ` · ${mmss(dur)}` : ""}</b>
          {quote ? `"${quote}"` : null}
          {rail}
          {failed && <small>녹음을 불러오지 못했어요</small>}
        </div>
      </div>
    );
  }
  return (
    <div className="player">
      {audio}
      {button}
      <div className="trk">
        {rail}
        <small>{failed ? "녹음을 불러오지 못했어요" : `녹음 ${mmss(pos)}${dur !== null ? ` / ${mmss(dur)}` : ""}`}</small>
      </div>
    </div>
  );
}
