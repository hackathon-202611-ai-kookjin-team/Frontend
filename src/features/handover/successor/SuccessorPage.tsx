import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import type { HandoverAskResult, HandoverAsked, HandoverSuccessorSheet } from "@/domain/types";
import { HwpxDownloadButton } from "../HwpxDownloadButton";
import { OwnerShell } from "../OwnerNav";
import s from "./successor.module.css";

const SECTION_LABEL: Record<string, string> = {
  procedure: "절차",
  exceptions: "예외와 판단 기준",
  people: "협의할 사람",
  schedule: "연간 일정",
  mistakes: "자주 하는 실수",
};

interface Props {
  handoverId: string;
}

export function SuccessorPage({ handoverId }: Props) {
  const api = useApi();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"sheet" | "ask">("ask");
  const [question, setQuestion] = useState("");
  const [lastResult, setLastResult] = useState<HandoverAskResult | null>(null);
  const [lastQuestion, setLastQuestion] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const sentenceRefs = useRef<Map<string, HTMLLIElement>>(new Map());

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
    onSuccess(result) {
      setLastResult(result);
      setQuestion("");
      void qc.invalidateQueries({ queryKey: ["handover", handoverId, "asked"] });
    },
  });

  const handleAsk = () => {
    const q = question.trim();
    if (!q || ask.isPending) return;
    setLastQuestion(q);
    ask.mutate(q);
  };

  const handleScrollToSentence = (sentenceId: string) => {
    setTab("sheet");
    setTimeout(() => {
      const el = sentenceRefs.current.get(sentenceId);
      el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }, 50);
  };

  const sheetData = sheet.data;
  const notApprovedYet = sheet.isError && sheet.error instanceof ApiError && sheet.error.code === "NOT_APPROVED_YET";

  return (
    <OwnerShell handoverId={handoverId} role="successor" title={sheetData?.tasks[0]?.name}>
      <div className={s.page}>
        {/* 탭 헤더 */}
        <div className={s.tabBar}>
          <div className={s.tabBarLeft}>
            <HwpxDownloadButton
              handoverId={handoverId}
              role="successor"
              visible={!notApprovedYet && !!sheetData}
            />
          </div>
          <div className={s.tabBarRight}>
            <button
              className={[s.tabBtn, tab === "sheet" ? s.tabBtnActive : ""].join(" ")}
              onClick={() => setTab("sheet")}
            >
              인수인계서 읽기
            </button>
            <button
              className={[s.tabBtn, tab === "ask" ? s.tabBtnActive : ""].join(" ")}
              onClick={() => setTab("ask")}
            >
              물어보기
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className={s.body}>
          {/* 왼쪽: 인수인계서 또는 채팅 */}
          <main className={s.main}>
            {tab === "sheet" ? (
              <SheetPanel
                sheet={sheetData ?? null}
                loading={sheet.isLoading}
                notApproved={notApprovedYet}
                error={sheet.isError && !notApprovedYet ? handoverErrorMessage(sheet.error) : null}
                highlightIds={lastResult?.sentences ?? []}
                sentenceRefs={sentenceRefs.current}
              />
            ) : (
              <AskPanel
                result={lastResult}
                lastQuestion={lastQuestion}
                isPending={ask.isPending}
                error={ask.isError ? handoverErrorMessage(ask.error) : null}
                handoverId={handoverId}
                api={api}
                question={question}
                setQuestion={setQuestion}
                inputRef={inputRef}
                onAsk={handleAsk}
                onScrollToSentence={handleScrollToSentence}
              />
            )}
          </main>

          {/* 오른쪽: 반대 패널 */}
          <aside className={s.aside}>
            {tab === "sheet" ? (
              <AskPanel
                result={lastResult}
                lastQuestion={lastQuestion}
                isPending={ask.isPending}
                error={ask.isError ? handoverErrorMessage(ask.error) : null}
                handoverId={handoverId}
                api={api}
                question={question}
                setQuestion={setQuestion}
                inputRef={inputRef}
                onAsk={handleAsk}
                onScrollToSentence={handleScrollToSentence}
              />
            ) : (
              <AskedPanel
                items={asked.data ?? []}
                onReask={(q) => { setQuestion(q); setTab("ask"); }}
              />
            )}
          </aside>
        </div>
      </div>
    </OwnerShell>
  );
}

