import { useState } from "react";
import { Button } from "@/shared/ui";
import { cx } from "@/shared/lib/cx";
import type { HandoverDocument, HandoverSentence, HandoverTask, SectionKey } from "./types";
import { SECTION_LABEL } from "./types";
import { SentenceRow } from "./SentenceRow";
import { FAKE_DOCUMENT } from "./fixtures";
import s from "./handover.module.css";

const SECTIONS: SectionKey[] = ["procedure", "exceptions", "people", "schedule", "mistakes"];

interface Props {
  doc?: HandoverDocument;
  handoverId?: string;
  ownerToken?: string | null;
  /** true면 전임자(고치기·승인 가능), false면 후임자(읽기만) */
  isOwner?: boolean;
  onEdit?: (sentenceId: string, text: string) => Promise<void>;
  onApprove?: (acceptGaps: boolean) => Promise<void>;
}

export function HandoverDocumentPage({
  doc = FAKE_DOCUMENT,
  handoverId,
  ownerToken,
  isOwner = true,
  onEdit,
  onApprove,
}: Props) {
  const [activeTaskId, setActiveTaskId] = useState(doc.tasks[0]?.task_id ?? "");
  const [selectedBasis, setSelectedBasis] = useState<HandoverSentence | null>(null);
  const [approving, setApproving] = useState(false);
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [acceptGaps, setAcceptGaps] = useState(false);

  const activeTask = doc.tasks.find((t) => t.task_id === activeTaskId) ?? doc.tasks[0];

  const handleApprove = async () => {
    if (!onApprove) return;
    setApproving(true);
    try {
      await onApprove(acceptGaps);
      setShowApproveConfirm(false);
    } finally {
      setApproving(false);
    }
  };

  const totalGaps = doc.tasks.reduce((sum, t) => sum + t.gaps.length, 0);

  return (
    <div className={s.page}>
      {/* 웹 레이아웃 (1024px+) */}
      <div className={cx(s.webLayout, "hide-phone")}>
        {/* 왼쪽: 업무 목록 */}
        <nav className={s.webTaskList} aria-label="업무 목록">
          {doc.tasks.map((task) => (
            <button
              key={task.task_id}
              className={s.webTaskItem}
              aria-current={task.task_id === activeTaskId ? "true" : undefined}
              onClick={() => setActiveTaskId(task.task_id)}
              type="button"
            >
              <span>{task.name}</span>
              <span className={s.webTaskItemProgress}>{task.progress}%</span>
            </button>
          ))}
        </nav>

        {/* 가운데: 문서 */}
        <div className={s.webDoc}>
          {activeTask && <TaskSections task={activeTask} handoverId={handoverId} ownerToken={ownerToken} isOwner={isOwner} onEdit={onEdit} onShowBasis={setSelectedBasis} />}
        </div>

        {/* 오른쪽: 근거 패널 */}
        <div className={s.basisPanelWeb}>
          {selectedBasis ? (
            <BasisDetail sentence={selectedBasis} handoverId={handoverId} ownerToken={ownerToken} />
          ) : (
            <p style={{ fontSize: 13, color: "var(--gray-400)", paddingTop: 8 }}>
              문장의 "근거 보기"를 누르면 여기에 표시돼요.
            </p>
          )}
        </div>
      </div>

      {/* 폰 레이아웃 (390px) */}
      <div className="hide-web">
        {/* 업무 탭 */}
        <div className={s.taskTabs} role="tablist" aria-label="업무 탭">
          {doc.tasks.map((task) => (
            <button
              key={task.task_id}
              role="tab"
              aria-selected={task.task_id === activeTaskId}
              className={s.taskTab}
              aria-current={task.task_id === activeTaskId ? "true" : undefined}
              onClick={() => setActiveTaskId(task.task_id)}
              type="button"
            >
              <span>{task.name}</span>
              <span className={s.taskTabProgress}>{task.progress}%</span>
            </button>
          ))}
        </div>

        {/* 다섯 칸 세로 */}
        <div className={s.docBody}>
          {activeTask && <TaskSections task={activeTask} handoverId={handoverId} ownerToken={ownerToken} isOwner={isOwner} onEdit={onEdit} />}
        </div>
      </div>

      {/* 승인 바 (전임자만) */}
      {isOwner && (
        <div className={s.approveBar}>
          <div className={s.approveNotes}>
            {totalGaps > 0 && (
              <span className={s.approveNoteWarn}>빈 항목 {totalGaps}개 — 승인 시 경고가 떠요</span>
            )}
            {doc.approval_notes.raw_sentences > 0 && (
              <span className={s.approveNoteWarn}>정리 안 됨 {doc.approval_notes.raw_sentences}개</span>
            )}
            {doc.approval_notes.pii_check_sentences > 0 && (
              <span className={s.approveNoteWarn}>이름 확인 필요 {doc.approval_notes.pii_check_sentences}개</span>
            )}
            {doc.approval_notes.audio_pii_notice && (
              <span>녹음에 개인정보가 남아 있을 수 있어요</span>
            )}
          </div>
          <Button
            variant="primary"
            onClick={() => setShowApproveConfirm(true)}
            disabled={approving || doc.approved_at !== null}
          >
            {doc.approved_at ? "승인 완료" : "후임자에게 넘기기"}
          </Button>
        </div>
      )}

      {/* 승인 확인 모달 */}
      {showApproveConfirm && (
        <ApproveModal
          notes={doc.approval_notes}
          hasGaps={totalGaps > 0}
          acceptGaps={acceptGaps}
          onAcceptGapsChange={setAcceptGaps}
          onConfirm={handleApprove}
          onCancel={() => setShowApproveConfirm(false)}
          loading={approving}
        />
      )}
    </div>
  );
}

