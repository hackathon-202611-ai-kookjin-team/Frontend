import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import type {
  HandoverAskBasis,
  HandoverAskResult,
  HandoverAsked,
  HandoverSectionKey,
  HandoverSuccessorSentence,
} from "@/domain/types";
import { NvButton } from "@/shared/ui/NvButton";
import { NvChip } from "@/shared/ui/NvChip";
import { NvSeal } from "@/shared/ui/NvSeal";
import { cx } from "@/shared/lib/cx";
import { HwpxDownloadButton } from "../HwpxDownloadButton";
import s from "./successor.module.css";

const SECTIONS: { key: HandoverSectionKey; label: string }[] = [
  { key: "procedure", label: "절차" },
  { key: "exceptions", label: "예외와 판단 기준" },
  { key: "people", label: "협의할 사람" },
  { key: "schedule", label: "연간 일정" },
  { key: "mistakes", label: "자주 하는 실수" },
];
const SECTION_LABEL = Object.fromEntries(SECTIONS.map((x) => [x.key, x.label])) as Record<string, string>;

/** 이번 방문(탭)에서 봉투를 이미 열었는지. 저장소를 못 쓰면 매번 봉투부터 보여 준다. */
const envKey = (id: string) => `nv.successor.envelopeOpened.${id}`;
function readEnvelopeOpened(id: string): boolean {
  try { return sessionStorage.getItem(envKey(id)) === "1"; } catch { return false; }
}
function saveEnvelopeOpened(id: string) {
  try { sessionStorage.setItem(envKey(id), "1"); } catch { /* 저장 못 해도 화면은 열린다 */ }
}
const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function fmtDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
function mmss(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

type LogEntry =
  | { id: number; q: string; state: "wait" }
  | { id: number; q: string; state: "error"; message: string }
  | { id: number; q: string; state: "done"; result: HandoverAskResult };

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
  const inputRef = useRef<HTMLInputElement>(null);
  const logEndRef = useRef<HTMLDivElement>(null);
  const mineRef = useRef<HTMLElement>(null);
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
    logEndRef.current?.scrollIntoView?.({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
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
  const approvedOn = fmtDate(sheetData?.approved_at);

  if (sheet.isLoading) {
    return (
      <div className={s.page}>
        <div className={s.skeleton} aria-busy="true"><i /><i /><small>인수인계서를 불러오고 있어요…</small></div>
      </div>
    );
  }

  if (notApprovedYet) {
    return (
      <div className={s.page}>
        <section className={cx(s.card, s.gate)}>
          <h2>아직 전임자가 정리하고 있어요</h2>
          <p>전임자가 인수인계서를 확인하고 넘겨 주면 여기서 볼 수 있어요. 넘겨받으면 바로 읽고 물어볼 수 있어요.</p>
          <NvButton onClick={() => void sheet.refetch()} disabled={sheet.isFetching}>
            {sheet.isFetching ? "확인하고 있어요…" : "넘겨줬는지 다시 볼게요"}
          </NvButton>
        </section>
      </div>
    );
  }

  if (sheet.isError || !sheetData) {
    return (
      <div className={s.page}>
        <section className={cx(s.card, s.gate)}>
          <h2>인수인계서를 불러오지 못했어요</h2>
          <p className={s.err}>{sheet.isError ? handoverErrorMessage(sheet.error) : "잠시 뒤 다시 시도해 주세요."}</p>
          <NvButton onClick={() => void sheet.refetch()}>다시 불러올게요</NvButton>
        </section>
      </div>
    );
  }

  if (envelope !== "open") {
    return (
      <div className={s.envStage}>
        <div className={cx(s.env, envelope === "opening" && s.envOpen)} aria-hidden="true">
          <div className={s.envBack} />
          <div className={s.letter}>
            <b>인수인계서</b>
            <span className={s.sub}>{sheetData.tasks.map((t) => t.name).slice(0, 2).join(" · ")}</span>
            <i /><i style={{ width: "80%" }} /><i style={{ width: "90%" }} />
          </div>
          <div className={s.envFront} />
          <div className={s.flap} />
          <div className={s.envSeal}>확인</div>
        </div>
        <div>
          <h2 className={s.envTitle}>전임자가 인수인계서를 넘겨줬어요</h2>
          <p className={s.envSub}>
            {approvedOn ? `${approvedOn}에 직접 확인하고 도장을 찍었어요` : "전임자가 직접 확인하고 도장을 찍었어요"}
          </p>
        </div>
        <NvButton size="lg" onClick={openEnvelope} disabled={envelope === "opening"}>
          열어 볼게요
        </NvButton>
      </div>
    );
  }

  const allSentences = sheetData.tasks.flatMap((t) =>
    SECTIONS.flatMap(({ key }) => t.sections[key].map((sent) => ({ sent, task: t, section: key }))),
  );
  const findSentence = (id: string) => allSentences.find((x) => x.sent.id === id);

  return (
    <div className={cx(s.page, s.wide)}>
      <header className={s.ph}>
        <div>
          <h1>인수인계서</h1>
          <p>
            {approvedOn ? `전임자가 ${approvedOn}에 넘겨줬어요` : "전임자가 넘겨줬어요"} · 문장을 누르면 원래 말씀과 녹음이 나와요
          </p>
        </div>
        <div className={s.phAct}>
          <HwpxDownloadButton handoverId={handoverId} role="successor" visible />
        </div>
      </header>

      <div className={s.succ}>
        <div className={s.docCol}>
          {sheetData.tasks.length > 1 && (
            <nav className={s.chips} aria-label="업무로 이동">
              {sheetData.tasks.map((t, i) => (
                <button
                  key={t.task_id}
                  type="button"
                  onClick={() =>
                    document.getElementById(`succ-task-${t.task_id}`)?.scrollIntoView?.({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" })
                  }
                >
                  {i + 1}. {t.name}
                </button>
              ))}
            </nav>
          )}

          <article className={s.doc} aria-label="인수인계서 (읽기 전용)">
            <header className={s.docHead}>
              <div>
                <p className={s.eyebrow}>읽기 전용 · 후임자용</p>
                <h2>인수인계서</h2>
                <p className={s.meta}>
                  전임자 → 후임자 · 업무 {sheetData.tasks.length}개 · 문장 {allSentences.length}개
                </p>
              </div>
              <NvSeal name="전임자" />
            </header>

            {sheetData.tasks.map((task, ti) => {
              const empty = SECTIONS.filter(({ key }) => task.sections[key].length === 0).length;
              return (
                <section key={task.task_id} id={`succ-task-${task.task_id}`} className={s.task}>
                  <div className={s.taskH}>
                    <h3>{ti + 1}. {task.name}</h3>
                    <span>{task.progress}% · {empty ? `비어 있는 칸 ${empty}` : "다 채워졌어요"}</span>
                  </div>
                  {SECTIONS.map(({ key, label }) => {
                    const sentences = task.sections[key];
                    return (
                      <div key={key} className={s.sec}>
                        <h4>{label}</h4>
                        {sentences.length === 0 ? (
                          <div className={s.empty}><span>전임자가 아직 채우지 않은 칸이에요. 궁금하면 물어보세요.</span></div>
                        ) : (
                          sentences.map((sent) => (
                            <SentenceRow
                              key={sent.id}
                              sent={sent}
                              open={openSentence === sent.id}
                              flashKey={flash?.id === sent.id ? flash.n : 0}
                              onToggle={() => setOpenSentence((cur) => (cur === sent.id ? null : sent.id))}
                              audioSrc={(answerId) =>
                                api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${answerId}/audio`, "successor")
                              }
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

        <aside className={s.ask} aria-label="물어보기">
          <div>
            <h2>궁금한 건 물어보세요</h2>
            <p className={s.sub}>인수인계서에 적힌 내용으로만 답해요. 없으면 전임자에게 대신 물어볼게요.</p>
          </div>

          {log.length > 0 && (
            <div className={s.askLog} aria-live="polite">
              {log.map((e) => (
                <AskEntry
                  key={e.id}
                  entry={e}
                  findSentence={findSentence}
                  onCite={showSentence}
                  audioSrc={(answerId) =>
                    api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${answerId}/audio`, "successor")
                  }
                  onShowMine={() => mineRef.current?.scrollIntoView?.({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" })}
                />
              ))}
              <div ref={logEndRef} />
            </div>
          )}

          <form className={s.askf} onSubmit={handleSubmit}>
            <label className={s.vh} htmlFor="succ-ask-input">질문</label>
            <input
              ref={inputRef}
              id="succ-ask-input"
              className={s.txt}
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

          <MineSection
            ref={mineRef}
            items={askedItems}
            loading={asked.isLoading}
            error={asked.isError ? handoverErrorMessage(asked.error) : null}
            disabled={ask.isPending}
            onReask={(q) => handleAsk(q)}
          />
        </aside>
      </div>
    </div>
  );
}

/* ── 문장 한 줄(읽기 전용) + 원래 말씀 ── */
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
  return (
    <div
      ref={refCb}
      data-sid={sent.id}
      className={cx(s.sentWrap, open && s.open)}
    >
      <button
        type="button"
        key={flashKey}
        className={cx(s.sent, sent.raw && s.raw, flashKey > 0 && s.flash)}
        aria-expanded={open}
        aria-controls={open ? evId : undefined}
        onClick={onToggle}
      >
        <span className={s.t}>{sent.text}</span>
        <span className={s.tags}>
          {sent.changed_after_approval && <NvChip variant="after">넘긴 뒤 바뀜</NvChip>}
          {sent.edited && <NvChip variant="gray">전임자 수정</NvChip>}
          {sent.raw && <NvChip variant="gray">말씀 그대로</NvChip>}
          <span className={s.evIc}>원래 말씀 <ChevIcon /></span>
        </span>
      </button>
      {open && (
        <div className={s.ev} id={evId}>
          {sent.basis.length === 0 ? (
            <p className={s.note}>이 문장에 연결된 말씀을 찾지 못했어요.</p>
          ) : (
            sent.basis.map((b) => (
              <div key={b.answer_id} className={s.evItem}>
                <div className={s.evRow}>
                  <span className={s.who}>전임자가 하신 말씀</span>
                  <p>{b.quote}</p>
                </div>
                {b.start_ms !== null && (
                  <ClipPlayer src={audioSrc(b.answer_id)} startMs={b.start_ms} endMs={b.end_ms} variant="track" />
                )}
              </div>
            ))
          )}
          {sent.changed_after_approval && <p className={s.note}>전임자가 넘긴 뒤에 새로 적거나 고친 문장이에요.</p>}
          <p className={s.note}>{note}</p>
        </div>
      )}
    </div>
  );
}

/* ── 물어본 것 한 건 ── */
function AskEntry({
  entry,
  findSentence,
  onCite,
  audioSrc,
  onShowMine,
}: {
  entry: LogEntry;
  findSentence: (id: string) => { sent: HandoverSuccessorSentence; task: { name: string }; section: HandoverSectionKey } | undefined;
  onCite: (sentenceId: string) => void;
  audioSrc: (answerId: string) => string;
  onShowMine: () => void;
}) {
  return (
    <>
      <div className={s.q}>{entry.q}</div>
      {entry.state === "wait" && (
        <div className={s.typing}><i /><i /><i /><span>인수인계서를 찾아보고 있어요</span></div>
      )}
      {entry.state === "error" && (
        <div className={s.a}><b className={s.err}>답을 받지 못했어요</b><span>{entry.message} 질문은 입력 칸에 다시 넣어 뒀어요.</span></div>
      )}
      {entry.state === "done" && entry.result.status === "answered" && (
        <div className={s.a}>
          <p className={s.answerText}>{entry.result.answer}</p>
          {entry.result.sentences.length > 0 && (
            <>
              <span className={s.sub}>인수인계서에 이렇게 적혀 있어요</span>
              {entry.result.sentences.map((id) => {
                const found = findSentence(id);
                return found ? <blockquote key={id}>{found.sent.text}</blockquote> : null;
              })}
              <div className={s.cites}>
                {entry.result.sentences.map((id, i) => {
                  const found = findSentence(id);
                  const label = found
                    ? `${found.task.name} › ${SECTION_LABEL[found.section] ?? found.section}에서 보기`
                    : `근거 문장 ${i + 1} 보기`;
                  return (
                    <button key={id} type="button" onClick={() => onCite(id)}>{label}</button>
                  );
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
        <div className={s.a}>
          <b>인수인계서엔 아직 이 내용이 없어요</b>
          <span>지어내지 않고, 전임자에게 대신 물어봤어요. 전임자가 답하면 인수인계서에 들어가요.</span>
          <button type="button" className={s.linkBtn} onClick={onShowMine}>전임자에게 물어본 것 보기 ›</button>
        </div>
      )}
    </>
  );
}

function VoiceCard({ basis, src }: { basis: HandoverAskBasis; src: string }) {
  return (
    <div className={s.vcard}>
      <ClipPlayer src={src} startMs={basis.start_ms ?? 0} endMs={basis.end_ms} variant="card" quote={basis.quote} />
    </div>
  );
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
  const label = playing ? "녹음 멈추기" : "녹음 듣기";

  return (
    <div className={variant === "track" ? s.player : s.vcardInner}>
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
      <button type="button" className={s.play} onClick={toggle} aria-label={label} disabled={failed}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className={s.trk}>
        {variant === "card" && (
          <b>전임자 목소리로 듣기{dur !== null ? ` · ${mmss(dur)}` : ""}</b>
        )}
        {variant === "card" && quote && <span className={s.quote}>"{quote}"</span>}
        <div className={s.rail}><i style={{ width: `${pct}%` }} /></div>
        {variant === "track" && (
          <small>{failed ? "녹음을 불러오지 못했어요" : `녹음 ${mmss(pos)}${dur !== null ? ` / ${mmss(dur)}` : ""}`}</small>
        )}
        {variant === "card" && failed && <small>녹음을 불러오지 못했어요</small>}
      </div>
    </div>
  );
}

/* ── 전임자에게 물어본 것 ── */
function MineSection({
  ref,
  items,
  loading,
  error,
  disabled,
  onReask,
}: {
  ref: Ref<HTMLElement>;
  items: HandoverAsked[];
  loading: boolean;
  error: string | null;
  disabled: boolean;
  onReask: (q: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const LIMIT = 3;
  const shown = showAll ? items : items.slice(0, LIMIT);
  return (
    <section ref={ref} className={s.mine} aria-labelledby="succ-mine-h">
      <h3 id="succ-mine-h">전임자에게 물어본 것{items.length ? ` ${items.length}개` : ""}</h3>
      {loading ? (
        <p className={s.sub}>불러오는 중…</p>
      ) : error ? (
        <p className={s.err}>{error}</p>
      ) : items.length === 0 ? (
        <div className={s.mineEmpty}>
          <b>아직 물어본 게 없어요</b>
          <p>인수인계서에 없는 걸 물으면 전임자에게 대신 물어보고 여기에 모아 둘게요.</p>
        </div>
      ) : (
        <ul>
          {shown.map((item) => (
            <li key={item.question_id}>
              <span className={s.ctx}>{fmtDate(item.asked_at) ?? ""}</span>
              <b>{item.question}</b>
              {item.status === "answered" ? (
                <div className={s.mineRow}>
                  <NvChip variant="pri">답이 왔어요</NvChip>
                  <NvButton variant="line" size="sm" disabled={disabled} onClick={() => onReask(item.question)}>
                    다시 물어보기
                  </NvButton>
                </div>
              ) : (
                <div className={s.mineRow}>
                  <NvChip variant="gray">답을 기다리고 있어요</NvChip>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > LIMIT && (
        <button type="button" className={s.linkBtn} onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          {showAll ? "접을게요" : `${items.length - LIMIT}개 더 보기`}
        </button>
      )}
    </section>
  );
}

/* ── 작은 아이콘 ── */
const SendIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const ChevIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const PlayIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
);
const PauseIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
);