/* ── 인수인계서 패널 ── */
function SheetPanel({
  sheet,
  loading,
  notApproved,
  error,
  highlightIds,
  sentenceRefs,
}: {
  sheet: HandoverSuccessorSheet | null;
  loading: boolean;
  notApproved: boolean;
  error: string | null;
  highlightIds: string[];
  sentenceRefs: Map<string, HTMLLIElement>;
}) {
  if (loading) return <p className={s.hint}>불러오는 중…</p>;
  if (notApproved) return <p className={s.hint}>전임자가 아직 승인하지 않았어요.</p>;
  if (error) return <p className={s.error}>{error}</p>;
  if (!sheet) return null;

  return (
    <div className={s.sheetWrap}>
      {sheet.tasks.map((task) => (
        <section key={task.task_id} className={s.taskSection}>
          <h2 className={s.taskName}>{task.name}</h2>
          {(Object.entries(task.sections) as [string, typeof task.sections[keyof typeof task.sections]][])
            .filter(([, sentences]) => sentences.length > 0)
            .map(([key, sentences]) => (
              <div key={key} className={s.sectionBlock}>
                <h3 className={s.sectionLabel}>{SECTION_LABEL[key] ?? key}</h3>
                <ul className={s.sentenceList}>
                  {sentences.map((sent) => (
                    <li
                      key={sent.id}
                      ref={(el) => {
                        if (el) sentenceRefs.set(sent.id, el);
                        else sentenceRefs.delete(sent.id);
                      }}
                      className={[
                        s.sentence,
                        highlightIds.includes(sent.id) ? s.sentenceHighlight : "",
                      ].join(" ")}
                    >
                      {sent.text}
                      {sent.edited && <span className={s.badge}>전임자 수정</span>}
                      {sent.raw && <span className={s.badgeWarn}>정리 안 됨</span>}
                      {sent.changed_after_approval && <span className={s.badgeInfo}>승인 후 바뀜</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </section>
      ))}
    </div>
  );
}

/* ── 물어보기 패널 ── */
function AskPanel({
  result,
  lastQuestion,
  isPending,
  error,
  handoverId,
  api,
  question,
  setQuestion,
  inputRef,
  onAsk,
  onScrollToSentence,
}: {
  result: HandoverAskResult | null;
  lastQuestion: string;
  isPending: boolean;
  error: string | null;
  handoverId: string;
  api: ReturnType<typeof useApi>;
  question: string;
  setQuestion: (v: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onAsk: () => void;
  onScrollToSentence: (sentenceId: string) => void;
}) {
  return (
    <div className={s.askWrap}>
      <h2 className={s.askTitle}>인수인계서에 물어보기</h2>
      <p className={s.askDesc}>답은 인수인계서 문장에서만 나와요. 없으면 전임자에게 물어봐요.</p>

      <div className={s.chatArea}>
        {result && (
          <>
            {/* 질문 버블 — 후임자가 물은 질문 그대로 */}
            {lastQuestion && (
              <div className={s.bubbleQuestion}>{lastQuestion}</div>
            )}

            {result.status === "answered" ? (
              <div className={s.bubbleAnswer}>
                <p className={s.answerText}>{result.answer}</p>
                {result.sentences.length > 0 && (
                  <div className={s.basisLinks}>
                    {result.sentences.map((id, i) => (
                      <button
                        key={id}
                        type="button"
                        className={s.basisLink}
                        onClick={() => onScrollToSentence(id)}
                      >
                        근거 문장 {i + 1}
                      </button>
                    ))}
                  </div>
                )}
                {result.basis.map((b) =>
                  b.start_ms !== null ? (
                    <AudioPlayer
                      key={b.answer_id}
                      src={api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${b.answer_id}/audio`, "successor")}
                      quote={b.quote}
                    />
                  ) : null
                )}
              </div>
            ) : (
              <div className={s.bubbleForwarded}>
                <span className={s.forwardedArrow}>→</span>
                <div>
                  <strong>인수인계서에 없어서 전임자에게 물어봤어요</strong>
                  <p className={s.forwardedDesc}>지어서 답하지 않아요. 전임자가 답하면 인수인계서에 들어가고, 같은 질문을 다시 하면 답을 받을 수 있어요.</p>
                </div>
              </div>
            )}
          </>
        )}

        {isPending && <p className={s.hint}>답을 찾는 중…</p>}
        {error && <p className={s.error}>{error}</p>}
      </div>

      <div className={s.inputRow}>
        <input
          ref={inputRef}
          className={s.input}
          placeholder="예) 현장조사는 누구랑 같이 나가요?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") onAsk(); }}
          disabled={isPending}
        />
        <button className={s.sendBtn} onClick={onAsk} disabled={isPending || !question.trim()}>
          →
        </button>
      </div>
    </div>
  );
}

/* ── 오디오 플레이어 ── */
function AudioPlayer({ src, quote }: { src: string; quote: string }) {
  return (
    <div className={s.audioPlayer}>
      <audio controls src={src} className={s.audio} />
      <span className={s.audioQuote}>"{quote}"</span>
    </div>
  );
}

/* ── 넘긴 질문 패널 ── */
function AskedPanel({ items, onReask }: { items: HandoverAsked[]; onReask: (q: string) => void }) {
  if (items.length === 0) return <p className={s.hint}>넘긴 질문이 없어요.</p>;
  return (
    <div className={s.askedWrap}>
      <h2 className={s.askedTitle}>내가 넘긴 질문</h2>
      <ul className={s.askedList}>
        {items.map((item) => (
          <li key={item.question_id} className={[s.askedItem, item.status === "answered" ? s.askedAnswered : ""].join(" ")}>
            <p className={s.askedQ}>{item.question}</p>
            {item.status === "pending" ? (
              <span className={s.statusPending}>기다리는 중</span>
            ) : (
              <span className={s.statusAnswered}>✓ 답이 생겼어요</span>
            )}
            {item.status === "answered" && (
              <button className={s.reaskBtn} onClick={() => onReask(item.question)}>
                다시 물어보기
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
