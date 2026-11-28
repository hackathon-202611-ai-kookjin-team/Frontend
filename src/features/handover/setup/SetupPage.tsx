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
import s from "./setup.module.css";

type WizardStep = 1 | 2 | 3 | 4;
type ApiStep = "idle" | "uploading" | "done";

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

const STEP_LABELS = ["떠나는 날", "업무 문서", "맡은 업무", "여쭤볼 계획"];

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const todayStr = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(
    new Date()
  );

function completeBy(departureDate: string): string {
  return addDays(departureDate, -3);
}

function fileExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toUpperCase() : "파일";
}

export function SetupPage() {
  const api = useApi();
  const navigate = useNavigate();

  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [apiStep, setApiStep] = useState<ApiStep>("idle");
  const [handover, setHandover] = useState<Handover | null>(null);

  // 1단계 필드
  const [title, setTitle] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [touched, setTouched] = useState(false);

  // 2단계 필드
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 3단계: 업무 직접 추가
  const [newTaskName, setNewTaskName] = useState("");

  // 4단계: 하루 질문 수 조절
  const [questionsPerDay, setQuestionsPerDay] = useState(0);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // POST /api/handovers
  const createMutation = useMutation({
    mutationFn: () =>
      api.createHandover({
        title: title.trim(),
        owner_name: ownerName.trim(),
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
      setErrorMsg(
        e instanceof ApiError ? e.message : "계획을 저장하지 못했어요."
      );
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
      setErrorMsg(
        e instanceof ApiError ? e.message : "업무를 저장하지 못했어요."
      );
    },
  });

  // POST /api/handovers/{id}/start
  const startMutation = useMutation({
    mutationFn: () => api.startHandover(handover!.id),
    onSuccess: () => {
      navigate(`/handover/${handover!.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "NO_TASKS") {
        setErrorMsg("업무가 하나 이상 있어야 시작할 수 있어요.");
      } else if (e instanceof ApiError && e.code === "ALREADY_STARTED") {
        navigate(`/handover/${handover!.id}`);
      } else {
        setErrorMsg(
          e instanceof ApiError
            ? e.message
            : "시작하는 중 오류가 생겼어요. 다시 시도해 주세요."
        );
      }
    },
  });

  // ── 파일 추가 ──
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

  function removeFile(i: number) {
    setFiles((prev) => prev.filter((_, idx) => idx !== i));
  }

  function setKind(i: number, kind: HandoverDocumentKind) {
    setFiles((prev) =>
      prev.map((f, idx) => (idx === i ? { ...f, kind } : f))
    );
  }

  // ── 유효성 검사 ──
  const minDeparture = addDays(todayStr(), 4);
  const titleError =
    touched && !title.trim() ? "자리 이름을 입력해 주세요." : null;
  const ownerError =
    touched && !ownerName.trim() ? "전임자 이름을 입력해 주세요." : null;
  const dateError =
    touched && !departureDate
      ? "발령일을 골라 주세요."
      : touched && departureDate < minDeparture
        ? "발령일은 오늘부터 4일 뒤 이후로 골라 주세요."
        : null;

  // ── 1단계 → 2단계 ──
  function goStep2(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!title.trim() || !ownerName.trim() || !departureDate) return;
    if (departureDate < minDeparture) return;
    setErrorMsg(null);
    setWizardStep(2);
  }

  // ── 2단계 → 업로드 → 3단계 ──
  function goUpload() {
    setErrorMsg(null);
    setApiStep("uploading");
    createMutation.mutate();
  }

  // ── 3단계: 업무 추가 ──
  function addTask() {
    const name = newTaskName.trim();
    if (!name || !handover) return;
    const existing = handover.tasks.map((t) => ({ id: t.id, name: t.name }));
    tasksMutation.mutate([...existing, { id: null, name }]);
  }

  function removeTask(taskId: string) {
    if (!handover) return;
    const remaining = handover.tasks
      .filter((t) => t.id !== taskId)
      .map((t) => ({ id: t.id, name: t.name }));
    tasksMutation.mutate(remaining);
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

  // ── 4단계: 계획 적용 ──
  function applyPlan() {
    if (!handover) return;
    planMutation.mutate(questionsPerDay);
  }

  // ── 로딩 화면 ──
  if (apiStep === "uploading") {
    return (
      <div className={s.page}>
        <header className={s.topbar}>
          <LogoLockup height={22} />
        </header>
        <div className={s.loadingWrap}>
          <div className={s.loadingDots}>
            <span /><span /><span />
          </div>
          <div>
            <p className={s.loadingLabel}>문서를 읽고 있어요</p>
            <p className={s.loadingSub}>최대 1분 정도 걸릴 수 있어요.</p>
          </div>
        </div>
      </div>
    );
  }

  // ── 단계 표시기 ──
  const StepBar = () => (
    <div className={s.steps}>
      {STEP_LABELS.map((label, i) => {
        const n = (i + 1) as WizardStep;
        const cls =
          n === wizardStep
            ? `${s.step} ${s.stepCurrent}`
            : n < wizardStep
              ? `${s.step} ${s.stepDone}`
              : s.step;
        return (
          <span key={label} className={cls}>
            {n < wizardStep ? "✓" : n}
          </span>
        );
      })}
    </div>
  );

  // ══════════════════════════════════════
  // 1단계: 떠나는 날
  // ══════════════════════════════════════
  if (wizardStep === 1) {
    return (
      <div className={s.page}>
        <header className={s.topbar}>
          <LogoLockup height={22} />
          <StepBar />
        </header>
        <main className={s.main}>
          <form className={s.inner} onSubmit={goStep2} noValidate>
            <div>
              <h1 className={s.bigQ}>떠나는 날이 언제예요?</h1>
              <p className={s.lead}>
                발령일을 알려 주시면 완료 목표일을 자동으로 잡아 드려요.
              </p>
            </div>

            <div className={s.card}>
              <div className={s.fieldWrap}>
                <label className={s.fieldLabel} htmlFor="field-title">
                  자리 이름
                </label>
                <input
                  id="field-title"
                  className={s.input}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 복지 담당 주무관"
                  maxLength={60}
                  autoComplete="off"
                />
                {titleError && (
                  <span className={s.fieldError}>{titleError}</span>
                )}
              </div>

              <div className={s.fieldWrap}>
                <label className={s.fieldLabel} htmlFor="field-owner">
                  전임자 이름
                </label>
                <input
                  id="field-owner"
                  className={s.input}
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="예: 김국진"
                  maxLength={40}
                  autoComplete="off"
                />
                {ownerError && (
                  <span className={s.fieldError}>{ownerError}</span>
                )}
              </div>

              <div className={s.fieldWrap}>
                <label className={s.fieldLabel} htmlFor="field-date">
                  발령일
                </label>
                <input
                  id="field-date"
                  className={`${s.input} ${s.inputDate}`}
                  type="date"
                  value={departureDate}
                  min={minDeparture}
                  onChange={(e) => setDepartureDate(e.target.value)}
                />
                {dateError ? (
                  <span className={s.fieldError}>{dateError}</span>
                ) : (
                  <span className={s.fieldHint}>
                    발령 3일 전까지 인터뷰를 마쳐요.
                  </span>
                )}
              </div>
            </div>

            {departureDate && departureDate >= minDeparture && (
              <div className={s.facts}>
                <div className={s.fact}>
                  <span className={s.factLabel}>발령일</span>
                  <span className={s.factVal}>{departureDate}</span>
                </div>
                <div className={s.fact}>
                  <span className={s.factLabel}>완료 목표일</span>
                  <span className={s.factVal}>{completeBy(departureDate)}</span>
                </div>
              </div>
            )}

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <NvButton type="submit" size="lg" block>
              다음 — 업무 문서 →
            </NvButton>
          </form>
        </main>
      </div>
    );
  }

  // ══════════════════════════════════════
  // 2단계: 업무 문서
  // ══════════════════════════════════════
  if (wizardStep === 2) {
    return (
      <div className={s.page}>
        <header className={s.topbar}>
          <LogoLockup height={22} />
          <StepBar />
        </header>
        <main className={s.main}>
          <div className={s.inner}>
            <div>
              <h1 className={s.bigQ}>업무 문서를 올려 주세요</h1>
              <p className={s.lead}>
                업무분장표·매뉴얼 등을 올리면 맡은 업무를 자동으로 찾아요.
                문서가 없어도 다음 단계로 넘어갈 수 있어요.
              </p>
            </div>

            <div
              className={`${s.drop} ${isDragOver ? s.dropOver : ""}`}
              onDragOver={(e: DragEvent<HTMLDivElement>) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ")
                  fileInputRef.current?.click();
              }}
              aria-label="파일을 끌어다 놓거나 클릭해서 선택"
            >
              <svg
                className={s.dropIcon}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden
              >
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
                      onChange={(e) =>
                        setKind(i, e.target.value as HandoverDocumentKind)
                      }
                      aria-label={`${entry.file.name} 종류`}
                    >
                      {(
                        Object.entries(KIND_LABELS) as [
                          HandoverDocumentKind,
                          string,
                        ][]
                      ).map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={s.removeBtn}
                      onClick={() => removeFile(i)}
                      aria-label={`${entry.file.name} 제거`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <div style={{ display: "grid", gap: "10px" }}>
              <NvButton size="lg" block onClick={goUpload}>
                {files.length > 0
                  ? `문서 ${files.length}개 분석 시작 →`
                  : "문서 없이 계속하기 →"}
              </NvButton>
              <NvButton
                variant="line"
                size="md"
                block
                onClick={() => {
                  setWizardStep(1);
                  setErrorMsg(null);
                }}
              >
                ← 이전
              </NvButton>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ══════════════════════════════════════
  // 3단계: 맡은 업무
  // ══════════════════════════════════════
  if (wizardStep === 3 && handover) {
    return (
      <div className={s.page}>
        <header className={s.topbar}>
          <LogoLockup height={22} />
          <StepBar />
        </header>
        <main className={s.main}>
          <div className={s.inner}>
            <div>
              <h1 className={s.bigQ}>맡은 업무를 확인해 주세요</h1>
              <p className={s.lead}>
                문서에서 찾은 업무예요. 순서를 바꾸거나 직접 추가할 수 있어요.
              </p>
            </div>

            {/* 문서 처리 결과 */}
            {handover.documents.length > 0 && (
              <div className={s.card}>
                <span className={s.cardTitle}>문서 처리 결과</span>
                {handover.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className={`${s.docRow} ${doc.status === "failed" ? s.docFailed : ""}`}
                  >
                    <span>{doc.name}</span>
                    {doc.status === "failed" && (
                      <span className={s.docFailedLabel}>읽지 못했어요</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 업무 목록 */}
            <div className={s.card}>
              <span className={s.cardTitle}>
                업무 목록 ({handover.tasks.length}개)
              </span>

              {handover.tasks_status === "failed" &&
                handover.tasks.length === 0 && (
                  <p className={s.hint}>
                    문서에서 업무를 찾지 못했어요. 직접 추가해 주세요.
                  </p>
                )}

              {handover.tasks.length > 0 && (
                <ul className={s.taskList}>
                  {handover.tasks.map((t: HandoverTask, idx) => (
                    <li key={t.id} className={s.taskItem}>
                      <span className={s.taskNo}>{idx + 1}</span>
                      <span className={s.taskName}>{t.name}</span>
                      <button
                        type="button"
                        className={s.removeBtn}
                        onClick={() => moveTask(t.id, -1)}
                        disabled={
                          tasksMutation.isPending || idx === 0
                        }
                        aria-label={`${t.name} 위로`}
                        style={{ fontSize: "14px" }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={s.removeBtn}
                        onClick={() => moveTask(t.id, 1)}
                        disabled={
                          tasksMutation.isPending ||
                          idx === handover.tasks.length - 1
                        }
                        aria-label={`${t.name} 아래로`}
                        style={{ fontSize: "14px" }}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={s.removeBtn}
                        onClick={() => removeTask(t.id)}
                        disabled={tasksMutation.isPending}
                        aria-label={`${t.name} 삭제`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className={s.taskAddRow}>
                <input
                  className={s.taskAddInput}
                  placeholder="업무 이름 (예: 민원 접수·처리)"
                  value={newTaskName}
                  onChange={(e) => setNewTaskName(e.target.value)}
                  onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTask();
                    }
                  }}
                  disabled={tasksMutation.isPending}
                  maxLength={60}
                />
                <NvButton
                  variant="soft"
                  size="sm"
                  onClick={addTask}
                  disabled={!newTaskName.trim() || tasksMutation.isPending}
                >
                  {tasksMutation.isPending ? "저장 중…" : "추가"}
                </NvButton>
              </div>
            </div>

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <div style={{ display: "grid", gap: "10px" }}>
              <NvButton
                size="lg"
                block
                disabled={handover.tasks.length === 0}
                onClick={() => {
                  setErrorMsg(null);
                  setWizardStep(4);
                }}
              >
                다음 — 여쭤볼 계획 →
              </NvButton>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ══════════════════════════════════════
  // 4단계: 여쭤볼 계획
  // ══════════════════════════════════════
  if (wizardStep === 4 && handover) {
    const plan =
      planMutation.data?.plan ?? handover.plan;
    const totalDays = plan.days;
    const perDay = questionsPerDay;
    const daysArr = Array.from({ length: totalDays }, (_, i) => {
      const dateStr = addDays(handover.departure_date, -(totalDays - i));
      const isLate =
        dateStr > completeBy(handover.departure_date);
      return { dateStr, isLate, count: perDay };
    });
    const maxCount = Math.max(...daysArr.map((d) => d.count), 1);

    return (
      <div className={s.page}>
        <header className={s.topbar}>
          <LogoLockup height={22} />
          <StepBar />
        </header>
        <main className={s.main}>
          <div className={s.inner}>
            <div>
              <h1 className={s.bigQ}>하루에 몇 가지씩 여쭤볼까요?</h1>
              <p className={s.lead}>
                총 {plan.total_questions}개 질문 · {plan.days}일 ·
                완료 예상일{" "}
                <strong>
                  {planMutation.data?.plan.finish_date ?? plan.finish_date}
                </strong>
              </p>
            </div>

            <div className={s.card}>
              <span className={s.cardTitle}>하루 질문 수</span>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  flexWrap: "wrap",
                }}
              >
                <div className={s.stepper}>
                  <button
                    type="button"
                    className={s.stepperBtn}
                    onClick={() =>
                      setQuestionsPerDay((n) => Math.max(1, n - 1))
                    }
                    aria-label="하루 질문 수 줄이기"
                    disabled={questionsPerDay <= 1}
                  >
                    −
                  </button>
                  <span className={s.stepperVal}>{questionsPerDay}</span>
                  <button
                    type="button"
                    className={s.stepperBtn}
                    onClick={() =>
                      setQuestionsPerDay((n) => Math.min(10, n + 1))
                    }
                    aria-label="하루 질문 수 늘리기"
                    disabled={questionsPerDay >= 10}
                  >
                    +
                  </button>
                </div>
                <NvButton
                  variant="soft"
                  size="sm"
                  onClick={applyPlan}
                  disabled={
                    planMutation.isPending ||
                    questionsPerDay === handover.plan.questions_per_day
                  }
                >
                  {planMutation.isPending ? "저장 중…" : "적용"}
                </NvButton>
              </div>

              {/* 날별 막대 그래프 */}
              {daysArr.length > 0 && (
                <div className={s.dayBars}>
                  {daysArr.map(({ dateStr, isLate, count }) => (
                    <div key={dateStr} className={s.dayBarCol}>
                      <div
                        className={`${s.dayBarFill} ${isLate ? s.dayBarFillLate : ""}`}
                        style={{
                          height: `${Math.round((count / maxCount) * 56) + 4}px`,
                        }}
                      />
                      <span className={s.dayBarLabel}>
                        {dateStr.slice(5).replace("-", "/")}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <p className={s.hint}>
                권장: 하루 {handover.plan.suggested_per_day}개
              </p>
            </div>

            {errorMsg && <p className={s.err}>{errorMsg}</p>}

            <NvButton
              size="lg"
              block
              onClick={() => startMutation.mutate()}
              disabled={startMutation.isPending}
            >
              {startMutation.isPending
                ? "질문을 만들고 있어요…"
                : "인수인계 시작하기"}
            </NvButton>
            {startMutation.isPending && (
              <p className={s.hint} style={{ textAlign: "center" }}>
                최대 35초가 걸릴 수 있어요.
              </p>
            )}

            <NvButton
              variant="line"
              size="sm"
              block
              onClick={() => {
                setWizardStep(3);
                setErrorMsg(null);
              }}
            >
              ← 업무 목록으로
            </NvButton>
          </div>
        </main>
      </div>
    );
  }

  return null;
}
