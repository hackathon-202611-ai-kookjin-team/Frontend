import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type {
  HandoverBasis,
  HandoverSheet,
  HandoverSentence,
  HandoverSectionKey,
} from "@/domain/types";
import { cx } from "@/shared/lib/cx";
import { DemoNextDay } from "../DemoNextDay";
import { HwpxDownloadButton } from "../HwpxDownloadButton";
import { NvButton, NvLinkButton } from "@/shared/ui/NvButton";
import { NvChip } from "@/shared/ui/NvChip";
import { NvConfirmModal } from "@/shared/ui/NvConfirmModal";
import { NvSeal } from "@/shared/ui/NvSeal";
import { VoiceEditPanel } from "./VoiceEditPanel";
import s from "./sheet.module.css";
import vs from "./voiceEdit.module.css";

const SECTION_LABEL: Record<HandoverSectionKey, string> = {
  procedure: "절차 요약",
  exceptions: "예외와 판단 기준",
  people: "협의할 사람",
  schedule: "연간 일정",
  mistakes: "자주 하는 실수",
};

const SECTIONS: HandoverSectionKey[] = ["procedure", "exceptions", "people", "schedule", "mistakes"];

/** "2026-12-03" → "12월 3일" */
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[2])}월 ${Number(m[3])}일`;
}

function fmtTime(sec: number): string {
  const v = Math.max(0, Math.floor(sec));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}

interface Props {
  handoverId: string;
}

export function SheetPage({ handoverId }: Props) {
  const api = useApi();
  const qc = useQueryClient();

  const { data: sheetData, isLoading, error, refetch } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
    retry: 1,
  });

  // 오류일 때 가짜 문장으로 채우지 않는다(원칙 1·2: 지어내지 않음, 모든 문장은 실제 답과 연결). 아래에서 오류 문구 + 다시 시도.
  const sheet = sheetData;

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const navigate = useNavigate();
  const goToToday = () => void navigate(`/handover/${handoverId}`);

  // 시안의 흐름: 문장을 누르면 그 아래 근거가 펼쳐지고, 근거 안의 [직접 고칠게요]를 누르면 그 자리에 편집기가 열린다.
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showDoneModal, setShowDoneModal] = useState(false);

  // 말로 고치기: 선택된 문장 목록 + 반영 직후 강조할 id 목록 + 선택 제한 안내
  const [voiceSelectedIds, setVoiceSelectedIds] = useState<string[]>([]);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
  const [voiceSelectHint, setVoiceSelectHint] = useState<string | null>(null);

  const invalidateSheet = () => void qc.invalidateQueries({ queryKey: ["handover", handoverId, "sheet"] });

  const editMut = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => api.editHandoverSentence(handoverId, id, text),
    onSuccess() {
      invalidateSheet();
      setEditingId(null);
    },
  });

  const approveMut = useMutation({
    mutationFn: (accept: boolean) => api.approveHandover(handoverId, accept),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
      setShowApproveModal(false);
      setShowDoneModal(true);
    },
  });

  if (isLoading && !sheet) {
    return (
      <div className={s.page}>
        <div className={s.stateBox}>
          <p className={s.stateText}>인수인계서를 불러오는 중이에요…</p>
        </div>
      </div>
    );
  }

  if (!sheet) {
    return (
      <div className={s.page}>
        <div className={s.stateBox}>
          <p className={s.stateText}>{handoverErrorMessage(error)}</p>
          <NvButton variant="primary" onClick={() => void refetch()}>다시 시도</NvButton>
        </div>
      </div>
    );
  }

  const isDemo = handover?.demo ?? false;
  const isApproved = sheet.approved_at !== null;
  const ownerName = handover?.owner_name || "전임자";
  const allSentences = sheet.tasks.flatMap((t) => Object.values(t.sections).flat());
  const totalGaps = sheet.tasks.reduce((n, t) => n + t.gaps.length, 0);
  const successorPath = `/handover/${handoverId}/successor`;

  // 말로 고치기: 선택 토글 (1~5개, 같은 업무 제한)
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
  const handleVoiceCancel = () => { setVoiceSelectedIds([]); setVoiceSelectHint(null); };

  const toggleOpen = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };
  const startEdit = (id: string) => { editMut.reset(); setEditingId(id); };
  const cancelEdit = () => { editMut.reset(); setEditingId(null); };

  const goTask = (taskId: string) => {
    document.getElementById(`task-${taskId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openApprove = () => { approveMut.reset(); setShowApproveModal(true); };

  return (
    <div className={s.page}>
      {/* ══ 머리: 제목 + 한 줄 설명 + 할 일 하나 ══ */}
      <header className={s.ph}>
        <div className={s.phText}>
          <h1 className={s.phTitle}>인수인계서</h1>
          <p className={s.phSub}>
            {sheet.progress}% 채워졌어요 · 문장 {allSentences.length}개 · 문장을 누르면 원래 말씀과 녹음이 나와요
          </p>
        </div>
        <div className={s.phAct}>
          {isApproved ? (
            <NvLinkButton to={successorPath} variant="line">후임자 화면 보기</NvLinkButton>
          ) : (
            <NvButton variant="primary" onClick={openApprove}>후임자에게 넘기기</NvButton>
          )}
        </div>
      </header>

      {/* ══ 업무로 이동 ══ */}
      {sheet.tasks.length > 1 && (
        <div className={s.chips} aria-label="업무로 이동">
          {sheet.tasks.map((t, i) => (
            <button key={t.task_id} type="button" onClick={() => goTask(t.task_id)}>
              {i + 1}. {t.name} <span>{t.progress}%</span>
            </button>
          ))}
        </div>
      )}

      {/* ══ 안내 줄 ══ */}
      {!isApproved && totalGaps > 0 && (
        <div className={s.noteBar}>
          <span>
            <b>비어 있는 칸 {totalGaps}곳</b>이 남았어요. 오늘의 질문에 답하시면 이 문서에 바로 적혀요.
          </span>
          <NvButton variant="primary" size="sm" onClick={goToToday}>오늘 질문으로</NvButton>
        </div>
      )}
      {isApproved && (
        <div className={s.noteBar}>
          <span>
            <b>후임자에게 넘긴 문서예요.</b> 넘긴 뒤에도 고칠 수 있고, 고친 문장에는 &ldquo;넘긴 뒤 바뀜&rdquo;이 붙어요.
          </span>
        </div>
      )}

      {/* ══ 문서 ══ */}
      <article className={s.doc} aria-label="인수인계서 본문">
        <header className={s.docHead}>
          <div>
            {handover?.title && <p className={s.eyebrow}>{handover.title}</p>}
            <h2 className={s.docTitle}>인수인계서</h2>
            <p className={s.meta}>
              {ownerName} → 후임자{handover?.departure_date ? ` · 발령 ${fmtDate(handover.departure_date)}` : ""}
            </p>
          </div>
          {isApproved && <NvSeal name={ownerName} animate={approveMut.isSuccess} className={s.seal} />}
        </header>

        {sheet.tasks.map((task, ti) => (
          <section key={task.task_id} id={`task-${task.task_id}`} className={s.task} aria-labelledby={`task-h-${task.task_id}`}>
            <div className={s.taskH}>
              <h3 id={`task-h-${task.task_id}`}>{ti + 1}. {task.name}</h3>
              <span>
                {task.progress}% · {task.gaps.length > 0 ? `비어 있는 칸 ${task.gaps.length}` : "다 채워졌어요"}
              </span>
            </div>

            {SECTIONS.map((key) => {
              const sentences = task.sections[key];
              return (
                <div key={key} className={s.sec}>
                  <h4>{SECTION_LABEL[key]}</h4>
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
                    />
                  ))}
                  {sentences.length === 0 && (
                    <div className={s.empty}>
                      <span>아직 비어 있어요</span>
                      {!isApproved && (
                        <button type="button" onClick={goToToday}>오늘 질문에서 채우기</button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </article>

      {/* ══ 말로 고치기 (시안에 없는 기능이라 문서 아래 고정 칸으로 둔다) ══ */}
      {(voiceSelectedSentences.length > 0 || voiceSelectHint) && (
        <div className={s.voiceDock}>
          {voiceSelectHint && <p className={s.voiceHint} role="status">{voiceSelectHint}</p>}
          {voiceSelectedSentences.length > 0 && (
            <VoiceEditPanel
              handoverId={handoverId}
              selectedSentences={voiceSelectedSentences}
              onApplied={handleVoiceApplied}
              onCancel={handleVoiceCancel}
            />
          )}
        </div>
      )}

      {/* ══ 내려받기·시연 ══ */}
      <div className={s.docFoot}>
        <HwpxDownloadButton handoverId={handoverId} role="owner" isDraft={!isApproved} />
        {isDemo && <DemoNextDay handoverId={handoverId} />}
      </div>

      {showApproveModal && (
        <ApproveModal
          sheet={sheet}
          onConfirm={(acceptGaps) => approveMut.mutate(acceptGaps)}
          onCancel={() => setShowApproveModal(false)}
          loading={approveMut.isPending}
          error={approveMut.isError ? handoverErrorMessage(approveMut.error) : null}
        />
      )}

      {showDoneModal && (
        <NvConfirmModal
          title="후임자에게 넘겼어요"
          cancelLabel="닫기"
          confirmLabel="후임자 화면 보기"
          onCancel={() => setShowDoneModal(false)}
          onConfirm={() => { setShowDoneModal(false); void navigate(successorPath); }}
        >
          <div className={s.doneBody}>
            <NvSeal name={ownerName} animate className={s.doneSeal} />
            <p>
              이제 후임자가 미리 읽고, 궁금한 건 바로 물어볼 수 있어요. 인수인계서에 없는 질문은 {ownerName} 님께 여쭤볼게요.
            </p>
          </div>
        </NvConfirmModal>
      )}
    </div>
  );
}

/* ── 작은 아이콘 ─────────────────────────────────────── */
function ChevIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m3 4.5 3 3 3-3" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <path d="M3 1.5v9l7.5-4.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <rect x="2.5" y="2" width="2.5" height="8" rx="0.8" />
      <rect x="7" y="2" width="2.5" height="8" rx="0.8" />
    </svg>
  );
}

/* ── 문장 한 줄 (시안 sentRow) ─────────────────────────── */
function SentenceRow({
  sentence,
  handoverId,
  ownerName,
  open,
  editing,
  saving,
  saveError,
  voiceSelected,
  highlighted,
  onToggle,
  onStartEdit,
  onCancelEdit,
  onSave,
  onVoiceToggle,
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
}) {
  const [draft, setDraft] = useState(sentence.text);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(sentence.text);
      taRef.current?.focus();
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
      <form className={s.editor} onSubmit={submit}>
        <span className={s.qlabel}>직접 고치기 · 원래 말씀과의 연결은 그대로 둘게요</span>
        <label className={s.vh} htmlFor={taId}>문장 고치기</label>
        <textarea id={taId} ref={taRef} value={draft} onChange={(e) => setDraft(e.target.value)} />
        {saveError && <p className={s.err} role="alert">{saveError}</p>}
        <div className={s.rowEnd}>
          <NvButton type="button" variant="soft" size="sm" onClick={onCancelEdit}>취소</NvButton>
          <NvButton type="submit" variant="primary" size="sm" disabled={saving || !draft.trim() || draft.trim() === sentence.text}>
            {saving ? "저장하는 중…" : "저장할게요"}
          </NvButton>
        </div>
      </form>
    );
  }

  const evId = `ev-${sentence.id}`;
  return (
    <div className={cx(s.sentWrap, open && s.open, voiceSelected && s.voiceOn, highlighted && vs.sentenceHighlight)}>
      <button
        type="button"
        className={cx(s.sent, sentence.raw && s.raw)}
        aria-expanded={open}
        aria-controls={open ? evId : undefined}
        onClick={onToggle}
      >
        <span className={s.t}>{sentence.text}</span>
        <span className={s.tags}>
          {sentence.is_new_today && <NvChip variant="sun">오늘 적었어요</NvChip>}
          {sentence.edited && <NvChip variant="gray">직접 고치셨어요</NvChip>}
          {sentence.raw && <NvChip variant="gray">말씀 그대로</NvChip>}
          {sentence.pii_check && <NvChip variant="gray">이름이 들어 있어요</NvChip>}
          {sentence.changed_after_approval && <NvChip variant="after">넘긴 뒤 바뀜</NvChip>}
          {voiceSelected && <NvChip variant="pri">말로 고칠 문장</NvChip>}
          <span className={s.evIc}>원래 말씀 <ChevIcon /></span>
        </span>
      </button>
      {open && (
        <Evidence
          id={evId}
          sentence={sentence}
          handoverId={handoverId}
          ownerName={ownerName}
          voiceSelected={voiceSelected}
          onStartEdit={onStartEdit}
          onVoiceToggle={onVoiceToggle}
        />
      )}
    </div>
  );
}

/* ── 펼친 근거 (시안 evidence) ─────────────────────────── */
function Evidence({
  id,
  sentence,
  handoverId,
  ownerName,
  voiceSelected,
  onStartEdit,
  onVoiceToggle,
}: {
  id: string;
  sentence: HandoverSentence;
  handoverId: string;
  ownerName: string;
  voiceSelected: boolean;
  onStartEdit: () => void;
  onVoiceToggle: () => void;
}) {
  const note = sentence.edited
    ? `${ownerName} 님이 직접 고친 문장이에요. 원래 말씀과의 연결은 그대로 남겨 뒀어요.`
    : sentence.raw
      ? "정리하지 않고 말씀하신 그대로 적어 뒀어요."
      : "이 말씀에서만 옮겨 적었어요. 말씀에 없는 숫자나 부서 이름은 넣지 않아요.";

  return (
    <div className={s.ev} id={id}>
      {sentence.basis.map((b, i) => (
        <BasisBlock
          key={`${b.answer_id}-${i}`}
          basis={b}
          handoverId={handoverId}
          who={`${ownerName} 님이 하신 말씀${i === 0 && sentence.added_on ? ` · ${fmtDate(sentence.added_on)}` : ""}`}
        />
      ))}
      {sentence.original_text && <p className={s.orig}>처음 적은 문장: {sentence.original_text}</p>}
      <p className={s.note}>{note}</p>
      <div className={s.row}>
        <NvButton variant="line" size="sm" onClick={onStartEdit}>직접 고칠게요</NvButton>
        <NvButton variant="line" size="sm" onClick={onVoiceToggle} aria-pressed={voiceSelected}>
          {voiceSelected ? "말로 고치기에서 뺄게요" : "말로 고칠게요"}
        </NvButton>
      </div>
    </div>
  );
}

/* ── 근거 하나: 하신 말씀 + 녹음 ───────────────────────── */
function BasisBlock({ basis, handoverId, who }: { basis: HandoverBasis; handoverId: string; who: string }) {
  const api = useApi();
  const hasAudio = basis.start_ms !== null;
  const audioUrl = hasAudio
    ? api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${basis.answer_id}/audio`, "owner")
    : null;
  return (
    <>
      <div className={s.evRow}>
        <span className={s.who}>{who}</span>
        <p><mark className={s.hlMe}>{basis.quote}</mark></p>
      </div>
      {audioUrl ? (
        <Player url={audioUrl} startMs={basis.start_ms} endMs={basis.end_ms} />
      ) : (
        <p className={s.note}>타자로 쓰신 답이라 녹음은 없어요.</p>
      )}
    </>
  );
}

/* ── 녹음 플레이어: 그 말씀 구간만 들려준다 ─────────────── */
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
    if (end !== null && (a.currentTime >= end || a.currentTime < start)) a.currentTime = start;
    else if (a.currentTime < start) a.currentTime = start;
    setFailed(false);
    a.play().then(() => setPlaying(true), () => { setFailed(true); setPlaying(false); });
  };

  const pct = dur ? Math.min(100, Math.max(0, (elapsed / dur) * 100)) : 0;
  return (
    <div className={s.player}>
      <button type="button" className={s.play} onClick={toggle} aria-label={playing ? "녹음 멈추기" : "녹음 듣기"}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className={s.trk}>
        <div className={s.rail}><i style={{ width: `${pct}%` }} /></div>
        <small>
          {failed ? "녹음을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요." : `녹음 ${fmtTime(elapsed)}${dur ? ` / ${fmtTime(dur)}` : ""}`}
        </small>
      </div>
    </div>
  );
}

/* ── 넘기기 확인 창 (시안 확인 창) ──────────────────────── */
function ApproveModal({
  sheet, onConfirm, onCancel, loading, error,
}: {
  sheet: HandoverSheet;
  onConfirm: (acceptGaps: boolean) => void; onCancel: () => void;
  loading: boolean; error: string | null;
}) {
  const notes = sheet.approval_notes;
  const gapCount = sheet.tasks.reduce((n, t) => n + t.gaps.length, 0);
  // 원칙 4: 빈 칸이 남았으면 전임자가 직접 확인해야 넘길 수 있다(API `accept_gaps`).
  const [acceptGaps, setAcceptGaps] = useState(false);
  const gapLines = sheet.tasks
    .filter((t) => t.gaps.length > 0)
    .map((t) => `${t.name} · ${t.gaps.map((k) => SECTION_LABEL[k]).join(", ")}`);
  return (
    <NvConfirmModal
      title="후임자에게 넘길까요?"
      cancelLabel="조금 더 채울게요"
      confirmLabel={loading ? "넘기는 중…" : "넘길게요"}
      onConfirm={() => onConfirm(gapCount > 0 && acceptGaps)}
      onCancel={onCancel}
      confirmDisabled={loading || (gapCount > 0 && !acceptGaps)}
    >
      <div className={s.modalBody}>
        <p>
          {gapCount > 0
            ? `아직 비어 있는 칸이 ${gapCount}곳 있어요. 넘긴 뒤에도 계속 채울 수 있고, 채우시면 후임자에게 바로 보여요.`
            : "모든 칸이 채워졌어요. 정말 고생 많으셨어요."}
        </p>
        {gapLines.length > 0 && (
          <ul aria-label="비어 있는 칸">
            {gapLines.map((g) => <li key={g}>{g}</li>)}
          </ul>
        )}
        {notes.raw_sentences > 0 && (
          <p className={s.sub}>말씀 그대로 적어 둔 문장이 {notes.raw_sentences}개 있어요. 넘기기 전에 직접 고치셔도 돼요.</p>
        )}
        {notes.pii_check_sentences > 0 && (
          <p className={s.sub}>사람 이름이 든 문장이 {notes.pii_check_sentences}개 있어요. 후임자에게 보여도 되는지 확인해 주세요.</p>
        )}
        {notes.audio_pii_notice && <p className={s.sub}>녹음에는 이름이나 연락처가 남아 있을 수 있어요.</p>}
        {gapCount > 0 && (
          <label className={s.modalCheck}>
            <input type="checkbox" checked={acceptGaps} onChange={(e) => setAcceptGaps(e.target.checked)} />
            빈 칸이 있는 채로 넘길게요
          </label>
        )}
        {error && <p className={s.err} role="alert">{error}</p>}
      </div>
    </NvConfirmModal>
  );
}
