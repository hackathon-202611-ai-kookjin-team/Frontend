import { useState, useRef, type FormEvent, type ChangeEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import type {
  Handover,
  HandoverDocumentKind,
  HandoverTask,
} from "@/domain/types";
import { ApiError } from "@/services/api/ExplainApi";
import { useApi } from "@/services/ServicesContext";
import { Button, Field, Loading, TopBar, inputClass } from "@/shared/ui";
import s from "./setup.module.css";

type Step = "setup" | "uploading" | "result";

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

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const todayStr = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

function completeBy(departureDate: string): string {
  return addDays(departureDate, -3);
}

export function SetupPage() {
  const api = useApi();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>("setup");
  const [handover, setHandover] = useState<Handover | null>(null);

  // setup 단계 필드
  const [title, setTitle] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [touched, setTouched] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // result 단계: 하루 질문 수 조정
  const [questionsPerDay, setQuestionsPerDay] = useState(0);

  // result 단계: 업무 직접 추가
  const [newTaskName, setNewTaskName] = useState("");

  // 오류 메시지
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
      setStep("result");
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
      setStep("setup");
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
          e instanceof ApiError ? e.message : "시작하는 중 오류가 생겼어요. 다시 시도해 주세요."
        );
      }
    },
  });

  // ── 파일 추가 ──
  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    if (!picked.length) return;
    setFiles((prev) => [
      ...prev,
      ...picked.map((f) => ({ file: f, kind: "other" as HandoverDocumentKind })),
    ]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removeFile(i: number) {
    setFiles((prev) => prev.filter((_, idx) => idx !== i));
  }

  function setKind(i: number, kind: HandoverDocumentKind) {
    setFiles((prev) => prev.map((f, idx) => (idx === i ? { ...f, kind } : f)));
  }

  // ── setup 제출 ──
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!title.trim() || !ownerName.trim() || !departureDate) return;
    setErrorMsg(null);
    setStep("uploading");
    createMutation.mutate();
  }

  // ── 유효성 검사 메시지 ──
  const minDeparture = addDays(todayStr(), 4);
  const titleError = touched && !title.trim() ? "자리 이름을 입력해 주세요." : null;
  const ownerError = touched && !ownerName.trim() ? "전임자 이름을 입력해 주세요." : null;
  const dateError =
    touched && !departureDate
      ? "발령일을 골라 주세요."
      : touched && departureDate < minDeparture
        ? "발령일은 오늘부터 4일 뒤 이후로 골라 주세요."
        : null;

  // ── 계획 조정 debounce 없이 버튼으로 처리 ──
  function applyPlan() {
    if (!handover) return;
    planMutation.mutate(questionsPerDay);
  }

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

  // ─────────────────────────────────────────────────
  if (step === "uploading") {
    return (
      <div className={s.page}>
        <TopBar brandTo="/handover" />
        <Loading label="문서를 읽고 있어요" />
      </div>
    );
  }

  if (step === "result" && handover) {
    return (
      <div className={s.page}>
        <TopBar brandTo="/handover" />
        <div className={s.form}>
          <div>
            <h1 className={s.h1}>{handover.title}</h1>
            <p className={s.lead}>
              완료 목표일: <strong>{handover.complete_by}</strong>
            </p>
          </div>

          {/* 문서 결과 */}
          <section className={s.group}>
            <legend className={s.legend}>문서 결과</legend>
            {handover.documents.map((doc) => (
              <div
                key={doc.id}
                className={`${s.docRow} ${doc.status === "failed" ? s.docFailed : ""}`}
              >
                <span>{doc.name}</span>
                {doc.status === "failed" && (
                  <span className={s.error}>읽지 못했어요</span>
                )}
              </div>
            ))}
          </section>

          {/* 업무 목록 */}
          <section className={s.group}>
            <legend className={s.legend}>
              업무 목록 ({handover.tasks.length}개)
            </legend>
            {handover.tasks_status === "failed" && handover.tasks.length === 0 && (
              <p className={s.hint}>문서에서 업무를 찾지 못했어요. 직접 추가해 주세요.</p>
            )}
            {handover.tasks.length > 0 && (
              <ul className={s.taskList}>
                {handover.tasks.map((t: HandoverTask) => (
                  <li key={t.id} className={s.taskItem}>
                    <span className={s.taskOrder}>{t.order}</span>
                    <span className={s.taskName}>{t.name}</span>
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
                className={inputClass}
                placeholder="업무 이름 (예: 민원 접수·처리)"
                value={newTaskName}
                onChange={(e) => setNewTaskName(e.target.value)}
                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter") { e.preventDefault(); addTask(); }
                }}
                disabled={tasksMutation.isPending}
                maxLength={60}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addTask}
                disabled={!newTaskName.trim() || tasksMutation.isPending}
              >
                {tasksMutation.isPending ? "저장 중…" : "추가"}
              </Button>
            </div>
          </section>

          {/* 계획 조정 */}
          <section className={s.group}>
            <legend className={s.legend}>하루 질문 수</legend>
            <p className={s.hint}>
              권장: 하루 {handover.plan.suggested_per_day}개 · 총{" "}
              {handover.plan.total_questions}개 질문 ·{" "}
              {handover.plan.days}일 · 완료 예상일{" "}
              {planMutation.data?.plan.finish_date ?? handover.plan.finish_date}
            </p>
            <div className={s.planRow}>
              <button
                type="button"
                className={s.planBtn}
                onClick={() => setQuestionsPerDay((n) => Math.max(1, n - 1))}
                aria-label="하루 질문 수 줄이기"
                disabled={questionsPerDay <= 1}
              >
                −
              </button>
              <span className={s.planNum}>{questionsPerDay}</span>
              <button
                type="button"
                className={s.planBtn}
                onClick={() => setQuestionsPerDay((n) => Math.min(10, n + 1))}
                aria-label="하루 질문 수 늘리기"
                disabled={questionsPerDay >= 10}
              >
                +
              </button>
              <Button
                variant="secondary"
                size="sm"
                onClick={applyPlan}
                disabled={
                  planMutation.isPending ||
                  questionsPerDay === handover.plan.questions_per_day
                }
              >
                {planMutation.isPending ? "저장 중…" : "적용"}
              </Button>
            </div>
          </section>

          {errorMsg && <p className={s.error}>{errorMsg}</p>}
          {startMutation.isError && (
            <p className={s.error}>
              {startMutation.error instanceof ApiError
                ? startMutation.error.message
                : "시작하는 중 오류가 생겼어요."}
            </p>
          )}

          <Button
            size="lg"
            block
            onClick={() => startMutation.mutate()}
            disabled={startMutation.isPending}
          >
            {startMutation.isPending ? "질문을 만들고 있어요…" : "시작"}
          </Button>
          {startMutation.isPending && (
            <p className={s.hint} style={{ textAlign: "center" }}>
              최대 35초가 걸릴 수 있어요.
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── step === "setup" ──
  return (
    <div className={s.page}>
      <TopBar brandTo="/handover" />
      <form className={s.form} onSubmit={onSubmit} noValidate>
        <div>
          <h1 className={s.h1}>인수인계 시작하기</h1>
          <p className={s.lead}>
            발령일과 문서를 넣으면 AI가 질문 목록을 만들어 드려요.
          </p>
        </div>

        <Field label="자리 이름" error={titleError}>
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="예: 복지 담당 주무관"
            maxLength={60}
            autoComplete="off"
          />
        </Field>

        <Field label="전임자 이름" error={ownerError}>
          <input
            className={inputClass}
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="예: 김국진"
            maxLength={40}
            autoComplete="off"
          />
        </Field>

        <Field
          label="발령일"
          hint={
            departureDate
              ? `완료 목표일: ${completeBy(departureDate)}`
              : "발령 3일 전까지 인터뷰를 마쳐요."
          }
          error={dateError}
        >
          <input
            className={inputClass}
            type="date"
            value={departureDate}
            min={minDeparture}
            onChange={(e) => setDepartureDate(e.target.value)}
          />
        </Field>

        <fieldset className={s.group}>
          <legend className={s.legend}>문서 올리기 (선택)</legend>
          <label className={s.drop}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.hwp,.hwpx,.docx"
              multiple
              onChange={handleFileChange}
              className="visually-hidden"
            />
            <b>파일을 여기에 끌어다 놓기</b>
            <span>PDF · 한글(HWP/HWPX) · Word — 여러 개 가능</span>
          </label>

          {files.length > 0 && (
            <ul className={s.fileList}>
              {files.map((entry, i) => (
                <li key={i} className={s.fileItem}>
                  <span className={s.fileName}>{entry.file.name}</span>
                  <select
                    className={s.kindSelect}
                    value={entry.kind}
                    onChange={(e) =>
                      setKind(i, e.target.value as HandoverDocumentKind)
                    }
                    aria-label={`${entry.file.name} 종류`}
                  >
                    {(
                      Object.entries(KIND_LABELS) as [HandoverDocumentKind, string][]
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
        </fieldset>

        {errorMsg && <p className={s.error}>{errorMsg}</p>}

        <Button type="submit" size="lg" block>
          문서 분석 시작
        </Button>
      </form>
    </div>
  );
}
