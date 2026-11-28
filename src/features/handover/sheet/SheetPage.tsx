// 인수인계서 — 시안 vDoc·sentRow·evidence·확인 창(paintModal)을 그대로 옮긴 것. 클래스는 webview.css.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { HandoverBasis, HandoverSheet, HandoverSentence } from "@/domain/types";
import { DemoNextDay } from "../DemoNextDay";
import { HwpxDownloadButton } from "../HwpxDownloadButton";
import { VoiceEditPanel } from "./VoiceEditPanel";
import vs from "./voiceEdit.module.css";
import { ChevIcon, PendingQCard, PlayIcon, SECTIONS, StopIcon, fmtD, pendingFor } from "./sheetShared";

function mmss(sec: number): string {
  const v = Math.max(0, Math.floor(sec));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}

interface Props {
  handoverId: string;
}

export function SheetPage({ handoverId }: Props) {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const { data: sheet, isLoading, error, refetch } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
    retry: 1,
  });
  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });
  // 시안의 "오늘 여쭤볼 질문 N개" 안내. 넘긴 뒤 등 오늘 몫이 없으면 조용히 안 보인다.
  const { data: today } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
    retry: false,
  });

  const todayPath = `/handover/${handoverId}/today`;
  const successorPath = `/handover/${handoverId}/successor`;

  // 시안 흐름: 문장을 누르면 근거가 펼쳐지고, 근거의 [직접 고칠게요]로 그 자리에 편집기가 열린다.
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modal, setModal] = useState<"approve" | "done" | null>(null);
  const [reasked, setReasked] = useState<string | null>(null);

  // 말로 고치기: 고른 문장 + 반영 직후 강조할 문장 + 고르기 제한 안내
  const [voiceSelectedIds, setVoiceSelectedIds] = useState<string[]>([]);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
  const [voiceSelectHint, setVoiceSelectHint] = useState<string | null>(null);

  const editMut = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => api.editHandoverSentence(handoverId, id, text),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
      setEditingId(null);
    },
  });

  const reaskMut = useMutation({
    mutationFn: (sid: string) => api.reaskHandoverSentence(handoverId, sid),
    onSuccess(_q, sid) {
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
      setReasked(sid);
    },
  });

  const approveMut = useMutation({
    mutationFn: (accept: boolean) => api.approveHandover(handoverId, accept),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
      setModal("done");
    },
  });

  // ?approve=1 — 셸의 [후임자에게 넘기기]가 이 화면으로 올 때 확인 창을 바로 연다.
  const wantsApprove = params.get("approve") === "1";
  useEffect(() => {
    if (!wantsApprove || !sheet) return;
    if (sheet.approved_at === null) {
      approveMut.reset();
      setModal("approve");
    }
    const rest = new URLSearchParams(params);
    rest.delete("approve");
    setParams(rest, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsApprove, sheet]);

  if (isLoading && !sheet) {
    return (
      <div className="page">
        <div className="card empty-state">
          <p>인수인계서를 불러오는 중이에요…</p>
        </div>
      </div>
    );
  }

  // 오류일 때 가짜 문장으로 채우지 않는다(원칙 1·2).
  if (!sheet) {
    return (
      <div className="page">
        <div className="card empty-state">
          <p>{handoverErrorMessage(error)}</p>
          <button type="button" className="btn primary" onClick={() => void refetch()}>다시 시도</button>
        </div>
      </div>
    );
  }

  const isDemo = handover?.demo ?? false;
  const isApproved = sheet.approved_at !== null;
  const ownerName = handover?.owner_name || "전임자";
  const allSentences = sheet.tasks.flatMap((t) => Object.values(t.sections).flat());
  const left = today ? Math.max(0, today.total - today.done) : 0;

  const toggleVoiceSelect = (sent: HandoverSentence, taskId: string) => {
    setVoiceSelectedIds((prev) => {
      if (prev.includes(sent.id)) {
        setVoiceSelectHint(null);
        return prev.filter((id) => id !== sent.id);
      }
      const selectedTaskIds = sheet.tasks
        .filter((t) => Object.values(t.sections).flat().some((x) => prev.includes(x.id)))
        .map((t) => t.task_id);
      if (selectedTaskIds.length > 0 && !selectedTaskIds.includes(taskId)) {
        setVoiceSelectHint("같은 업무 안에서만 고를 수 있어요.");
        return prev;
      }
      if (prev.length >= 5) {
        setVoiceSelectHint("같은 업무에서 5문장까지 고를 수 있어요.");
        return prev;
      }
      setVoiceSelectHint(null);
      return [...prev, sent.id];
    });
  };
  const voiceSelectedSentences = allSentences.filter((x) => voiceSelectedIds.includes(x.id));
  const handleVoiceApplied = (updatedIds: string[]) => {
    setVoiceSelectedIds([]);
    setHighlightedIds(updatedIds);
    setTimeout(() => setHighlightedIds([]), 2000);
  };

  const toggleOpen = (id: string) => {
    setEditingId(null);
    setOpenId((prev) => (prev === id ? null : id));
  };
  const startEdit = (id: string) => { editMut.reset(); setEditingId(id); };
  const cancelEdit = () => { editMut.reset(); setEditingId(null); };
  const reask = (id: string) => { reaskMut.reset(); setReasked(null); reaskMut.mutate(id); };
  const goTask = (taskId: string) =>
    document.getElementById(`task-${taskId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const openApprove = () => { approveMut.reset(); setModal("approve"); };

  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>인수인계서</h1>
          <p>{sheet.progress}% 채워졌어요 · 문장 {allSentences.length}개 · 문장을 누르면 원래 말씀과 녹음이 나와요</p>
        </div>
        <div className="ph-act">
          {isApproved ? (
            <Link className="btn line" to={successorPath}>후임자 화면 보기</Link>
          ) : (
            <button type="button" className="btn primary" onClick={openApprove}>후임자에게 넘기기</button>
          )}
        </div>
      </div>

      <div className="chips" aria-label="업무로 이동">
        {sheet.tasks.map((t, i) => (
          <button key={t.task_id} type="button" onClick={() => goTask(t.task_id)}>
            {i + 1}. {t.name} <span>{t.progress}%</span>
          </button>
        ))}
      </div>

      {left > 0 && (
        <div className="note-bar">
          <span><b>오늘 여쭤볼 질문 {left}개</b>가 남았어요. 답하시면 이 문서의 칸에 바로 적혀요.</span>
          <Link className="btn primary small" to={todayPath}>오늘 질문으로</Link>
        </div>
      )}

      <article className="doc" aria-label="인수인계서 본문">
        <header className="doc-head">
          <div>
            {handover?.title && <p className="eyebrow">{handover.title}</p>}
            <h2>인수인계서</h2>
            <p className="meta">
              {ownerName} → 후임자{handover?.departure_date ? ` · 발령 ${fmtD(handover.departure_date)}` : ""}
            </p>
          </div>
          {isApproved && <Seal name={ownerName} anim={approveMut.isSuccess} />}
        </header>

        {sheet.tasks.map((task, ti) => (
          <section key={task.task_id} className="task" id={`task-${task.task_id}`}>
            <div className="task-h">
              <h3>{ti + 1}. {task.name}</h3>
              <span>{task.progress}% · {task.gaps.length ? `비어 있는 칸 ${task.gaps.length}` : "다 채워졌어요"}</span>
            </div>
            {SECTIONS.map(({ key, name }) => {
              const sentences = task.sections[key];
              const cards = pendingFor(today, task.task_id, key);
              return (
                <div key={key} className="sec" id={`sec-${task.task_id}-${key}`}>
                  <h4>{name}</h4>
                  {sentences.map((sent) => (
                    <SentenceRow
                      key={sent.id}
                      sentence={sent}
                      handoverId={handoverId}
                      ownerName={ownerName}
                      open={openId === sent.id}
                      editing={editingId === sent.id}
                      saving={editMut.isPending}
                      saveError={editingId === sent.id && editMut.isError ? handoverErrorMessage(editMut.error) : null}
                      voiceSelected={voiceSelectedIds.includes(sent.id)}
                      highlighted={highlightedIds.includes(sent.id)}
                      onToggle={() => toggleOpen(sent.id)}
                      onStartEdit={() => startEdit(sent.id)}
                      onCancelEdit={cancelEdit}
                      onSave={(text) => editMut.mutate({ id: sent.id, text })}
                      onVoiceToggle={() => toggleVoiceSelect(sent, task.task_id)}
                      onReask={() => reask(sent.id)}
                      reaskState={
                        reasked === sent.id
                          ? { done: true }
                          : reaskMut.variables === sent.id && reaskMut.isPending
                            ? { pending: true }
                            : reaskMut.variables === sent.id && reaskMut.isError
                              ? { error: handoverErrorMessage(reaskMut.error) }
                              : {}
                      }
                      todayPath={todayPath}
                    />
                  ))}
                  {cards.map((q) => <PendingQCard key={q.id} q={q} todayPath={todayPath} />)}
                  {sentences.length === 0 && cards.length === 0 && (
                    <div className="empty">
                      <span>아직 비어 있어요</span>
                      <button type="button" onClick={() => void navigate(todayPath)}>오늘 질문에서 채우기</button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </article>

      {/* 말로 고치기(시안에 없는 기능): 고른 문장이 있으면 화면 아래에 붙는다. */}
      {(voiceSelectedSentences.length > 0 || voiceSelectHint) && (
        <div style={{ position: "sticky", bottom: 16, zIndex: 5, display: "grid", gap: 6 }}>
          {voiceSelectHint && <p className="chip gray" role="status" style={{ justifySelf: "start" }}>{voiceSelectHint}</p>}
          {voiceSelectedSentences.length > 0 && (
            <VoiceEditPanel
              handoverId={handoverId}
              selectedSentences={voiceSelectedSentences}
              onApplied={handleVoiceApplied}
              onCancel={() => { setVoiceSelectedIds([]); setVoiceSelectHint(null); }}
            />
          )}
        </div>
      )}

      <div className="row between" style={{ alignItems: "flex-start" }}>
        <HwpxDownloadButton handoverId={handoverId} role="owner" isDraft={!isApproved} />
        {isDemo && <DemoNextDay handoverId={handoverId} />}
      </div>

      {modal === "approve" && (
        <ApproveModal
          sheet={sheet}
          today={sheet.today}
          completeBy={handover?.complete_by ?? null}
          loading={approveMut.isPending}
          error={approveMut.isError ? handoverErrorMessage(approveMut.error) : null}
          onConfirm={(accept) => approveMut.mutate(accept)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "done" && (
        <Modal onClose={() => setModal(null)} center>
          <Seal name={ownerName} anim decorative />
          <h2 id="mt">후임자에게 넘겼어요</h2>
          <p>이제 후임자가 미리 읽고, 궁금한 건 바로 물어볼 수 있어요. 인수인계서에 없는 질문은 {ownerName} 님께 여쭤볼게요.</p>
          <div className="row" style={{ justifyContent: "center", marginTop: 6 }}>
            <button type="button" className="btn soft" onClick={() => setModal(null)}>닫기</button>
            <Link className="btn primary" to={successorPath}>후임자 화면 보기</Link>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── 도장(시안 .seal) ── */
function Seal({ name, anim, decorative }: { name: string; anim?: boolean; decorative?: boolean }) {
  return (
    <div
      className={`seal${anim ? " anim" : ""}`}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `${name} 님 확인` })}
    >
      {name}<br />확인
    </div>
  );
}

/* ── 확인 창 틀(시안 .modal-bg > .modal) ── */
function Modal({ children, onClose, center }: { children: ReactNode; onClose: () => void; center?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const box = ref.current;
    // 시안처럼 주 버튼에 초점. 빈 칸 확인이 먼저 필요하면(주 버튼이 꺼져 있으면) 확인 칸에.
    (box?.querySelector<HTMLElement>(".btn.primary:not(:disabled)") ?? box?.querySelector<HTMLElement>("input"))?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="modal-bg" id="modal" onClick={onClose}>
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mt"
        style={center ? { textAlign: "center" } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

/* ── 넘길까요? (시안 paintModal "approve") ── */
function ApproveModal({
  sheet, today, completeBy, loading, error, onConfirm, onClose,
}: {
  sheet: HandoverSheet;
  today: string;
  completeBy: string | null;
  loading: boolean;
  error: string | null;
  onConfirm: (acceptGaps: boolean) => void;
  onClose: () => void;
}) {
  const notes = sheet.approval_notes;
  const n = sheet.tasks.reduce((a, t) => a + t.gaps.length, 0);
  // 원칙 4(팀장 결정): 빈 칸이 남았으면 전임자가 직접 확인해야 넘길 수 있다(API `accept_gaps`).
  const [acceptGaps, setAcceptGaps] = useState(false);
  const gaps = sheet.tasks
    .filter((t) => t.gaps.length > 0)
    .map((t) => `${t.name} · ${SECTIONS.filter((s) => t.gaps.includes(s.key)).map((s) => s.name).join(", ")}`);
  return (
    <Modal onClose={onClose}>
      <h2 id="mt">후임자에게 넘길까요?</h2>
      <p>
        {n
          ? `아직 비어 있는 칸이 ${n}곳 있어요. 넘긴 뒤에도 계속 채울 수 있고, 채우시면 후임자에게 바로 보여요.`
          : "모든 칸이 채워졌어요. 정말 고생 많으셨어요."}
      </p>
      {n > 0 && (
        <ul aria-label="비어 있는 칸">
          {gaps.map((g) => <li key={g}>{g}</li>)}
        </ul>
      )}
      {completeBy && today < completeBy && (
        <p className="sub">완성 목표일({fmtD(completeBy)}) 전이지만 지금 넘기셔도 괜찮아요.</p>
      )}
      {notes.raw_sentences > 0 && (
        <p className="sub">말씀 그대로 적어 둔 문장이 {notes.raw_sentences}개 있어요. 넘기기 전에 직접 고치셔도 돼요.</p>
      )}
      {notes.pii_check_sentences > 0 && (
        <p className="sub">사람 이름이 든 문장이 {notes.pii_check_sentences}개 있어요. 후임자에게 보여도 되는지 확인해 주세요.</p>
      )}
      {/* 시안은 늘 보여 준다(녹음은 가리지 못한다). */}
      <p className="sub">녹음에는 이름이나 연락처가 남아 있을 수 있어요.</p>
      {n > 0 && (
        <label className="row" style={{ fontWeight: 600, fontSize: 15, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={acceptGaps}
            onChange={(e) => setAcceptGaps(e.target.checked)}
            style={{ width: 18, height: 18, accentColor: "var(--pri)" }}
          />
          빈 칸이 있는 채로 넘길게요
        </label>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <div className="row end" style={{ marginTop: 6 }}>
        <button type="button" className="btn soft" onClick={onClose}>조금 더 채울게요</button>
        <button
          type="button"
          className="btn primary"
          disabled={loading || (n > 0 && !acceptGaps)}
          onClick={() => onConfirm(n > 0 && acceptGaps)}
        >
          {loading ? "넘기는 중…" : "넘길게요"}
        </button>
      </div>
    </Modal>
  );
}

type ReaskState = { pending?: boolean; done?: boolean; error?: string };

/* ── 문장 한 줄 (시안 sentRow) ── */
function SentenceRow({
  sentence, handoverId, ownerName, open, editing, saving, saveError, voiceSelected, highlighted,
  onToggle, onStartEdit, onCancelEdit, onSave, onVoiceToggle, onReask, reaskState, todayPath,
}: {
  sentence: HandoverSentence;
  handoverId: string;
  ownerName: string;
  open: boolean;
  editing: boolean;
  saving: boolean;
  saveError: string | null;
  voiceSelected: boolean;
  highlighted: boolean;
  onToggle: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: (text: string) => void;
  onVoiceToggle: () => void;
  onReask: () => void;
  reaskState: ReaskState;
  todayPath: string;
}) {
  const [draft, setDraft] = useState(sentence.text);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(sentence.text);
      const ta = taRef.current;
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    }
  }, [editing, sentence.text]);

  if (editing) {
    const taId = `ed-${sentence.id}`;
    const submit = (e: FormEvent) => {
      e.preventDefault();
      const text = draft.trim();
      if (!text || text === sentence.text) return;
      onSave(text);
    };
    return (
      <form className="editor" onSubmit={submit}>
        <span className="qlabel">직접 고치기 · 원래 말씀과의 연결은 그대로 둘게요</span>
        <label className="vh" htmlFor={taId}>문장 고치기</label>
        <textarea id={taId} ref={taRef} value={draft} onChange={(e) => setDraft(e.target.value)} />
        {saveError && <p className="err" role="alert">{saveError}</p>}
        <div className="row end">
          <button type="button" className="btn soft small" onClick={onCancelEdit}>취소</button>
          <button type="submit" className="btn primary small" disabled={saving || !draft.trim() || draft.trim() === sentence.text}>
            {saving ? "저장하는 중…" : "저장할게요"}
          </button>
        </div>
      </form>
    );
  }

  const evId = `ev-${sentence.id}`;
  const wrapCls = ["sent-wrap", open && "open", highlighted && vs.sentenceHighlight].filter(Boolean).join(" ");
  return (
    <div
      className={wrapCls}
      data-sid={sentence.id}
      id={`sent-${sentence.id}`}
      ref={(el) => {
        // 홈의 "최근에 채워진 문장"에서 #sent-<id>로 넘어오면 그 문장으로 한 번 내려간다.
        if (el && !el.dataset.jumped && window.location.hash === `#sent-${sentence.id}`) {
          el.dataset.jumped = "1";
          el.scrollIntoView?.({ block: "center" });
        }
      }}
      style={voiceSelected ? { boxShadow: "inset 0 0 0 2px var(--pri)" } : undefined}
    >
      <button
        type="button"
        className={`sent${sentence.raw ? " raw" : ""}`}
        aria-expanded={open}
        aria-controls={open ? evId : undefined}
        onClick={onToggle}
      >
        <span className="t">{sentence.text}</span>
        <span className="tags">
          {sentence.is_new_today && <span className="chip sun">오늘 적었어요</span>}
          {sentence.edited && <span className="chip gray">직접 고치셨어요</span>}
          {sentence.raw && <span className="chip gray">말씀 그대로</span>}
          {sentence.pii_check && <span className="chip gray">이름이 들어 있어요</span>}
          {sentence.changed_after_approval && <span className="chip after">넘긴 뒤 바뀜</span>}
          {voiceSelected && <span className="chip pri">말로 고칠 문장</span>}
          <span className="ev-ic">원래 말씀 <ChevIcon /></span>
        </span>
      </button>
      {open && (
        <div className="ev" id={evId}>
          {sentence.basis.map((b, i) => (
            <BasisBlock
              key={`${b.answer_id}-${i}`}
              basis={b}
              handoverId={handoverId}
              who={`${ownerName} 님이 하신 말씀${i === 0 && sentence.added_on ? ` · ${fmtD(sentence.added_on)}` : ""}`}
            />
          ))}
          {sentence.original_text && <p className="orig">처음 적은 문장: {sentence.original_text}</p>}
          <p className="note">
            {sentence.edited
              ? `${ownerName} 님이 직접 고친 문장이에요. 원래 말씀과의 연결은 그대로 남겨 뒀어요.`
              : sentence.raw
                ? "정리하지 않고 말씀하신 그대로 적어 뒀어요."
                : "이 말씀에서만 옮겨 적었어요. 말씀에 없는 숫자나 부서 이름은 넣지 않아요."}
          </p>
          {reaskState.done ? (
            <div className="note-bar">
              <span><b>오늘 질문 맨 앞에 넣어 뒀어요.</b> 답하시면 이 문장이 다시 정리돼요.</span>
              <Link className="btn primary small" to={todayPath}>오늘 질문으로</Link>
            </div>
          ) : (
            <div className="row">
              <button type="button" className="btn line small" onClick={onStartEdit}>직접 고칠게요</button>
              <button type="button" className="btn line small" onClick={onReask} disabled={reaskState.pending}>
                {reaskState.pending ? "질문 만드는 중…" : "더 여쭤봐 주세요"}
              </button>
              <button type="button" className="btn line small" onClick={onVoiceToggle} aria-pressed={voiceSelected}>
                {voiceSelected ? "말로 고치기에서 뺄게요" : "말로 고칠게요"}
              </button>
            </div>
          )}
          {reaskState.error && <p className="err" role="alert">{reaskState.error}</p>}
        </div>
      )}
    </div>
  );
}

