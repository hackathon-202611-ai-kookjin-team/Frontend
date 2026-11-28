import {
  useState,
  useRef,
  type FormEvent,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import type {
  Handover,
  HandoverDocumentKind,
  HandoverTask,
} from "@/domain/types";
import { ApiError } from "@/services/api/ExplainApi";
import { useApi } from "@/services/ServicesContext";
import { NvButton } from "@/shared/ui/NvButton";
import { LogoLockup } from "@/shared/ui/Logo";
import { DatePicker } from "./DatePicker";
import s from "./setup.module.css";

type WizardStep = 1 | 2 | 3 | 4;
type ApiStep = "idle" | "uploading" | "done";
type Role = "전임자" | "후임자";

interface FileEntry {
  file: File;
  kind: HandoverDocumentKind;
}

const KIND_LABELS: Record<HandoverDocumentKind, string> = {
  duty_table: "업무분장표",
  manual: "매뉴얼",
  previous_handover: "이전 인수인계서",
  memo_list: "메모 목록",
  complaint_log: "민원 기록",
  law: "법령·규정",
  other: "기타",
};

const STEP_NAMES = ["떠나는 날", "업무 문서", "맡은 업무", "여쭤볼 계획"] as const;

// ── 공통 헤더 (외부 컴포넌트 — 렌더 내부 정의 금지) ──
function PageHeader({ role, onRoleChange }: { role: Role; onRoleChange: (r: Role) => void }) {
  return (
    <header className={s.topbar}>
      <LogoLockup height={22} />
      <div className={s.roleTabs}>
        <button
          type="button"
          className={`${s.roleTab} ${role === "전임자" ? s.roleTabActive : ""}`}
          onClick={() => onRoleChange("전임자")}
        >전임자</button>
        <button
          type="button"
          className={`${s.roleTab} ${role === "후임자" ? s.roleTabActive : ""}`}
          onClick={() => onRoleChange("후임자")}
        >후임자</button>
      </div>
    </header>
  );
}

// ── 단계 탭 (외부 컴포넌트 — 렌더 내부 정의 금지) ──
function StepTabs({
  wizardStep,
  handover,
  onNavigate,
}: {
  wizardStep: WizardStep;
  handover: Handover | null;
  onNavigate: (step: WizardStep) => void;
}) {
  return (
    <div className={s.stepTabs}>
      {STEP_NAMES.map((name, i) => {
        const n = (i + 1) as WizardStep;
        const isActive = n === wizardStep;
        const isDone = n < wizardStep;
        const canClick = isDone && (n < 3 || handover !== null);
        return (
          <div
            key={name}
            role={canClick ? "button" : undefined}
            tabIndex={canClick ? 0 : undefined}
            onClick={canClick ? () => onNavigate(n) : undefined}
            onKeyDown={
              canClick
                ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onNavigate(n); } }
                : undefined
            }
            className={`${s.stepTab} ${isActive ? s.stepTabActive : ""} ${canClick ? s.stepTabClickable : ""}`}
            aria-label={canClick ? `${n}단계 ${name}으로 돌아가기` : undefined}
          >
            <span className={`${s.stepTabNo} ${isActive ? s.stepTabNoActive : ""}`}>
              {isDone ? "✓ " : ""}{n}단계
            </span>
            <span
              className={`${s.stepTabName} ${
                isActive ? s.stepTabNameActive : isDone ? s.stepTabNameDone : ""
              }`}
            >
              {name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const todayStr = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

function completeBy(departureDate: string): string {
  return addDays(departureDate, -3);
}

function formatKoreanDate(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const dow = weekdays[d.getUTCDay()] ?? "";
  return `${month}월 ${day}일 (${dow})`;
}

function diffDays(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00Z`).getTime();
  const b = new Date(`${to}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function fileExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toUpperCase() : "파일";
}

export function SetupPage() {
  const api = useApi();
  const navigate = useNavigate();

  const [role, setRole] = useState<Role>("전임자");
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [apiStep, setApiStep] = useState<ApiStep>("idle");
  const [handover, setHandover] = useState<Handover | null>(null);

  // 1단계
  const [departureDate, setDepartureDate] = useState("");
  const [dateError, setDateError] = useState<string | null>(null);

  // 2단계
  const [title, setTitle] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 3단계
  const [newTaskName, setNewTaskName] = useState("");

  // 4단계
  const [questionsPerDay, setQuestionsPerDay] = useState(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // POST /api/handovers
  const createMutation = useMutation({
    mutationFn: () =>
      api.createHandover({
        title: title.trim() || departureDate,
        owner_name: ownerName.trim() || "전임자",
        departure_date: departureDate,
        files: files.map((f) => f.file),
        kinds: files.map((f) => f.kind),
      }),
    onSuccess: (data) => {
      setHandover(data);
      setQuestionsPerDay(data.plan.suggested_per_day);
      setApiStep("done");
      setWizardStep(3);
      setErrorMsg(null);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "DEPARTURE_TOO_SOON") {
        setErrorMsg("발령일은 오늘부터 4일 뒤 이후로 골라 주세요.");
      } else if (e instanceof ApiError) {
        setErrorMsg(e.message);
      } else {
        setErrorMsg("문서를 올리는 중 오류가 생겼어요. 다시 시도해 주세요.");
      }
      setApiStep("idle");
      setWizardStep(2);
    },
  });

  // PUT /api/handovers/{id}/plan
  const planMutation = useMutation({
    mutationFn: (n: number) =>
      api.updateHandoverPlan(handover!.id, { questions_per_day: n }),
    onSuccess: (data) => {
      setHandover(data);
      setErrorMsg(null);
    },
    onError: (e) => {
      setErrorMsg(e instanceof ApiError ? e.message : "계획을 저장하지 못했어요.");
    },
  });

  // PUT /api/handovers/{id}/tasks
  const tasksMutation = useMutation({
    mutationFn: (tasks: { id: string | null; name: string }[]) =>
      api.updateHandoverTasks(handover!.id, { tasks }),
    onSuccess: (data) => {
      setHandover(data);
      setNewTaskName("");
      setErrorMsg(null);
    },
    onError: (e) => {
      setErrorMsg(e instanceof ApiError ? e.message : "업무를 저장하지 못했어요.");
    },
  });

  // POST /api/handovers/{id}/start
  const startMutation = useMutation({
    mutationFn: () => api.startHandover(handover!.id),
    onSuccess: () => { navigate(`/handover/${handover!.id}`); },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "NO_TASKS") {
        setErrorMsg("업무가 하나 이상 있어야 시작할 수 있어요.");
      } else if (e instanceof ApiError && e.code === "ALREADY_STARTED") {
        navigate(`/handover/${handover!.id}`);
      } else {
        setErrorMsg(e instanceof ApiError ? e.message : "시작하는 중 오류가 생겼어요.");
      }
    },
  });

  // ── 파일 ──
  function addRawFiles(raw: File[]) {
    setFiles((prev) => [
      ...prev,
      ...raw.map((f) => ({ file: f, kind: "other" as HandoverDocumentKind })),
    ]);
  }
  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    if (!picked.length) return;
    addRawFiles(picked);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }
  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragOver(false);
    addRawFiles(Array.from(e.dataTransfer.files));
  }
  function removeFile(i: number) { setFiles((prev) => prev.filter((_, idx) => idx !== i)); }
  function setKind(i: number, kind: HandoverDocumentKind) {
    setFiles((prev) => prev.map((f, idx) => (idx === i ? { ...f, kind } : f)));
  }

  // ── 업무 ──
  function addTask() {
    const name = newTaskName.trim();
    if (!name || !handover) return;
    tasksMutation.mutate([
      ...handover.tasks.map((t) => ({ id: t.id, name: t.name })),
      { id: null, name },
    ]);
  }
  function removeTask(taskId: string) {
    if (!handover) return;
    tasksMutation.mutate(
      handover.tasks.filter((t) => t.id !== taskId).map((t) => ({ id: t.id, name: t.name }))
    );
  }
  function moveTask(taskId: string, dir: -1 | 1) {
    if (!handover) return;
    const arr = [...handover.tasks];
    const idx = arr.findIndex((t) => t.id === taskId);
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    const tmp = arr[idx]!;
    arr[idx] = arr[target]!;
    arr[target] = tmp;
    tasksMutation.mutate(arr.map((t) => ({ id: t.id, name: t.name })));
  }

  const minDeparture = addDays(todayStr(), 4);

  // ── 1단계 → 2단계 ──
  function goStep2(e: FormEvent) {
    e.preventDefault();
    if (!departureDate) { setDateError("발령일을 골라 주세요."); return; }
    if (departureDate < minDeparture) { setDateError("오늘부터 4일 뒤 이후로 골라 주세요."); return; }
    setDateError(null);
    setErrorMsg(null);
    setWizardStep(2);
  }

  // ── 후임자 대기 화면 ──
  if (role === "후임자") {
    return (
      <div className={s.page}>
        <PageHeader role={role} onRoleChange={setRole} />
        <div className={s.successorWait}>
          <div className={s.successorCard}>
            <h2 className={s.successorTitle}>아직 전임자가 정리하고 계세요</h2>
            <p className={s.successorDesc}>
              전임자가 인수인계서를 넘겨 주시면 여기서 볼 수 있어요.
              넘겨받으면 바로 읽고 물어볼 수 있어요.
            </p>
            <button
              type="button"
              className={s.successorBtn}
              onClick={() => setRole("전임자")}
            >
              전임자 화면으로 가 볼게요
            </button>
            <p className={s.successorHint}>시연: 전임자 화면에서 "후임자에게 넘기기"를 눌러 주세요.</p>
          </div>
        </div>
      </div>
    );
  }

  // ── 로딩 ──
  if (apiStep === "uploading") {
    return (
      <div className={s.page}>
        <PageHeader role={role} onRoleChange={setRole} />
        <div className={s.loadingWrap}>
          <div className={s.loadingDots}><span /><span /><span /></div>
          <div>
            <p className={s.loadingLabel}>문서를 읽고 있어요</p>
            <p className={s.loadingSub}>최대 1분 정도 걸릴 수 있어요.</p>
          </div>
        </div>
      </div>
    );
  }

  function handleTabNavigate(n: WizardStep) { setWizardStep(n); setErrorMsg(null); }

  // ══════════════════════════════════════
  // 1단계: 떠나는 날
  // ══════════════════════════════════════
  if (wizardStep === 1) {
    const today = todayStr();
    const cb = departureDate && departureDate >= minDeparture ? completeBy(departureDate) : null;
    const talkDays = cb ? diffDays(today, cb) : null;
    const previewDays = cb ? diffDays(cb, departureDate) : 3;

    return (
      <div className={s.page}>
        <PageHeader role={role} onRoleChange={setRole} />
        <div className={s.body}>
          <div>
            <h1 className={s.pageTitle}>시작하기 전에 몇 가지만 알려 주세요</h1>
            <p className={s.pageLead}>발령일과 업무 문서만 있으면 돼요.</p>
          </div>

          <StepTabs wizardStep={wizardStep} handover={handover} onNavigate={handleTabNavigate} />

          <form onSubmit={goStep2} noValidate>
            <div className={s.card}>
              <h2 className={s.cardTitle}>언제 떠나세요?</h2>

              <div>
                <DatePicker
                  id="field-date"
                  ariaLabel="발령일"
                  value={departureDate}
                  min={minDeparture}
                  hasError={!!dateError}
                  onChange={(ymd) => {
                    setDepartureDate(ymd);
                    setDateError(null);
                  }}
                />
                {dateError && <p className={s.fieldError} style={{ marginTop: 6 }}>{dateError}</p>}
              </div>

              {cb && (
                <>
                  <div className={s.statBoxes}>
                    <div className={s.statBox}>
                      <span className={s.statLabel}>인수인계서 완성 목표</span>
                      <span className={s.statVal}>{formatKoreanDate(cb)}</span>
                    </div>
                    <div className={s.statBox}>
                      <span className={s.statLabel}>이야기 나눌 기간</span>
                      <span className={s.statVal}>{talkDays}일</span>
                    </div>
                    <div className={s.statBox}>
                      <span className={s.statLabel}>후임자가 미리 볼 기간</span>
                      <span className={s.statVal}>{previewDays}일</span>
                    </div>
                  </div>

                  <div className={s.timelineWrap}>
                    <div className={s.timelineBar}>
                      <div
                        className={s.timelineGreen}
                        style={{ flex: talkDays ?? 1 }}
                      >
                        이야기 나누는 {talkDays}일
                      </div>
                      <div
                        className={s.timelineGold}
                        style={{ flex: previewDays }}
                      >
                        후임자 미리보기 {previewDays}일
                      </div>
                    </div>
                    <div className={s.timelineLabels}>
                      <span>{today.slice(5).replace("-", ".")} 시작</span>
                      <span>{cb.slice(5).replace("-", ".")} 완성 목표</span>
                      <span>{departureDate.slice(5).replace("-", ".")} 발령</span>
                    </div>
                  </div>
                </>
              )}

              <div className={s.btnRow}>
                <NvButton type="submit" size="lg">
                  다음
                </NvButton>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // 2단계: 업무 문서
  // ══════════════════════════════════════
  if (wizardStep === 2) {
    return (
      <div className={s.page}>
        <PageHeader role={role} onRoleChange={setRole} />
        <div className={s.body}>
          <div>
            <h1 className={s.pageTitle}>시작하기 전에 몇 가지만 알려 주세요</h1>
            <p className={s.pageLead}>발령일과 업무 문서만 있으면 돼요.</p>
          </div>

          <StepTabs wizardStep={wizardStep} handover={handover} onNavigate={handleTabNavigate} />

          <div className={s.card}>
            <h2 className={s.cardTitle}>업무 문서를 올려 주세요</h2>
            <p className={s.hint}>
              업무분장표·매뉴얼 등을 올리면 맡은 업무를 자동으로 찾아요.
              문서가 없어도 다음 단계로 넘어갈 수 있어요.
            </p>

            {/* 이름 입력 (선택) */}
            <div className={s.fieldWrap}>
              <label className={s.fieldLabel} htmlFor="field-title">자리 이름 (선택)</label>
              <input
                id="field-title"
                className={s.input}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 복지 담당 주무관"
                maxLength={60}
                autoComplete="off"
              />
            </div>
            <div className={s.fieldWrap}>
              <label className={s.fieldLabel} htmlFor="field-owner">전임자 이름 (선택)</label>
              <input
                id="field-owner"
                className={s.input}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="예: 김국진"
                maxLength={40}
                autoComplete="off"
              />
            </div>

            <div
              className={`${s.drop} ${isDragOver ? s.dropOver : ""}`}
              onDragOver={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click(); }}
              aria-label="파일을 끌어다 놓거나 클릭해서 선택"
            >
              <svg className={s.dropIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M12 16V4M8 8l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M20 16v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2" strokeLinecap="round" />
              </svg>
              <span className={s.dropLabel}>파일을 여기에 끌어다 놓기</span>
              <span className={s.dropSub}>PDF · 한글(HWP/HWPX) · Word — 여러 개 가능</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.hwp,.hwpx,.docx"
                multiple
                onChange={handleFileChange}
                style={{ display: "none" }}
              />
            </div>

            {files.length > 0 && (
              <ul className={s.fileList}>
                {files.map((entry, i) => (
                  <li key={i} className={s.fileItem}>
                    <span className={s.fileExt}>{fileExt(entry.file.name)}</span>
                    <div className={s.fileInfo}>
                      <span className={s.fileName}>{entry.file.name}</span>
                    </div>
                    <select
                      className={s.kindSelect}
                      value={entry.kind}
                      onChange={(e) => setKind(i, e.target.value as HandoverDocumentKind)}
                      aria-label={`${entry.file.name} 종류`}
                    >
                      {(Object.entries(KIND_LABELS) as [HandoverDocumentKind, string][]).map(
                        ([v, label]) => <option key={v} value={v}>{label}</option>
                      )}
                    </select>
                    <button
                      type="button"
                      className={s.removeBtn}
                      onClick={() => removeFile(i)}
                      aria-label={`${entry.file.name} 제거`}
                    >×</button>
                  </li>
                ))}
              </ul>
            )}

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <div className={s.btnRow}>
              <NvButton variant="line" size="md" onClick={() => { setWizardStep(1); setErrorMsg(null); }}>
                ← 이전
              </NvButton>
              <NvButton size="lg" onClick={() => { setErrorMsg(null); setApiStep("uploading"); createMutation.mutate(); }}>
                {files.length > 0 ? `문서 ${files.length}개 분석 시작` : "문서 없이 계속하기"}
              </NvButton>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // 3단계: 맡은 업무
  // ══════════════════════════════════════
  if (wizardStep === 3 && handover) {
    return (
      <div className={s.page}>
        <PageHeader role={role} onRoleChange={setRole} />
        <div className={s.body}>
          <div>
            <h1 className={s.pageTitle}>시작하기 전에 몇 가지만 알려 주세요</h1>
            <p className={s.pageLead}>발령일과 업무 문서만 있으면 돼요.</p>
          </div>

          <StepTabs wizardStep={wizardStep} handover={handover} onNavigate={handleTabNavigate} />

          <div className={s.card}>
            <div>
              <h2 className={s.cardTitle}>이런 업무를 맡고 계시네요</h2>
              <p className={s.hint} style={{ marginTop: 4 }}>
                후임자가 가장 헷갈릴 업무를 위로 올려 주세요. 위에서부터 먼저 여쭤볼게요.
              </p>
            </div>

            {handover.documents.length > 0 && handover.documents.some(d => d.status === "failed") && (
              <div>
                {handover.documents.filter(d => d.status === "failed").map((doc) => (
                  <div key={doc.id} className={`${s.docRow} ${s.docFailed}`}>
                    <span>{doc.name}</span>
                    <span className={s.docFailedLabel}>읽지 못했어요</span>
                  </div>
                ))}
              </div>
            )}

            {handover.tasks_status === "failed" && handover.tasks.length === 0 && (
              <p className={s.hint}>문서에서 업무를 찾지 못했어요. 직접 추가해 주세요.</p>
            )}

            {handover.tasks.length > 0 && (
              <ul className={s.taskList}>
                {handover.tasks.map((t: HandoverTask, idx) => (
                  <li key={t.id} className={s.taskItem}>
                    <span className={s.taskDrag} aria-hidden>⠿</span>
                    <span className={s.taskNo}>{idx + 1}</span>
                    <div className={s.taskInfo}>
                      <span className={s.taskName}>{t.name}</span>
                    </div>
                    <button
                      type="button"
                      className={s.taskMoveBtn}
                      onClick={() => moveTask(t.id, -1)}
                      disabled={tasksMutation.isPending || idx === 0}
                      aria-label={`${t.name} 위로`}
                    >
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M4 10l4-4 4 4" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                    <button
                      type="button"
                      className={s.taskMoveBtn}
                      onClick={() => moveTask(t.id, 1)}
                      disabled={tasksMutation.isPending || idx === handover.tasks.length - 1}
                      aria-label={`${t.name} 아래로`}
                    >
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                    <button
                      type="button"
                      className={s.taskRemoveBtn}
                      onClick={() => removeTask(t.id)}
                      disabled={tasksMutation.isPending}
                      aria-label={`${t.name} 삭제`}
                    >
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M3 3l10 10M13 3L3 13" strokeLinecap="round"/></svg>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className={s.taskAddRow}>
              <input
                className={s.taskAddInput}
                placeholder="예) 건축 허가 사전 상담"
                value={newTaskName}
                onChange={(e) => setNewTaskName(e.target.value)}
                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter") { e.preventDefault(); addTask(); }
                }}
                disabled={tasksMutation.isPending}
                maxLength={60}
              />
              <NvButton
                variant="soft"
                size="md"
                onClick={addTask}
                disabled={!newTaskName.trim() || tasksMutation.isPending}
              >
                {tasksMutation.isPending ? "저장 중…" : "넣기"}
              </NvButton>
            </div>

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <div className={s.btnRow}>
              <NvButton variant="line" size="md" onClick={() => { setWizardStep(2); setErrorMsg(null); }}>
                이전
              </NvButton>
              <NvButton
                size="lg"
                disabled={handover.tasks.length === 0}
                onClick={() => { setErrorMsg(null); setWizardStep(4); }}
              >
                다음
              </NvButton>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════
  // 4단계: 여쭤볼 계획
  // ══════════════════════════════════════
  if (wizardStep === 4 && handover) {
    const plan = planMutation.data?.plan ?? handover.plan;
    const totalDays = plan.days;
    const finishDate = planMutation.data?.plan.finish_date ?? plan.finish_date;
    const daysArr = Array.from({ length: totalDays }, (_, i) => {
      const dateStr = addDays(handover.departure_date, -(totalDays - i));
      const isLate = dateStr > completeBy(handover.departure_date);
      return { dateStr, isLate };
    });

    return (
      <div className={s.page}>
        <PageHeader role={role} onRoleChange={setRole} />
        <div className={s.body}>
          <div>
            <h1 className={s.pageTitle}>시작하기 전에 몇 가지만 알려 주세요</h1>
            <p className={s.pageLead}>발령일과 업무 문서만 있으면 돼요.</p>
          </div>

          <StepTabs wizardStep={wizardStep} handover={handover} onNavigate={handleTabNavigate} />

          <div className={s.card}>
            <h2 className={s.cardTitle}>하루에 {questionsPerDay}가지씩 여쭤볼게요</h2>
            <p className={s.hint}>
              그러면 {finishDate ? formatKoreanDate(finishDate) : ""}에 다 채워져요.
              하루 8분쯤이면 돼요. 업무 {handover.tasks.length}개에 {plan.total_questions}가지를
              중요한 업무부터 나눠 뒀어요.
            </p>

            <div className={s.planRow}>
              <span className={s.planLabel}>하루에 여쭤볼 개수</span>
              <div className={s.stepper}>
                <button
                  type="button"
                  className={s.stepperBtn}
                  onClick={() => {
                    const next = Math.max(1, questionsPerDay - 1);
                    setQuestionsPerDay(next);
                    planMutation.mutate(next);
                  }}
                  aria-label="하루 질문 수 줄이기"
                  disabled={questionsPerDay <= 1 || planMutation.isPending}
                >−</button>
                <span className={s.stepperVal}>{questionsPerDay}가지</span>
                <button
                  type="button"
                  className={s.stepperBtn}
                  onClick={() => {
                    const next = Math.min(10, questionsPerDay + 1);
                    setQuestionsPerDay(next);
                    planMutation.mutate(next);
                  }}
                  aria-label="하루 질문 수 늘리기"
                  disabled={questionsPerDay >= 10 || planMutation.isPending}
                >+</button>
              </div>
            </div>

            {daysArr.length > 0 && (
              <div className={s.dayBars}>
                {daysArr.map(({ dateStr, isLate }) => (
                  <div key={dateStr} className={s.dayBarCol}>
                    <div className={`${s.dayBarFill} ${isLate ? s.dayBarFillLate : ""}`} />
                    <span className={s.dayBarLabel}>
                      {dateStr.slice(5).replace("-", ".")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <div className={s.btnRow}>
              <NvButton
                variant="line"
                size="md"
                onClick={() => { setWizardStep(3); setErrorMsg(null); }}
              >
                이전
              </NvButton>
              <NvButton
                size="lg"
                onClick={() => startMutation.mutate()}
                disabled={startMutation.isPending}
              >
                {startMutation.isPending ? "질문을 만들고 있어요…" : "이렇게 시작할게요"}
              </NvButton>
            </div>
            {startMutation.isPending && (
              <p className={s.hint} style={{ textAlign: "center" }}>최대 35초가 걸릴 수 있어요.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
