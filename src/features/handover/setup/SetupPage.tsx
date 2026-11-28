import { Fragment, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import type { Handover, HandoverDocumentKind } from "@/domain/types";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { ApiError } from "@/services/api/ExplainApi";
import { useApi } from "@/services/ServicesContext";

/*
 * 시작 설정(`/handover/new`) — 시안 `obTop` + `vSetup`(depCard·filesCard·tasksCard·planCard)을 그대로 옮겼다.
 * 클래스는 시안 CSS(webview.css)의 이름을 그대로 쓴다.
 *  1단계 떠나는 날: 자리 이름·이름·발령일(오늘+4일 이후, 한국 시간)
 *  2단계 업무 문서: 고른 문서로 createHandover(문서 변환·업무 뽑기를 기다리는 동안 3단계에 뼈대)
 *  3단계 맡은 업무: updateHandoverTasks(이름 고치기·빼기·순서, 끌어 옮기기). 문서 없이면 이름을 모아 task_names로 createHandover
 *  4단계 여쭤볼 계획: updateHandoverPlan(1~10) → startHandover → 홈(`/handover/:id`)
 */

type Step = 1 | 2 | 3 | 4;

interface FileEntry {
  file: File;
  kind: HandoverDocumentKind;
}

interface TaskDraft {
  id: string | null;
  name: string;
  source: "document" | "manual";
}

const STEP_NAMES = ["떠나는 날", "업무 문서", "맡은 업무", "여쭤볼 계획"] as const;
const PREVIEW_DAYS = 3;
const MIN_PER_DAY = 1;
const MAX_PER_DAY = 10;

const KIND_LABELS: Record<HandoverDocumentKind, string> = {
  duty_table: "업무분장표",
  manual: "매뉴얼",
  previous_handover: "지난 인수인계서",
  memo_list: "공문·메모 목록",
  complaint_log: "민원 기록",
  law: "법령·규정",
  other: "올려 주신 문서",
};

/* ── 날짜(모두 한국 시간 YYYY-MM-DD 문자열) ── */
const todayKst = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
const toUtc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
function addDays(ymd: string, n: number): string {
  const d = toUtc(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const dayDiff = (a: string, b: string) => Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 864e5);
function fmtD(ymd: string): string {
  const d = toUtc(ymd);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${"일월화수목금토"[d.getUTCDay()]})`;
}
function fmtS(ymd: string): string {
  const d = toUtc(ymd);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()}`;
}

function guessKind(name: string): HandoverDocumentKind {
  if (/분장/.test(name)) return "duty_table";
  if (/인수인계/.test(name)) return "previous_handover";
  if (/매뉴얼|지침|안내|편람/.test(name)) return "manual";
  if (/공문|메모|목록/.test(name)) return "memo_list";
  if (/민원/.test(name)) return "complaint_log";
  if (/법|조례|규정|규칙/.test(name)) return "law";
  return "other";
}
const extOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toUpperCase() : "파일");
const sizeOf = (f: File) => `${Math.max(1, Math.round(f.size / 1024))}KB`;

/* ── 시안 아이콘(`I`)·로고(`LOGO`) ── */
function Svg({ d }: { d: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d}
    </svg>
  );
}
const IconUp = () => <Svg d={<path d="M6 15l6-6 6 6" />} />;
const IconDown = () => <Svg d={<path d="M6 9l6 6 6-6" />} />;
const IconX = () => <Svg d={<path d="M6 6l12 12M18 6L6 18" />} />;
const IconUp2 = () => <Svg d={<path d="M12 16V4M7 9l5-5 5 5M4 20h16" />} />;
const IconGrip = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
  </svg>
);
const Logo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <rect className="lg-back" x="4" y="7" width="24" height="31" rx="6.5" />
    <rect className="lg-front" x="18" y="11" width="25" height="31" rx="6.5" />
    <path className="lg-line" d="M24.5 20.5h12.5M24.5 26.5h12.5M24.5 32.5h7.5" />
  </svg>
);