/* ── 근거 하나: 하신 말씀 + 녹음 (시안 evidence) ── */
function BasisBlock({ basis, handoverId, who }: { basis: HandoverBasis; handoverId: string; who: string }) {
  const api = useApi();
  const audioUrl =
    basis.start_ms !== null
      ? api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${basis.answer_id}/audio`, "owner")
      : null;
  return (
    <>
      <div className="ev-row">
        <span className="who">{who}</span>
        <p><mark className="hl-me">{basis.quote}</mark></p>
      </div>
      {audioUrl ? <Player url={audioUrl} startMs={basis.start_ms} endMs={basis.end_ms} /> : <p className="note">타자로 쓰신 답이라 녹음은 없어요.</p>}
    </>
  );
}

/* ── 녹음 플레이어(시안 .player): 그 말씀 구간만 들려준다 ── */
function Player({ url, startMs, endMs }: { url: string; startMs: number | null; endMs: number | null }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [failed, setFailed] = useState(false);
  const start = (startMs ?? 0) / 1000;
  const end = endMs !== null && endMs > (startMs ?? 0) ? endMs / 1000 : null;
  const dur = end !== null ? end - start : null;

  useEffect(() => () => { audioRef.current?.pause(); }, []);

  const toggle = () => {
    if (!audioRef.current) {
      const a = new Audio(url);
      a.ontimeupdate = () => {
        setElapsed(a.currentTime - start);
        if (end !== null && a.currentTime >= end) { a.pause(); setPlaying(false); }
      };
      a.onended = () => setPlaying(false);
      a.onerror = () => { setFailed(true); setPlaying(false); };
      audioRef.current = a;
    }
    const a = audioRef.current;
    if (playing) { a.pause(); setPlaying(false); return; }
    if (a.currentTime < start || (end !== null && a.currentTime >= end)) a.currentTime = start;
    setFailed(false);
    a.play().then(() => setPlaying(true), () => { setFailed(true); setPlaying(false); });
  };

  const pct = dur ? Math.min(100, Math.max(0, (elapsed / dur) * 100)) : 0;
  return (
    <div className="player">
      <button type="button" className="play" onClick={toggle} aria-label={playing ? "녹음 멈추기" : "녹음 듣기"}>
        {playing ? <StopIcon /> : <PlayIcon />}
      </button>
      <div className="trk">
        <div className="rail2"><i style={{ width: `${pct}%` }} /></div>
        <small>
          {failed ? "녹음을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요." : `녹음 ${mmss(elapsed)}${dur ? ` / ${mmss(dur)}` : ""}`}
        </small>
      </div>
    </div>
  );
}
