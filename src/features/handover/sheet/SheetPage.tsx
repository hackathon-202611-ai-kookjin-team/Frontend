import { useRef, useState } from "react";
import { useNavigate } from "react-router";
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
import { OwnerShell } from "../OwnerNav";
import { HwpxDownloadButton } from "../HwpxDownloadButton";
import { VoiceEditPanel } from "./VoiceEditPanel";
import s from "./sheet.module.css";
import vs from "./voiceEdit.module.css";

const SECTION_LABEL: Record<HandoverSectionKey, string> = {
  procedure: "절차",
  exceptions: "예외",
  people: "사람",
  schedule: "일정",
  mistakes: "실수",
};

const SECTION_LABEL_FULL: Record<HandoverSectionKey, string> = {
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

  const [activeTaskId, setActiveTaskId] = useState<string>("");
  const [selectedSentence, setSelectedSentence] = useState<HandoverSentence | null>(null);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [acceptGaps, setAcceptGaps] = useState(false);

  // 말로 고치기: 선택된 문장 목록 + 반영 직후 강조할 id 목록 + 선택 제한 안내
  const [voiceSelectedIds, setVoiceSelectedIds] = useState<string[]>([]);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);
  const [voiceSelectHint, setVoiceSelectHint] = useState<string | null>(null);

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

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  if (isLoading && !sheet) {
    return (
      <OwnerShell handoverId={handoverId} title={handover?.title} progress={handover?.progress} daysLeft={daysLeft}>
        <div className={s.page}>
          <div className={s.stateBox}>
            <p className={s.stateText}>인수인계서를 불러오는 중이에요…</p>
          </div>
        </div>
      </OwnerShell>
    );
  }

  if (!sheet) {
    return (
      <OwnerShell handoverId={handoverId} title={handover?.title} progress={handover?.progress} daysLeft={daysLeft}>
        <div className={s.page}>
          <div className={s.stateBox}>
            <p className={s.stateText}>{handoverErrorMessage(error)}</p>
            <button className={s.stateBtn} onClick={() => void refetch()}>다시 시도</button>
          </div>
        </div>
      </OwnerShell>
    );
  }

  const isDemo = handover?.demo ?? false;
  const isApproved = sheet.approved_at !== null;
  const totalGaps = sheet.tasks.reduce((n, t) => n + t.gaps.length, 0);

  // 말로 고치기: 선택 토글 (1~5개, 같은 업무 제한)
  const toggleVoiceSelect = (sent: HandoverSentence, taskId: string) => {
    setVoiceSelectedIds((prev) => {
      if (prev.includes(sent.id)) {
        setVoiceSelectHint(null);
        return prev.filter((id) => id !== sent.id);
      }
      // 같은 업무 확인
      const selectedTaskIds = sheet.tasks
        .filter((t) => t.sections && Object.values(t.sections).flat().some((s) => prev.includes(s.id)))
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

  const voiceSelectedSentences = sheet.tasks
    .flatMap((t) => Object.values(t.sections).flat())
    .filter((s) => voiceSelectedIds.includes(s.id));

  const handleVoiceApplied = (updatedIds: string[]) => {
    setVoiceSelectedIds([]);
    setHighlightedIds(updatedIds);
    setTimeout(() => setHighlightedIds([]), 2000);
  };

  const handleVoiceCancel = () => { setVoiceSelectedIds([]); setVoiceSelectHint(null); };
  const totalSentences = sheet.tasks.flatMap(t => Object.values(t.sections).flat()).length;
  const departureDateStr = handover?.departure_date ?? "";

  const handleApproveClick = () => { setAcceptGaps(false); setShowApproveModal(true); };
  const handleApproveConfirm = () => { approveMut.mutate(acceptGaps); };

  return (
    <OwnerShell handoverId={handoverId} title={handover?.title} progress={handover?.progress ?? (sheet.progress / 100)} daysLeft={daysLeft}>
    <div className={s.page}>
      {/* ══ 웹 헤더 ══ */}
      <header className={`${s.webHeader} ${s.webOnly}`}>
        <div className={s.webHeaderLeft}>
          <h1 className={s.webHeaderTitle}>자라는 인수인계서</h1>
          <span className={s.webHeaderSub}>
            문장을 누르면 근거가 된 질문과 답, 녹음이 보여요. 고치거나{" "}
            <span style={{ color: "var(--blue)" }}>다시</span> 묻게 할 수 있어요.
          </span>
        </div>
        <div className={s.webHeaderRight}>
          {isDemo && <DemoNextDay handoverId={handoverId} />}
          <HwpxDownloadButton
            handoverId={handoverId}
            role="owner"
            isDraft={!isApproved}
          />
        </div>
      </header>

      {/* ══ 빈 칸 배너 (웹) ══ */}
      {!isApproved && totalGaps > 0 && (
        <div className={`${s.gapBanner} ${s.webOnly}`}>
          <div className={s.gapBannerIcon} />
          <div className={s.gapBannerText}>
            <p className={s.gapBannerTitle}>빈 칸 {totalGaps}곳이 남았어요</p>
            <p className={s.gapBannerDesc}>
              중요한 업무부터 4곳을 오늘 질문 맨 앞에 넣고 바로 물어요.
            </p>
          </div>
          <div className={s.gapBannerActions}>
            <button className={s.btnFillGap} type="button" onClick={goToToday}>빈 칸 채우러 가기</button>
            <button
              className={s.btnSkipGap}
              type="button"
              onClick={handleApproveClick}
            >
              이대로 넘기기
            </button>
          </div>
        </div>
      )}

      {isApproved && (
        <div className={`${s.gapBanner} ${s.webOnly}`} style={{ justifyContent: "flex-end" }}>
          <button className={s.btnApprove} onClick={handleApproveClick} disabled type="button">
            승인 완료
          </button>
        </div>
      )}

      {!isApproved && totalGaps === 0 && (
        <div className={`${s.gapBanner} ${s.webOnly}`} style={{ justifyContent: "flex-end" }}>
          <button className={s.btnApprove} onClick={handleApproveClick} type="button">
            후임자에게 넘기기
          </button>
        </div>
      )}

      {/* ══ 웹 3컬럼 ══ */}
      <div className={`${s.webBody} ${s.webOnly}`}>
        {/* 왼쪽: 진행률 + 빈 칸 지도 */}
        <nav className={s.webTaskList}>
          {/* 전체 진행률 카드 */}
          <div className={s.progressCard}>
            <span className={s.progressMeta}>전체 · 문장 {totalSentences}개</span>
            <p className={s.progressPct}>{sheet.progress}%</p>
            <div className={s.progressBar}>
              <div className={s.progressFill} style={{ width: `${sheet.progress}%` }} />
            </div>
            {departureDateStr && (
              <span className={s.progressDate}>
                완성일 {departureDateStr.replace(/-/g, ".")} (화)
              </span>
            )}
          </div>

          {/* 빈 칸 지도 */}
          <div className={s.gapMap}>
            <p className={s.gapMapTitle}>빈 칸 지도</p>
            <div className={s.gapMapHeader}>
              <span />
              {SECTIONS.map(k => (
                <span key={k} className={s.gapMapHeaderLabel}>{SECTION_LABEL[k]}</span>
              ))}
            </div>
            {sheet.tasks.map(task => (
              <div key={task.task_id} className={s.gapMapRow}>
                <span className={s.gapMapTaskName}>{task.name}</span>
                {SECTIONS.map(k => {
                  const isGap = task.gaps.includes(k);
                  const count = task.sections[k].length;
                  return (
                    <div
                      key={k}
                      className={`${s.gapMapCell} ${
                        isGap ? s.gapMapCellGap : count > 0 ? s.gapMapCellFilled : s.gapMapCellEmpty
                      }`}
                    >
                      {isGap ? "–" : count > 0 ? count : "–"}
                    </div>
                  );
                })}
              </div>
            ))}
            <p className={s.gapMapNote}>점선 칸을 누르면 오늘 질문 맨 앞에 넣어요.</p>
          </div>
        </nav>

        {/* 가운데: 공식 문서 뷰 */}
        <div className={s.webDoc}>
          <div className={s.docPaper}>
            {/* 문서 제목 */}
            <div className={s.docTitleBlock}>
              <div className={s.docTitleLeft}>
                <h2 className={s.docTitle}>인 수 인 계 서</h2>
                <p className={s.docSubtitle}>
                  OO구청 건축과 · {sheet.tasks[0]?.name ?? ""}
                  <br />
                  전임자 {handover?.owner_name ?? "–"} · 발령 {departureDateStr ? departureDateStr.replace(/-/g, ".") : "–"}
                </p>
              </div>
              {/* 승인 현황 테이블 */}
              <div className={s.docApprovalTable}>
                <div className={s.docApprovalCell}>
                  <span className={s.docApprovalRole}>결재</span>
                </div>
                <div className={s.docApprovalCell}>
                  <span className={s.docApprovalRole}>AI</span>
                  <span className={s.docApprovalName}>질문만 함</span>
                </div>
                <div className={s.docApprovalCell}>
                  <span className={s.docApprovalRole}>한도윤</span>
                  <span className={s.docApprovalName}>전임자</span>
                  <span className={s.docApprovalStatus}>수신자</span>
                </div>
              </div>
            </div>

            {/* 각 업무 */}
            {sheet.tasks.map((task, ti) => (
              <div key={task.task_id} className={s.docTask}>
                <div className={s.docTaskHeader}>
                  <h3 className={s.docTaskTitle}>
                    {ti + 1}. {task.name}
                  </h3>
                  <span className={s.docTaskMeta}>
                    {task.progress}% · 빈 칸 {task.gaps.length}
                  </span>
                </div>

                {SECTIONS.map(key => {
                  const sentences = task.sections[key];
                  const isGap = task.gaps.includes(key);
                  if (sentences.length === 0 && !isGap) return null;
                  return (
                    <div key={key} className={s.section}>
                      <p className={s.docSectionTitle}>{SECTION_LABEL_FULL[key]}</p>
                      {isGap && sentences.length === 0 ? (
                        <div className={s.gapCard}>
                          <span className={s.gapCardText}><span>⚠</span>아직 답이 없어요</span>
                          <button className={s.gapCardBtn} type="button" onClick={goToToday}>다시 묻게 하기</button>
                        </div>
                      ) : (
                        sentences.map(sent => (
                          <DocSentenceRow
                            key={sent.id}
                            sentence={sent}
                            editable={!isApproved}
                            selected={selectedSentence?.id === sent.id}
                            voiceSelected={voiceSelectedIds.includes(sent.id)}
                            highlighted={highlightedIds.includes(sent.id)}
                            onSelect={() => setSelectedSentence(prev =>
                              prev?.id === sent.id ? null : sent
                            )}
                            onVoiceToggle={() => toggleVoiceSelect(sent, task.task_id)}
                            onEdit={(id, text) =>
                              api.editHandoverSentence(handoverId, id, text).then(() => {
                                void qc.invalidateQueries({ queryKey: ["handover", handoverId, "sheet"] });
                              })
                            }
                          />
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

            {/* 말로 고치기 패널 (웹) */}
            {!isApproved && (voiceSelectedSentences.length > 0 || voiceSelectHint) && (
              <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                {voiceSelectHint && (
                  <p style={{ fontSize: 13, color: "var(--part)", fontWeight: 600, margin: 0 }}>{voiceSelectHint}</p>
                )}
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

            {/* 하단 승인 정보 */}
            {!isApproved && (
              <div style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid var(--gray-100)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: 13, color: "var(--gray-500)", lineHeight: 1.6 }}>
                  {totalGaps > 0 && <div>빈 칸 {totalGaps}곳 · {sheet.approval_notes.pii_check_sentences > 0 ? `개인정보 확인 ${sheet.approval_notes.pii_check_sentences}문장` : "개인정보 확인 0문장"}</div>}
                  {sheet.approval_notes.audio_pii_notice && <div>녹음에는 개인정보가 남아 있을 수 있어요.</div>}
                </div>
                <button className={s.btnApprove} onClick={handleApproveClick} type="button">
                  후임자에게 넘기기
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 오른쪽: 근거 패널 */}
        <div className={s.webBasisPanel}>
          <p className={s.webBasisHeader}>이 문장의 근거</p>
          {selectedSentence ? (
            <BasisDetail sentence={selectedSentence} handoverId={handoverId} />
          ) : (
            <p className={s.webBasisEmpty}>
              인수인계서의 문장을 누르면 AI가 물은 것과 한도윤님이 한 말, 녹음이 여기에 나와요.
            </p>
          )}
        </div>
      </div>

      {/* ══ 폰 헤더 ══ */}
      <header className={`${s.header} ${s.phoneOnly}`}>
        <div className={s.headerLeft}>
          <h1 className={s.headerTitle}>인수인계서</h1>
          <span className={s.headerMeta}>전체 {sheet.progress}%</span>
        </div>
        <span className={s.headerProgress}>{sheet.progress}%</span>
      </header>

      {/* ══ 폰 업무 탭 ══ */}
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

      {/* ══ 폰 문서 본문 ══ */}
      <div className={`${s.docBody} ${s.phoneOnly}`}>
        {activeTask && (
          <TaskSections
            task={activeTask}
            handoverId={handoverId}
            editable={!isApproved}
            voiceSelectedIds={voiceSelectedIds}
            highlightedIds={highlightedIds}
            onVoiceToggle={(sent) => toggleVoiceSelect(sent, activeTask.task_id)}
            onEdit={(id, text) =>
              api.editHandoverSentence(handoverId, id, text).then(() => {
                void qc.invalidateQueries({ queryKey: ["handover", handoverId, "sheet"] });
              })
            }
            onAskGap={goToToday}
          />
        )}
        {!isApproved && (voiceSelectedSentences.length > 0 || voiceSelectHint) && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {voiceSelectHint && (
              <p style={{ fontSize: 13, color: "var(--part)", fontWeight: 600, margin: 0, padding: "0 4px" }}>{voiceSelectHint}</p>
            )}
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
      </div>

      {/* ══ 폰 승인 바 ══ */}
      {!isApproved && (
        <div className={`${s.approveBar} ${s.phoneOnly}`}>
          <div className={s.approveBarNotes}>
            {totalGaps > 0 && <span className={s.approveBarNote}>빈 칸 {totalGaps}개</span>}
            {sheet.approval_notes.raw_sentences > 0 && (
              <span className={s.approveBarNote}>정리 안 됨 {sheet.approval_notes.raw_sentences}개</span>
            )}
          </div>
          <button className={s.approveBarBtn} onClick={handleApproveClick} type="button">
            후임자에게 넘기기
          </button>
        </div>
      )}

      {isDemo && <div className={s.phoneOnly}><DemoNextDay handoverId={handoverId} /></div>}

      {/* ══ 승인 모달 ══ */}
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
    </OwnerShell>
  );
}

/* ── DocSentenceRow (웹 문서 뷰) ─────────────────────── */
function DocSentenceRow({
  sentence,
  editable,
  selected,
  voiceSelected,
  highlighted,
  onSelect,
  onVoiceToggle,
  onEdit,
}: {
  sentence: HandoverSentence;
  editable: boolean;
  selected: boolean;
  voiceSelected?: boolean;
  highlighted?: boolean;
  onSelect: () => void;
  onVoiceToggle?: () => void;
  onEdit: (id: string, text: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(sentence.text);
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditText(sentence.text);
    setEditing(true);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const save = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setSaving(true);
    try {
      await onEdit(sentence.id, editText.trim());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const hasBasis = sentence.basis.length > 0;

  return (
    <div
      className={[
        s.docSentenceRow,
        voiceSelected ? vs.sentenceSelected : "",
        highlighted ? vs.sentenceHighlight : "",
      ].filter(Boolean).join(" ")}
      aria-selected={selected}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === "Enter" && onSelect()}
    >
      {/* 뱃지 */}
      {(sentence.is_new_today || sentence.edited || sentence.raw || sentence.pii_check || sentence.changed_after_approval) && (
        <div className={s.sentenceBadges}>
          {sentence.is_new_today && <span className={`${s.badge} ${s.badgeNew}`}>오늘 추가</span>}
          {sentence.edited && <span className={`${s.badge} ${s.badgeEdited}`}>전임자 수정</span>}
          {sentence.raw && <span className={`${s.badge} ${s.badgeRaw}`}>정리 안 됨 · 원래 답</span>}
          {sentence.pii_check && <span className={`${s.badge} ${s.badgePii}`}>사람 이름 든 문장</span>}
          {sentence.changed_after_approval && <span className={`${s.badge} ${s.badgeChanged}`}>승인 후 바뀜</span>}
        </div>
      )}

      {editing ? (
        <>
          <textarea
            ref={textareaRef}
            className={s.docTextarea}
            value={editText}
            onChange={e => setEditText(e.target.value)}
            onClick={e => e.stopPropagation()}
          />
          <div className={s.docEditActions}>
            <button className={s.btnCancel} onClick={e => { e.stopPropagation(); setEditing(false); }} type="button">취소</button>
            <button
              className={s.btnSave}
              onClick={e => void save(e)}
              disabled={saving || editText.trim() === sentence.text}
              type="button"
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={s.docSentenceText}>{sentence.text}</p>
          <div className={s.docSentenceFooter}>
            <div className={s.docSentenceLeft}>
              {hasBasis && (
                <button className={s.docBasisBtn} onClick={e => { e.stopPropagation(); onSelect(); }} type="button">
                  근거 {sentence.basis.length}개 · 듣기
                </button>
              )}
            </div>
            <div className={s.docSentenceRight}>
              {editable && onVoiceToggle && (
                <button
                  className={voiceSelected ? s.docVoiceSelectedBtn : s.docVoiceBtn}
                  onClick={e => { e.stopPropagation(); onVoiceToggle(); }}
                  type="button"
                  aria-pressed={voiceSelected}
                >
                  {voiceSelected ? "✓ 선택됨" : "말로 고치기"}
                </button>
              )}
              {editable && (
                <button className={s.docEditBtn} onClick={startEdit} type="button">직접 고치기</button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ── TaskSections (폰) ───────────────────────────────── */
function TaskSections({
  task,
  handoverId,
  editable,
  voiceSelectedIds,
  highlightedIds,
  onVoiceToggle,
  onEdit,
  onAskGap,
}: {
  task: HandoverSheetTask;
  handoverId: string;
  editable: boolean;
  voiceSelectedIds?: string[];
  highlightedIds?: string[];
  onVoiceToggle?: (sent: HandoverSentence) => void;
  onEdit: (id: string, text: string) => Promise<void>;
  onAskGap?: () => void;
}) {
  return (
    <>
      {SECTIONS.map((key) => {
        const sentences = task.sections[key];
        const isGap = task.gaps.includes(key);
        return (
          <section key={key} className={s.section}>
            <div className={s.sectionHead}>
              <h3 className={s.sectionTitle}>{SECTION_LABEL_FULL[key]}</h3>
            </div>
            {isGap && sentences.length === 0 ? (
              <div className={s.gapCard}>
                <span className={s.gapCardText}><span>⚠</span>아직 답이 없어요</span>
                <button className={s.gapCardBtn} type="button" onClick={onAskGap}>물어봐 줘</button>
              </div>
            ) : (
              sentences.map((sent) => (
                <PhoneSentenceCard
                  key={sent.id}
                  sentence={sent}
                  handoverId={handoverId}
                  editable={editable}
                  voiceSelected={voiceSelectedIds?.includes(sent.id)}
                  highlighted={highlightedIds?.includes(sent.id)}
                  onVoiceToggle={onVoiceToggle ? () => onVoiceToggle(sent) : undefined}
                  onEdit={onEdit}
                />
              ))
            )}
          </section>
        );
      })}
    </>
  );
}

/* ── PhoneSentenceCard ───────────────────────────────── */
function PhoneSentenceCard({
  sentence,
  handoverId,
  editable,
  voiceSelected,
  highlighted,
  onVoiceToggle,
  onEdit,
}: {
  sentence: HandoverSentence;
  handoverId: string;
  editable: boolean;
  voiceSelected?: boolean;
  highlighted?: boolean;
  onVoiceToggle?: () => void;
  onEdit: (id: string, text: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(sentence.text);
  const [saving, setSaving] = useState(false);
  const [basisOpen, setBasisOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const save = async () => {
    setSaving(true);
    try { await onEdit(sentence.id, editText.trim()); setEditing(false); }
    finally { setSaving(false); }
  };

  return (
    <div className={[
      s.sentenceCard,
      voiceSelected ? vs.sentenceSelected : "",
      highlighted ? vs.sentenceHighlight : "",
    ].filter(Boolean).join(" ")}>
      <div className={s.sentenceMain}>
        {(sentence.is_new_today || sentence.edited || sentence.raw || sentence.pii_check || sentence.changed_after_approval) && (
          <div className={s.sentenceBadges}>
            {sentence.is_new_today && <span className={`${s.badge} ${s.badgeNew}`}>오늘 추가</span>}
            {sentence.edited && <span className={`${s.badge} ${s.badgeEdited}`}>전임자 수정</span>}
            {sentence.raw && <span className={`${s.badge} ${s.badgeRaw}`}>정리 안 됨 · 원래 답</span>}
            {sentence.pii_check && <span className={`${s.badge} ${s.badgePii}`}>사람 이름 든 문장</span>}
            {sentence.changed_after_approval && <span className={`${s.badge} ${s.badgeChanged}`}>승인 후 바뀜</span>}
          </div>
        )}
        {editing ? (
          <textarea
            ref={textareaRef}
            className={s.sentenceTextarea}
            value={editText}
            onChange={e => setEditText(e.target.value)}
          />
        ) : (
          <p className={s.sentenceText}>{sentence.text}</p>
        )}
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
            {sentence.basis.length > 0 && (
              <button className={s.basisBtn} onClick={() => setBasisOpen(v => !v)} type="button">
                근거 {sentence.basis.length}개 · 듣기
              </button>
            )}
            {editable && onVoiceToggle && (
              <button
                className={voiceSelected ? s.editBtn : s.editBtn}
                style={voiceSelected ? { color: "var(--blue)", fontWeight: 700 } : undefined}
                onClick={onVoiceToggle}
                type="button"
                aria-pressed={voiceSelected}
              >
                {voiceSelected ? "✓ 선택됨" : "말로 고치기"}
              </button>
            )}
            {editable && (
              <button className={s.editBtn} onClick={() => { setEditText(sentence.text); setEditing(true); }} type="button">
                직접 고치기
              </button>
            )}
          </div>
        )}
        {basisOpen && (
          <div className={s.basisPanel}>
            {sentence.basis.map((b, i) => (
              <BasisItem
                key={b.answer_id + i}
                quote={b.quote}
                startMs={b.start_ms}
                audioUrl={b.start_ms !== null ? `/api/handovers/${handoverId}/answers/${b.answer_id}/audio` : null}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── BasisDetail (웹 사이드바) ───────────────────────── */
function BasisDetail({ sentence, handoverId }: { sentence: HandoverSentence; handoverId: string }) {
  return (
    <>
      <p className={s.webBasisSentence}>{sentence.text}</p>
      {sentence.basis.map((b, i) => (
        <BasisItem
          key={b.answer_id + i}
          quote={b.quote}
          startMs={b.start_ms}
          audioUrl={b.start_ms !== null ? `/api/handovers/${handoverId}/answers/${b.answer_id}/audio` : null}
        />
      ))}
    </>
  );
}

/* ── BasisItem ───────────────────────────────────────── */
function BasisItem({ quote, startMs, audioUrl }: { quote: string; startMs: number | null; audioUrl: string | null }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const toggle = () => {
    if (!audioUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(audioUrl);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) { audioRef.current.pause(); audioRef.current.currentTime = 0; setPlaying(false); }
    else { void audioRef.current.play(); setPlaying(true); }
  };

  const fmt = (ms: number) => { const sec = Math.floor(ms / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };

  return (
    <div className={s.basisItem}>
      <p className={s.basisQuote}>"{quote}"</p>
      <div className={s.audioRow}>
        <button className={s.audioPlayBtn} onClick={toggle} disabled={!audioUrl} type="button" aria-label={playing ? "녹음 멈추기" : "녹음 듣기"}>
          {playing ? "⏹" : "▶"}
        </button>
        <div className={s.audioInfo}>
          <span className={s.audioText}>{audioUrl ? (playing ? "재생 중…" : "원래 답 듣기") : "타자로 쓴 답이에요"}</span>
          {startMs !== null && <span className={s.audioDate}>{fmt(startMs)}</span>}
        </div>
      </div>
    </div>
  );
}

/* ── ApproveModal ────────────────────────────────────── */
function ApproveModal({
  notes, hasGaps, acceptGaps, onAcceptGapsChange,
  onConfirm, onCancel, loading, error,
}: {
  notes: HandoverSheet["approval_notes"];
  hasGaps: boolean; acceptGaps: boolean;
  onAcceptGapsChange: (v: boolean) => void;
  onConfirm: () => void; onCancel: () => void;
  loading: boolean; error: string | null;
}) {
  return (
    <div className={s.modalOverlay} onClick={onCancel}>
      <div className={s.modalBox} onClick={e => e.stopPropagation()}>
        <h2 className={s.modalTitle}>후임자에게 넘길까요?</h2>
        <p className={s.modalSub}>넘기면 후임자가 바로 읽고 물어볼 수 있어요. 넘긴 뒤에도 고칠 수 있고, 고친 문장에는 "승인 후 바뀜"이 붙어요.</p>
        <div className={s.modalItems}>
          {hasGaps && (
            <div className={`${s.modalItem} ${s.modalItemWarn}`}>
              <span className={s.modalItemCount}>{notes.gaps}</span>
              <div className={s.modalItemBody}>
                <span className={`${s.modalItemLabel} ${s.modalItemLabelWarn}`}>빈 칸이 남았어요</span>
                <span className={s.modalItemDesc}>답이 없는 항목이 있어요. 돌아가서 채울 수 있어요.</span>
              </div>
            </div>
          )}
          {notes.raw_sentences > 0 && (
            <div className={`${s.modalItem} ${s.modalItemWarn}`}>
              <span className={s.modalItemCount}>{notes.raw_sentences}</span>
              <div className={s.modalItemBody}>
                <span className={`${s.modalItemLabel} ${s.modalItemLabelWarn}`}>정리 안 된 문장</span>
                <span className={s.modalItemDesc}>원래 답을 그대로 넣었어요. 직접 고쳐 주세요.</span>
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
          <p className={s.modalNotice}>녹음은 가리지 못해요. 녹음에 개인정보가 있었다면 그 답을 지워 주세요.</p>
        )}
        {hasGaps && (
          <label className={s.modalCheckRow}>
            <input type="checkbox" checked={acceptGaps} onChange={e => onAcceptGapsChange(e.target.checked)} />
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
