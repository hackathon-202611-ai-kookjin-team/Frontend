import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type {
  HandoverSheet,
  HandoverSentence,
  HandoverSheetTask,
  HandoverSectionKey,
} from "@/domain/types";
import { DemoNextDay } from "../DemoNextDay";
import { OwnerNav } from "../OwnerNav";
import s from "./sheet.module.css";

const SECTION_LABEL: Record<HandoverSectionKey, string> = {
  procedure: "절차 요약",
  exceptions: "예외와 판단 기준",
  people: "협의할 사람",
  schedule: "연간 일정",
  mistakes: "자주 하는 실수",
};

const SECTIONS: HandoverSectionKey[] = [
  "procedure",
  "exceptions",
  "people",
  "schedule",
  "mistakes",
];

interface Props {
  handoverId: string;
}

export function SheetPage({ handoverId }: Props) {
  const api = useApi();
  const qc = useQueryClient();

  const { data: sheet, isLoading, error, refetch } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
  });

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const [activeTaskId, setActiveTaskId] = useState<string>("");
  const [selectedSentence, setSelectedSentence] = useState<HandoverSentence | null>(null);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [acceptGaps, setAcceptGaps] = useState(false);

  const activeTask =
    sheet?.tasks.find((t) => t.task_id === (activeTaskId || sheet.tasks[0]?.task_id)) ??
    sheet?.tasks[0];

  const approveMut = useMutation({
    mutationFn: (accept: boolean) => api.approveHandover(handoverId, accept),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
      setShowApproveModal(false);
    },
  });

  const handleApproveClick = () => {
    setAcceptGaps(false);
    setShowApproveModal(true);
  };

  const handleApproveConfirm = () => {
    approveMut.mutate(acceptGaps);
  };

  if (isLoading) {
    return (
      <div className={s.page}>
        <div className={s.stateBox}>
          <p className={s.stateText}>인수인계서를 불러오는 중이에요…</p>
        </div>
        <OwnerNav handoverId={handoverId} />
      </div>
    );
  }

  if (error || !sheet) {
    return (
      <div className={s.page}>
        <div className={s.stateBox}>
          <p className={s.stateText}>{handoverErrorMessage(error)}</p>
          <button className={s.stateBtn} onClick={() => void refetch()}>다시 시도</button>
        </div>
        <OwnerNav handoverId={handoverId} />
      </div>
    );
  }

  const isDemo = handover?.demo ?? false;
  const isApproved = sheet.approved_at !== null;
  const totalGaps = sheet.tasks.reduce((n, t) => n + t.gaps.length, 0);

  return (
    <div className={s.page}>
      {/* ── 웹 헤더 ── */}
      <header className={s.webHeader}>
        <div className={s.webHeaderLeft}>
          <h1 className={s.webHeaderTitle}>인수인계서</h1>
          <span className={s.webHeaderSub}>전체 {sheet.progress}% · 문장 {sheet.tasks.flatMap(t => Object.values(t.sections).flat()).length}개</span>
        </div>
        <div className={s.webHeaderRight}>
          {isDemo && <DemoNextDay handoverId={handoverId} />}
          <button
            className={s.btnApprove}
            onClick={handleApproveClick}
            disabled={isApproved || approveMut.isPending}
          >
            {isApproved ? "승인 완료" : "후임자에게 넘기기"}
          </button>
        </div>
      </header>

      {/* ── 폰 헤더 ── */}
      <header className={s.header}>
        <div className={s.headerLeft}>
          <h1 className={s.headerTitle}>인수인계서</h1>
          <span className={s.headerMeta}>전체 {sheet.progress}%</span>
        </div>
        <span className={s.headerProgress}>{sheet.progress}%</span>
      </header>

      {/* ── 폰 업무 탭 ── */}
      <div className={`${s.taskTabs} ${s.phoneOnly}`} role="tablist">
        {sheet.tasks.map((task) => {
          const tid = activeTaskId || sheet.tasks[0]?.task_id;
          return (
            <button
              key={task.task_id}
              role="tab"
              aria-selected={task.task_id === tid}
              className={s.taskTab}
              onClick={() => setActiveTaskId(task.task_id)}
              type="button"
            >
              {task.name}
              <span className={s.taskTabPct}>{task.progress}%</span>
            </button>
          );
        })}
      </div>

      {/* ── 웹 본문 (3컬럼) ── */}
      <div className={`${s.webBody} ${s.webOnly}`}>
        {/* 왼쪽: 업무 목록 */}
        <nav className={s.webTaskList} aria-label="업무 목록">
          {sheet.tasks.map((task) => {
            const tid = activeTaskId || sheet.tasks[0]?.task_id;
            return (
              <button
                key={task.task_id}
                className={s.webTaskItem}
                aria-current={task.task_id === tid ? "true" : undefined}
                onClick={() => setActiveTaskId(task.task_id)}
                type="button"
              >
                <span className={s.webTaskName}>{task.name}</span>
                <span className={s.webTaskMeta}>
                  <span className={s.webTaskPct}>{task.progress}%</span>
                  {task.gaps.length > 0 && (
                    <span className={s.webTaskGap}>빈 칸 {task.gaps.length}</span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* 가운데: 문서 */}
        <div className={s.webDoc}>
          {activeTask && (
            <>
              <div className={s.webDocTitle}>
                <h2 className={s.webDocTaskName}>{activeTask.name}</h2>
                <span className={s.webDocHint}>문장을 누르면 원래 답이 보여요</span>
              </div>
              <TaskSections
                task={activeTask}
                handoverId={handoverId}
                editable={!isApproved}
                onEdit={(id, text) =>
                  api.editHandoverSentence(handoverId, id, text).then(() => {
                    void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
                  })
                }
                onShowBasis={setSelectedSentence}
              />
            </>
          )}
        </div>

        {/* 오른쪽: 근거 패널 */}
        <div className={s.webBasisPanel}>
          {selectedSentence ? (
            <BasisDetail
              sentence={selectedSentence}
              handoverId={handoverId}
            />
          ) : (
            <p className={s.webBasisEmpty}>문장을 누르면<br />원래 답이 여기에 보여요</p>
          )}
        </div>
      </div>

      {/* ── 폰 문서 ── */}
      <div className={`${s.docBody} ${s.phoneOnly}`}>
        {activeTask && (
          <TaskSections
            task={activeTask}
            handoverId={handoverId}
            editable={!isApproved}
            onEdit={(id, text) =>
              api.editHandoverSentence(handoverId, id, text).then(() => {
                void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
              })
            }
          />
        )}
      </div>

      {/* ── 폰 승인 바 ── */}
      {!isApproved && (
        <div className={`${s.approveBar} ${s.phoneOnly}`}>
          <div className={s.approveBarNotes}>
            {totalGaps > 0 && (
              <span className={s.approveBarNote}>빈 칸 {totalGaps}개</span>
            )}
            {sheet.approval_notes.raw_sentences > 0 && (
              <span className={s.approveBarNote}>정리 안 됨 {sheet.approval_notes.raw_sentences}개</span>
            )}
          </div>
          <button className={s.approveBarBtn} onClick={handleApproveClick}>
            후임자에게 넘기기
          </button>
        </div>
      )}

      {/* ── 시연 버튼 (폰) ── */}
      {isDemo && <div className={s.phoneOnly}><DemoNextDay handoverId={handoverId} /></div>}

      {/* ── 하단 탭 (폰) ── */}
      <OwnerNav handoverId={handoverId} />

      {/* ── 승인 모달 ── */}
      {showApproveModal && (
        <ApproveModal
          notes={sheet.approval_notes}
          hasGaps={totalGaps > 0}
          acceptGaps={acceptGaps}
          onAcceptGapsChange={setAcceptGaps}
          onConfirm={handleApproveConfirm}
          onCancel={() => setShowApproveModal(false)}
          loading={approveMut.isPending}
          error={approveMut.isError ? handoverErrorMessage(approveMut.error) : null}
        />
      )}
    </div>
  );
}

/* ── TaskSections ─────────────────────────────────────── */
function TaskSections({
  task,
  handoverId,
  editable,
  onEdit,
  onShowBasis,
}: {
  task: HandoverSheetTask;
  handoverId: string;
  editable: boolean;
  onEdit: (id: string, text: string) => Promise<void>;
  onShowBasis?: (s: HandoverSentence) => void;
}) {
  return (
    <>
      {SECTIONS.map((key) => {
        const sentences = task.sections[key];
        const isGap = task.gaps.includes(key);
        return (
          <section key={key} className={s.section}>
            <div className={s.sectionHead}>
              <h3 className={s.sectionTitle}>{SECTION_LABEL[key]}</h3>
            </div>
            {isGap && sentences.length === 0 ? (
              <GapCard />
            ) : (
              sentences.map((sent) => (
                <SentenceCard
                  key={sent.id}
                  sentence={sent}
                  handoverId={handoverId}
                  editable={editable}
                  onEdit={onEdit}
                  onShowBasis={onShowBasis}
                />
              ))
            )}
          </section>
        );
      })}
    </>
  );
}

/* ── GapCard ──────────────────────────────────────────── */
function GapCard() {
  return (
    <div className={s.gapCard}>
      <span className={s.gapCardText}>
        <span>⚠</span>
        아직 답이 없어요
      </span>
      <button className={s.gapCardBtn} type="button">물어봐 줘</button>
    </div>
  );
}

/* ── SentenceCard ─────────────────────────────────────── */
function SentenceCard({
  sentence,
  handoverId,
  editable,
  onEdit,
  onShowBasis,
}: {
  sentence: HandoverSentence;
  handoverId: string;
  editable: boolean;
  onEdit: (id: string, text: string) => Promise<void>;
  onShowBasis?: (s: HandoverSentence) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(sentence.text);
  const [saving, setSaving] = useState(false);
  const [basisOpen, setBasisOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const startEdit = () => {
    setEditText(sentence.text);
    setEditing(true);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const save = async () => {
    setSaving(true);
    try {
      await onEdit(sentence.id, editText.trim());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleBasis = () => {
    if (onShowBasis) {
      onShowBasis(sentence);
    } else {
      setBasisOpen((v) => !v);
    }
  };

  const hasBasis = sentence.basis.length > 0;

  return (
    <div className={s.sentenceCard}>
      <div className={s.sentenceMain ?? ""}>
        {/* 뱃지 */}
        {(sentence.is_new_today || sentence.edited || sentence.raw || sentence.masked || sentence.pii_check || sentence.changed_after_approval) && (
          <div className={s.sentenceBadges}>
            {sentence.is_new_today && <span className={`${s.badge} ${s.badgeNew}`}>오늘 추가</span>}
            {sentence.edited && <span className={`${s.badge} ${s.badgeEdited}`}>전임자 수정</span>}
            {sentence.raw && <span className={`${s.badge} ${s.badgeRaw}`}>정리 안 됨 · 원래 답</span>}
            {sentence.masked && <span className={`${s.badge} ${s.badgeMasked}`}>개인정보 가림</span>}
            {sentence.pii_check && <span className={`${s.badge} ${s.badgePii}`}>사람 이름 든 문장</span>}
            {sentence.changed_after_approval && <span className={`${s.badge} ${s.badgeChanged}`}>승인 후 바뀜</span>}
          </div>
        )}

        {/* 본문 / 편집 */}
        {editing ? (
          <textarea
            ref={textareaRef}
            className={s.sentenceTextarea}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />
        ) : (
          <p className={s.sentenceText}>{sentence.text}</p>
        )}

        {/* 액션 */}
        {editing ? (
          <div className={s.sentenceEditActions}>
            <button className={s.btnCancel} onClick={() => setEditing(false)} type="button">취소</button>
            <button
              className={s.btnSave}
              onClick={() => void save()}
              disabled={saving || editText.trim() === sentence.text}
              type="button"
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        ) : (
          <div className={s.sentenceActions}>
            {hasBasis && (
              <button className={s.basisBtn} onClick={handleBasis} type="button">
                근거 {sentence.basis.length}개 · 듣기
              </button>
            )}
            {editable && (
              <button className={s.editBtn} onClick={startEdit} type="button">직접 고치기</button>
            )}
          </div>
        )}

        {/* 근거 인라인 (폰) */}
        {basisOpen && !onShowBasis && (
          <div className={s.basisPanel}>
            {sentence.basis.map((b, i) => (
              <BasisItem
                key={b.answer_id + i}
                quote={b.quote}
                startMs={b.start_ms}
                audioUrl={
                  b.start_ms !== null
                    ? `/api/handovers/${handoverId}/answers/${b.answer_id}/audio`
                    : null
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── BasisDetail (웹 사이드바) ───────────────────────── */
function BasisDetail({
  sentence,
  handoverId,
}: {
  sentence: HandoverSentence;
  handoverId: string;
}) {
  return (
    <>
      <p className={s.webBasisTitle}>이 문장의 근거</p>
      <p className={s.webBasisSentence}>{sentence.text}</p>
      {sentence.basis.map((b, i) => (
        <BasisItem
          key={b.answer_id + i}
          quote={b.quote}
          startMs={b.start_ms}
          audioUrl={
            b.start_ms !== null
              ? `/api/handovers/${handoverId}/answers/${b.answer_id}/audio`
              : null
          }
        />
      ))}
    </>
  );
}

/* ── BasisItem ────────────────────────────────────────── */
function BasisItem({
  quote,
  startMs,
  audioUrl,
}: {
  quote: string;
  startMs: number | null;
  audioUrl: string | null;
}) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const toggle = () => {
    if (!audioUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(audioUrl);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
    } else {
      void audioRef.current.play();
      setPlaying(true);
    }
  };

  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  return (
    <div className={s.basisItem}>
      <p className={s.basisQuote}>"{quote}"</p>
      <div className={s.audioRow}>
        <button
          className={s.audioPlayBtn}
          onClick={toggle}
          disabled={!audioUrl}
          type="button"
          aria-label={playing ? "녹음 멈추기" : "녹음 듣기"}
        >
          {playing ? "⏹" : "▶"}
        </button>
        <div className={s.audioInfo}>
          <span className={s.audioText}>
            {audioUrl ? (playing ? "재생 중…" : "원래 답 듣기") : "타자로 쓴 답이에요"}
          </span>
          {startMs !== null && (
            <span className={s.audioDate}>{fmt(startMs)}</span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── ApproveModal ─────────────────────────────────────── */
function ApproveModal({
  notes,
  hasGaps,
  acceptGaps,
  onAcceptGapsChange,
  onConfirm,
  onCancel,
  loading,
  error,
}: {
  notes: HandoverSheet["approval_notes"];
  hasGaps: boolean;
  acceptGaps: boolean;
  onAcceptGapsChange: (v: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
  error: string | null;
}) {
  return (
    <div className={s.modalOverlay} onClick={onCancel}>
      <div className={s.modalBox} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.modalTitle}>후임자에게 넘길까요?</h2>
        <p className={s.modalSub}>
          넘기면 후임자가 바로 읽고 물어볼 수 있어요. 넘긴 뒤에도 고칠 수 있고, 고친 문장에는 "승인 후 바뀜"이 붙어요.
        </p>

        <div className={s.modalItems}>
          {hasGaps && (
            <div className={`${s.modalItem} ${s.modalItemWarn}`}>
              <span className={s.modalItemCount}>{notes.gaps}</span>
              <div className={s.modalItemBody}>
                <span className={`${s.modalItemLabel} ${s.modalItemLabelWarn}`}>빈 칸이 남았어요</span>
                <span className={s.modalItemDesc}>
                  {/* gap 목록은 notes에 없으므로 간��히 */}
                  답이 없는 항목이 있어요. 돌아가서 채울 수 있어요.
                </span>
              </div>
            </div>
          )}
          {notes.raw_sentences > 0 && (
            <div className={`${s.modalItem} ${s.modalItemWarn}`}>
              <span className={s.modalItemCount}>{notes.raw_sentences}</span>
              <div className={s.modalItemBody}>
                <span className={`${s.modalItemLabel} ${s.modalItemLabelWarn}`}>정리 안 된 문장</span>
                <span className={s.modalItemDesc}>원래 답을 그대로 넣었어요. 다음으로 넘어가면 직접 고쳐 주세요.</span>
              </div>
            </div>
          )}
          {notes.pii_check_sentences > 0 && (
            <div className={s.modalItem}>
              <span className={`${s.modalItemCount} ${s.modalItemCountNeutral}`}>{notes.pii_check_sentences}</span>
              <div className={s.modalItemBody}>
                <span className={s.modalItemLabel}>사람 이름이 든 문장</span>
                <span className={s.modalItemDesc}>후임자에게 보여도 되는지 확인해 주세요.</span>
              </div>
            </div>
          )}
        </div>

        {notes.audio_pii_notice && (
          <p className={s.modalNotice}>
            녹음은 가리지 못해요. 녹음에 전화번호 같은 개인정보가 있었다면 그 답을 지워 주세요.
          </p>
        )}

        {hasGaps && (
          <label className={s.modalCheckRow}>
            <input
              type="checkbox"
              checked={acceptGaps}
              onChange={(e) => onAcceptGapsChange(e.target.checked)}
            />
            빈 칸이 있는 채로 넘길게요
          </label>
        )}

        {error && <p style={{ fontSize: 13, color: "var(--no)", margin: 0 }}>{error}</p>}

        <div className={s.modalActions}>
          <button className={s.btnBack} onClick={onCancel} type="button">돌아가서 채우기</button>
          <button
            className={s.btnApproveModal}
            onClick={onConfirm}
            disabled={loading || (hasGaps && !acceptGaps)}
            type="button"
          >
            {loading ? "처리 중…" : "승인하고 넘기기"}
          </button>
        </div>
      </div>
    </div>
  );
}