function TaskSections({
  task,
  handoverId,
  ownerToken,
  isOwner,
  onEdit,
  onShowBasis,
}: {
  task: HandoverTask;
  handoverId?: string;
  ownerToken?: string | null;
  isOwner?: boolean;
  onEdit?: (id: string, text: string) => Promise<void>;
  onShowBasis?: (s: HandoverSentence) => void;
}) {
  return (
    <>
      {SECTIONS.map((key) => {
        const sentences = task.sections[key];
        const isGap = task.gaps.includes(key);
        return (
          <section key={key} className={s.section}>
            <div className={s.sectionHeader}>
              <h3 className={s.sectionTitle}>{SECTION_LABEL[key]}</h3>
              {isGap && (
                <span className={s.gapWarning} aria-label="아직 답이 없어요">
                  ⚠ 아직 답이 없어요
                </span>
              )}
            </div>
            {sentences.length === 0 ? (
              <div className={s.sectionEmpty}>아직 답이 없어요</div>
            ) : (
              sentences.map((sent) => (
                <SentenceRow
                  key={sent.id}
                  sentence={sent}
                  handoverId={handoverId}
                  ownerToken={ownerToken}
                  editable={isOwner}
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

function BasisDetail({
  sentence,
  handoverId,
  ownerToken,
}: {
  sentence: HandoverSentence;
  handoverId?: string;
  ownerToken?: string | null;
}) {
  return (
    <div className={s.basisPanel}>
      <p style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>근거</p>
      <p style={{ fontSize: 13, marginBottom: 12 }}>{sentence.text}</p>
      {sentence.basis.map((b, i) => {
        const url = handoverId
          ? `/api/handovers/${handoverId}/answers/${b.answer_id}/audio${ownerToken ? `?token=${ownerToken}` : ""}`
          : null;
        return (
          <div key={b.answer_id + i} style={{ marginBottom: 10 }}>
            <p className={s.basisQuote}>{b.quote}</p>
            {url ? (
              <audio controls src={url} style={{ width: "100%", marginTop: 6 }} />
            ) : (
              <p style={{ fontSize: 12, color: "var(--gray-400)", marginTop: 4 }}>타자로 쓴 답이에요</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ApproveModal({
  notes,
  hasGaps,
  acceptGaps,
  onAcceptGapsChange,
  onConfirm,
  onCancel,
  loading,
}: {
  notes: HandoverDocument["approval_notes"];
  hasGaps: boolean;
  acceptGaps: boolean;
  onAcceptGapsChange: (v: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}) {
  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(24,32,44,0.4)",
        display: "flex", alignItems: "flex-end", justifyContent: "center",
        zIndex: 100, padding: "0 0 16px",
      }}
      onClick={onCancel}
    >
      <div
        style={{
          background: "var(--bg)", borderRadius: "var(--r-card)",
          padding: "24px", width: "100%", maxWidth: 480,
          boxShadow: "var(--shadow-float)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>후임자에게 넘기기 전 확인</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14, marginBottom: 20 }}>
          {hasGaps && (
            <p style={{ color: "var(--no)" }}>빈 항목 {notes.gaps}개가 있어요.</p>
          )}
          {notes.raw_sentences > 0 && (
            <p style={{ color: "var(--no)" }}>정리 안 됨 {notes.raw_sentences}개 — 직접 고쳐 주세요.</p>
          )}
          {notes.pii_check_sentences > 0 && (
            <p style={{ color: "var(--part)" }}>이름으로 보이는 말이 {notes.pii_check_sentences}개 있어요. 확인해 주세요.</p>
          )}
          {notes.audio_pii_notice && (
            <p style={{ color: "var(--gray-600)" }}>녹음에 개인정보가 남아 있을 수 있어요. 후임자도 녹음을 들을 수 있어요.</p>
          )}
        </div>
        {hasGaps && (
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 16 }}>
            <input
              type="checkbox"
              checked={acceptGaps}
              onChange={(e) => onAcceptGapsChange(e.target.checked)}
            />
            빈 항목이 있어도 넘길게요
          </label>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Button variant="outline" onClick={onCancel}>취소</Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={loading || (hasGaps && !acceptGaps)}
          >
            {loading ? "처리 중…" : "승인하고 넘기기"}
          </Button>
        </div>
      </div>
    </div>
  );
}