export function SetupPage() {
  const api = useApi();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>(1);
  const [handover, setHandover] = useState<Handover | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1단계
  const [title, setTitle] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [dep, setDep] = useState("");
  const [touched, setTouched] = useState(false);

  // 2단계
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [dropOver, setDropOver] = useState(false);
  const [noDocs, setNoDocs] = useState(false);

  // 3단계: 만들기 전(문서 없이)에는 여기에 모은다. 만든 뒤에는 handover.tasks가 기준.
  const [localTasks, setLocalTasks] = useState<TaskDraft[]>([]);
  const [nameDrafts, setNameDrafts] = useState<Record<number, string>>({});
  const [newTask, setNewTask] = useState("");
  const dragFrom = useRef<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  // 4단계
  const [perDay, setPerDay] = useState(0);

  const [seeding, setSeeding] = useState(false);

  const today = todayKst();
  const minDep = addDays(today, 4);
  const depOk = !!dep && dep >= minDep;
  const namesOk = !!title.trim() && !!ownerName.trim();

  const tasks: TaskDraft[] = handover
    ? handover.tasks.map((t) => ({ id: t.id, name: t.name, source: t.source }))
    : localTasks;

  const startedAway = (e: unknown) => {
    if (e instanceof ApiError && e.code === "ALREADY_STARTED" && handover) {
      navigate(`/handover/${encodeURIComponent(handover.id)}`);
      return true;
    }
    return false;
  };

  // POST /api/handovers — 문서가 있으면 변환·업무 뽑기를 기다린다(약 30초).
  const createMutation = useMutation({
    mutationFn: (taskNames: string[] | undefined) =>
      api.createHandover({
        title: title.trim(),
        owner_name: ownerName.trim(),
        departure_date: dep,
        files: taskNames ? [] : files.map((f) => f.file),
        kinds: taskNames ? [] : files.map((f) => f.kind),
        ...(taskNames ? { task_names: taskNames } : {}),
      }),
    onSuccess: (data, taskNames) => {
      setHandover(data);
      setPerDay(data.plan.questions_per_day);
      setNameDrafts({});
      setErrorMsg(null);
      if (taskNames) setStep(4);
    },
    onError: (e, taskNames) => {
      if (e instanceof ApiError && e.code === "DEPARTURE_TOO_SOON") {
        setErrorMsg("발령일은 오늘부터 4일 뒤 이후로 골라 주세요.");
        setStep(1);
        return;
      }
      setErrorMsg(handoverErrorMessage(e));
      setStep(taskNames ? 3 : 2);
    },
  });

  // PUT /api/handovers/{id}/tasks
  const tasksMutation = useMutation({
    mutationFn: (next: { id: string | null; name: string }[]) => api.updateHandoverTasks(handover!.id, { tasks: next }),
    onSuccess: (data) => {
      setHandover(data);
      setNameDrafts({});
      setErrorMsg(null);
    },
    onError: (e) => {
      if (!startedAway(e)) setErrorMsg(handoverErrorMessage(e));
    },
  });

  // PUT /api/handovers/{id}/plan
  const planMutation = useMutation({
    mutationFn: (n: number) => api.updateHandoverPlan(handover!.id, { questions_per_day: n }),
    onSuccess: (data) => {
      setHandover(data);
      setPerDay(data.plan.questions_per_day);
      setErrorMsg(null);
    },
    onError: (e) => {
      setPerDay(handover?.plan.questions_per_day ?? perDay);
      setErrorMsg(handoverErrorMessage(e));
    },
  });

  // POST /api/handovers/{id}/start — 질문을 다 만들 때까지 기다린다(약 35초).
  const startMutation = useMutation({
    mutationFn: () => api.startHandover(handover!.id),
    onSuccess: () => navigate(`/handover/${encodeURIComponent(handover!.id)}`),
    onError: (e) => {
      if (startedAway(e)) return;
      if (e instanceof ApiError && e.code === "NO_TASKS") setErrorMsg("업무가 하나 이상 있어야 시작할 수 있어요.");
      else setErrorMsg(handoverErrorMessage(e));
    },
  });

  const creating = createMutation.isPending;
  const busyTasks = tasksMutation.isPending || creating;

  /* ── 단계 이동 ── */
  function go(n: Step) {
    setErrorMsg(null);
    setStep(n);
  }
  function canGo(n: Step): boolean {
    if (n === 1) return !handover && !creating;
    if (n === 2) return !handover && !creating && depOk && namesOk;
    if (n === 3) return !!handover || creating || (noDocs && depOk && namesOk);
    return !!handover && handover.tasks.length > 0;
  }
  function next1() {
    setTouched(true);
    if (!depOk || !namesOk) return;
    go(2);
  }

  /* ── 문서 ── */
  function addFiles(list: File[]) {
    if (!list.length) return;
    setFiles((prev) => [...prev, ...list.map((file) => ({ file, kind: guessKind(file.name) }))]);
    setNoDocs(false);
  }
  function onPick(e: ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(e.target.files ?? []));
    e.target.value = "";
  }
  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDropOver(false);
    addFiles(Array.from(e.dataTransfer.files));
  }
  function toTasks() {
    setNoDocs(false);
    go(3);
    createMutation.mutate(undefined);
  }
  function chooseNoDocs() {
    setNoDocs(true);
    go(3);
    setTimeout(() => document.getElementById("newTask")?.focus(), 0);
  }

  /* ── 업무 ── */
  function commitTasks(next: TaskDraft[]) {
    if (handover) tasksMutation.mutate(next.map((t) => ({ id: t.id, name: t.name })));
    else setLocalTasks(next);
  }
  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= tasks.length) return;
    const next = [...tasks];
    const [t] = next.splice(from, 1);
    next.splice(to, 0, t!);
    commitTasks(next);
  }
  function removeTask(i: number) {
    commitTasks(tasks.filter((_, k) => k !== i));
  }
  function renameTask(i: number) {
    const draft = nameDrafts[i];
    if (draft === undefined) return;
    const name = draft.trim();
    if (!name || name === tasks[i]!.name) {
      setNameDrafts((d) => {
        const { [i]: _drop, ...rest } = d;
        return rest;
      });
      return;
    }
    commitTasks(tasks.map((t, k) => (k === i ? { ...t, name } : t)));
    if (!handover) setNameDrafts({});
  }
  function addTask(e: FormEvent) {
    e.preventDefault();
    const name = newTask.trim();
    if (!name) return;
    commitTasks([...tasks, { id: null, name, source: "manual" }]);
    setNewTask("");
  }
  function next3() {
    if (handover) return go(4);
    // 문서 없이: 모은 업무 이름으로 만든다.
    setErrorMsg(null);
    createMutation.mutate(localTasks.map((t) => t.name));
  }

  /* ── 계획 ── */
  function changePer(d: number) {
    const n = Math.min(MAX_PER_DAY, Math.max(MIN_PER_DAY, perDay + d));
    if (n === perDay || !handover) return;
    setPerDay(n);
    planMutation.mutate(n);
  }

  /* ── 후임자(시연) ── */
  async function openSuccessorDemo() {
    if (seeding) return;
    setSeeding(true);
    try {
      const h = await api.seedHandoverDemo(true);
      navigate(`/handover/${encodeURIComponent(h.id)}/successor`);
    } catch (e) {
      setErrorMsg(handoverErrorMessage(e));
      setSeeding(false);
    }
  }

  const err = errorMsg ? <p className="err" role="alert">{errorMsg}</p> : null;

  /* ── 1단계: 떠나는 날 ── */
  function depCard() {
    const completeBy = dep ? addDays(dep, -PREVIEW_DAYS) : "";
    const cd = dep ? dayDiff(today, completeBy) + 1 : 0;
    const dd = dep ? dayDiff(today, dep) + 1 : 0;
    const titleErr = touched && !title.trim() ? "자리 이름을 입력해 주세요." : null;
    const ownerErr = touched && !ownerName.trim() ? "전임자 이름을 입력해 주세요." : null;
    return (
      <div className="card">
        <p className="big-q">언제 떠나세요?</p>
        <label className="vh" htmlFor="dep">발령일</label>
        <input className="date-in" type="date" id="dep" value={dep} min={minDep} onChange={(e) => setDep(e.target.value)} />
        {dep && depOk && (
          <>
            <div className="facts">
              <div><small>인수인계서 완성 목표</small><b>{fmtD(completeBy)}</b></div>
              <div><small>이야기 나눌 기간</small><b>{cd}일</b></div>
              <div><small>후임자가 미리 볼 기간</small><b>{PREVIEW_DAYS}일</b></div>
            </div>
            <div className="tl">
              <div className="tl-bar">
                <span className="tl-int" style={{ flex: cd }}>이야기 나누는 {cd}일</span>
                <span className="tl-pre" style={{ flex: dd - cd }}>후임자 미리보기 {dd - cd}일</span>
              </div>
              <div className="tl-cap"><span>{fmtS(today)} 시작</span><span>{fmtS(completeBy)} 완성 목표</span><span>{fmtS(dep)} 발령</span></div>
            </div>
          </>
        )}
        {dep && !depOk && (
          <p className="err">너무 가까워요. 이야기 나눌 날이 없어요. 오늘({fmtD(today).replace(/ \(.\)$/, "")})부터 4일 뒤 이후로 골라 주세요.</p>
        )}
        <div>
          <p className="sub">인수인계서 맨 위에 적을 이름과 자리예요.</p>
          <div className="row" style={{ marginTop: 6 }}>
            <label className="vh" htmlFor="owner">전임자 이름</label>
            <input className="txt" id="owner" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="이름 (예: 한도윤)" maxLength={40} autoComplete="off" style={{ flex: "1 1 120px" }} />
            <label className="vh" htmlFor="title">자리 이름</label>
            <input className="txt" id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="자리 (예: ○○구청 건축과 · 위반건축물 민원)" maxLength={100} autoComplete="off" style={{ flex: "2 1 220px" }} />
          </div>
        </div>
        {ownerErr && <p className="err">{ownerErr}</p>}
        {titleErr && <p className="err">{titleErr}</p>}
        {err}
        <div className="row end">
          <button type="button" className="btn primary" onClick={next1} disabled={!depOk}>다음</button>
        </div>
      </div>
    );
  }

  /* ── 2단계: 업무 문서 ── */
  function filesCard() {
    return (
      <div className="card">
        <div>
          <h2>보고 계신 업무 문서를 주세요</h2>
          <p className="sub">업무분장표랑 매뉴얼이면 충분해요. 지난 인수인계서나 공문 목록이 있으면 더 구체적으로 여쭤볼 수 있어요.</p>
        </div>
        <label
          className={`drop${dropOver ? " over" : ""}`}
          id="drop"
          htmlFor="file"
          onDragOver={(e) => {
            e.preventDefault();
            setDropOver(true);
          }}
          onDragLeave={() => setDropOver(false)}
          onDrop={onDrop}
        >
          <IconUp2 />
          <b>여기에 끌어다 놓거나 눌러서 골라 주세요</b>
          <span className="sub">PDF · HWP · HWPX · DOCX</span>
        </label>
        <input type="file" id="file" className="vh" multiple accept=".pdf,.hwp,.hwpx,.docx" onChange={onPick} aria-label="업무 문서 고르기" />
        {files.length > 0 && (
          <div className="files">
            {files.map((f, i) => (
              <div className="file" key={`${f.file.name}-${i}`}>
                <span className="ext">{extOf(f.file.name)}</span>
                <div className="nm">
                  <b>{f.file.name}</b>
                  <small>
                    <select
                      aria-label={`${f.file.name} 종류`}
                      value={f.kind}
                      onChange={(e) => setFiles((prev) => prev.map((x, k) => (k === i ? { ...x, kind: e.target.value as HandoverDocumentKind } : x)))}
                      style={{ border: 0, background: "transparent", font: "inherit", color: "inherit", padding: 0, cursor: "pointer" }}
                    >
                      {(Object.keys(KIND_LABELS) as HandoverDocumentKind[]).map((k) => (
                        <option key={k} value={k}>{KIND_LABELS[k]}</option>
                      ))}
                    </select>
                    {" · "}{sizeOf(f.file)} · 읽을 준비가 됐어요
                  </small>
                </div>
                <span className="chip pri">준비됐어요</span>
                <button type="button" className="x" onClick={() => setFiles((prev) => prev.filter((_, k) => k !== i))} aria-label={`${f.file.name} 빼기`}>
                  <IconX />
                </button>
              </div>
            ))}
          </div>
        )}
        {err}
        <div className="row between">
          <button type="button" className="link" onClick={chooseNoDocs}>문서 없이 할게요</button>
          <div className="row">
            <button type="button" className="btn soft" onClick={() => go(1)}>이전</button>
            <button
              type="button"
              className="btn primary"
              onClick={toTasks}
              disabled={!files.length}
              title={files.length ? undefined : "문서를 하나 이상 넣어 주세요"}
            >
              업무 찾아 주세요
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── 3단계: 맡은 업무 ── */
  function tasksCard() {
    const manual = !handover ? noDocs : handover.tasks_status === "failed" || handover.documents.length === 0;
    const failedDocs = handover?.documents.filter((d) => d.status === "failed") ?? [];
    const readingDocs = creating && !noDocs;
    const sub =
      handover?.tasks_status === "failed"
        ? "문서에서 업무를 찾지 못했어요. 직접 추가해 주세요."
        : manual
          ? "이름만 있어도 괜찮아요. 업무마다 다섯 가지를 골고루 여쭤볼게요."
          : "후임자가 가장 헷갈릴 업무를 위로 올려 주세요. 위에서부터 먼저 여쭤볼게요.";
    return (
      <div className="card">
        <div>
          <h2>{manual ? "맡고 계신 업무 이름을 알려 주세요" : "이런 업무를 맡고 계시네요"}</h2>
          <p className="sub">{sub}</p>
        </div>
        {readingDocs ? (
          <div className="skeleton" role="status">
            <i></i><i></i><i></i>
            <small>문서를 읽고 맡은 업무를 찾고 있어요… 30초쯤 걸려요.</small>
          </div>
        ) : (
          <>
            {failedDocs.length > 0 && (
              <div className="files">
                {failedDocs.map((d) => (
                  <div className="file" key={d.id}>
                    <span className="ext">{extOf(d.name)}</span>
                    <div className="nm"><b>{d.name}</b><small>{KIND_LABELS[d.kind]} · 이 문서는 열지 못해서 빼고 찾았어요</small></div>
                    <span className="chip after">읽지 못했어요</span>
                  </div>
                ))}
              </div>
            )}
            <ol className="tasks" id="tasks">
              {tasks.map((t, i) => (
                <li
                  key={t.id ?? `new-${i}`}
                  className={`task-row${dragging === i ? " dragging" : ""}${dragOver === i && dragging !== i ? " over" : ""}`}
                  draggable={!busyTasks}
                  onDragStart={(e) => {
                    dragFrom.current = i;
                    setDragging(i);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setDragOver(null);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(i);
                  }}
                  onDragLeave={() => setDragOver((o) => (o === i ? null : o))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = dragFrom.current;
                    dragFrom.current = null;
                    setDragging(null);
                    setDragOver(null);
                    if (from !== null) move(from, i);
                  }}
                >
                  <span className="grip" aria-hidden="true"><IconGrip /></span>
                  <span className="no">{i + 1}</span>
                  <div className="nm">
                    <label className="vh" htmlFor={`tn${i}`}>업무 {i + 1} 이름</label>
                    <input
                      id={`tn${i}`}
                      value={nameDrafts[i] ?? t.name}
                      onChange={(e) => setNameDrafts((d) => ({ ...d, [i]: e.target.value }))}
                      onBlur={() => renameTask(i)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      disabled={busyTasks}
                      maxLength={60}
                    />
                    <small>{t.source === "document" ? "문서에서 찾았어요" : "직접 넣으셨어요"}</small>
                  </div>
                  <div className="mv">
                    <button type="button" onClick={() => move(i, i - 1)} aria-label={`${t.name} 위로`} disabled={!i || busyTasks}><IconUp /></button>
                    <button type="button" onClick={() => move(i, i + 1)} aria-label={`${t.name} 아래로`} disabled={i >= tasks.length - 1 || busyTasks}><IconDown /></button>
                  </div>
                  <button type="button" className="x" onClick={() => removeTask(i)} aria-label={`${t.name} 지우기`} disabled={busyTasks}><IconX /></button>
                </li>
              ))}
            </ol>
            {tasks.length === 0 && <p className="err">업무가 하나는 있어야 여쭤볼 수 있어요.</p>}
            <form className="add" onSubmit={addTask}>
              <label className="vh" htmlFor="newTask">새 업무 이름</label>
              <input className="txt" id="newTask" placeholder="예) 건축 허가 사전 상담" autoComplete="off" value={newTask} onChange={(e) => setNewTask(e.target.value)} maxLength={60} disabled={busyTasks} />
              <button className="btn soft" type="submit" disabled={!newTask.trim() || busyTasks}>넣기</button>
            </form>
          </>
        )}
        {err}
        <div className="row end">
          {!handover && (
            <button type="button" className="btn soft" onClick={() => go(2)} disabled={creating}>이전</button>
          )}
          <button type="button" className="btn primary" onClick={next3} disabled={!tasks.length || busyTasks}>
            {creating && noDocs ? "준비하고 있어요…" : "다음"}
          </button>
        </div>
      </div>
    );
  }

  /* ── 4단계: 여쭤볼 계획 ── */
  function planCard() {
    if (!handover) return null;
    const plan = handover.plan;
    const day0 = handover.today;
    const total = plan.total_questions;
    const need = Math.max(1, perDay ? Math.ceil(total / perDay) : plan.days);
    const cd = dayDiff(day0, handover.complete_by) + 1;
    const dd = dayDiff(day0, handover.departure_date) + 1;
    const late = need - cd;
    const finish = addDays(day0, need - 1);
    const scale = Math.max(8, perDay);
    const cols = [];
    for (let d = 1; d <= Math.max(need, dd - 1); d++) {
      const n = Math.max(0, Math.min(perDay, total - (d - 1) * perDay));
      const pre = d > cd && n === 0;
      const date = addDays(day0, d - 1);
      cols.push(
        <div key={d} className={d > cd && n ? "late" : pre ? "pre" : ""} title={`${fmtD(date)} · ${n}개`}>
          <i style={{ height: `${pre ? 6 : Math.max(4, (n / scale) * 60)}px` }}></i>
          <small>{fmtS(date)}</small>
        </div>,
      );
    }
    const starting = startMutation.isPending;
    return (
      <div className="card">
        <p className="big-q">하루에 {perDay}가지씩 여쭤볼게요</p>
        <p className="sub" style={{ fontSize: 15 }}>
          {late > 0 ? "" : `그러면 ${fmtD(finish)}에 다 채워져요. `}하루 {perDay * 2}분쯤이면 돼요. 업무 {handover.tasks.length}개에 {total}가지를 중요한 업무부터 나눠 뒀어요.
        </p>
        <div className="row">
          <span className="sub">하루에 여쭤볼 개수</span>
          <div className="stepper">
            <button type="button" onClick={() => changePer(-1)} aria-label="하루 개수 줄이기" disabled={perDay <= MIN_PER_DAY || planMutation.isPending || starting}>−</button>
            <b>{perDay}가지</b>
            <button type="button" onClick={() => changePer(1)} aria-label="하루 개수 늘리기" disabled={perDay >= MAX_PER_DAY || planMutation.isPending || starting}>+</button>
          </div>
        </div>
        {late > 0 && (
          <p className="err">이대로면 완성 목표({fmtD(handover.complete_by)})보다 {late}일 늦어요. 하루에 조금만 더 여쭤봐도 될까요?</p>
        )}
        <div className="days" aria-label="날짜별로 여쭤볼 개수">{cols}</div>
        {err}
        {starting && <p className="sub" role="status">질문을 만들고 있어요. 35초쯤 걸려요.</p>}
        <div className="row end">
          <button type="button" className="btn soft" onClick={() => go(3)} disabled={starting}>이전</button>
          <button type="button" className="btn primary" onClick={() => startMutation.mutate()} disabled={starting || planMutation.isPending}>
            {starting ? "질문을 만들고 있어요…" : "이렇게 시작할게요"}
          </button>
        </div>
      </div>
    );
  }

  const cards = [depCard, filesCard, tasksCard, planCard];

  return (
    <div className="screen" id="screen">
      <div id="app">
        <div className="ob">
          <header className="ob-top">
            <Link className="brand" to="/handover" aria-label="넘겨줘 처음으로"><Logo /><b>넘겨줘</b></Link>
            <nav className="seg" aria-label="누구의 화면">
              <Link to="/handover" aria-current="page">전임자</Link>
              <a
                href="#successor"
                onClick={(e) => {
                  e.preventDefault();
                  void openSuccessorDemo();
                }}
              >
                후임자
              </a>
            </nav>
          </header>
          <main className="ob-main">
            <div className="page narrow">
              <div className="ph">
                <div>
                  <h1>시작하기 전에 몇 가지만 알려 주세요</h1>
                  <p>발령일과 업무 문서만 있으면 돼요.</p>
                </div>
              </div>
              <div className="steps" role="list">
                {STEP_NAMES.map((name, i) => {
                  const n = (i + 1) as Step;
                  const ok = canGo(n);
                  return (
                    <button
                      key={name}
                      type="button"
                      role="listitem"
                      aria-current={step === n ? "step" : undefined}
                      className={n < step ? "done" : ""}
                      disabled={!ok}
                      title={ok ? undefined : handover && n < 3 ? "문서를 이미 읽었어요" : "앞 단계를 먼저 마쳐 주세요"}
                      onClick={() => go(n)}
                    >
                      <small>{n < step ? "✓ " : ""}{n}단계</small>
                      <b>{name}</b>
                    </button>
                  );
                })}
              </div>
              <Fragment key={step}>{cards[step - 1]!()}</Fragment>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
