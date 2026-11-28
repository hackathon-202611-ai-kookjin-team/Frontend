// 전임자 · 업무 문서·목록 (시안 vFiles = filesCard(true) + tasksCard(true)).
// 업무 목록 고치기(PUT /tasks)는 setup 단계에서만 된다(그 뒤 409 ALREADY_STARTED) → 시작한 뒤에는 읽기만.
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { Handover, HandoverDocumentKind, HandoverTask } from "@/domain/types";

const KIND_LABEL: Record<HandoverDocumentKind, string> = {
  duty_table: "업무분장표",
  manual: "매뉴얼",
  previous_handover: "지난 인수인계서",
  memo_list: "공문 목록",
  complaint_log: "민원 대장",
  law: "법령",
  other: "기타 문서",
};

const sv = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const GripIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
);
const UpIcon = () => <svg {...sv}><path d="M6 15l6-6 6 6" /></svg>;
const DownIcon = () => <svg {...sv}><path d="M6 9l6 6 6-6" /></svg>;
const XIcon = () => <svg {...sv}><path d="M6 6l12 12M18 6L6 18" /></svg>;

export function FilesPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const handover = useQuery({ queryKey: ["handover", handoverId], queryFn: () => api.getHandover(handoverId) });
  const h = handover.data;

  if (handover.isLoading) {
    return (
      <div className="page">
        <div className="skeleton" aria-busy="true"><i /><i /><small>업무 문서를 불러오고 있어요…</small></div>
      </div>
    );
  }
  if (handover.isError || !h) {
    return (
      <div className="page">
        <div className="card">
          <p className="err">{handover.isError ? handoverErrorMessage(handover.error) : "잠시 뒤 다시 시도해 주세요."}</p>
          <button type="button" className="btn soft small" style={{ justifySelf: "start" }} onClick={() => void handover.refetch()}>다시 불러올게요</button>
        </div>
      </div>
    );
  }

  const editable = h.phase === "setup";
  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>업무 문서·목록</h1>
          <p>
            {editable
              ? "올려 주신 문서와 맡은 업무예요. 업무 순서를 바꾸면 다음 질문부터 그 순서로 여쭤볼게요."
              : "올려 주신 문서와 맡은 업무예요. 여쭤보기 시작한 뒤라 업무 목록은 볼 수만 있어요."}
          </p>
        </div>
      </div>

      <div className="card">
        <div>
          <h2>올려 주신 업무 문서</h2>
          <p className="sub">업무분장표랑 매뉴얼이면 충분해요. 지난 인수인계서나 공문 목록이 있으면 더 구체적으로 여쭤볼 수 있어요.</p>
        </div>
        {h.documents.length ? (
          <div className="files">
            {h.documents.map((d) => {
              const ready = d.status === "ready";
              const ext = d.name.includes(".") ? d.name.split(".").pop()!.toUpperCase() : "문서";
              return (
                <div key={d.id} className="file">
                  <span className="ext">{ext}</span>
                  <div className="nm">
                    <b>{d.name}</b>
                    <small>
                      {KIND_LABEL[d.kind] ?? d.kind}
                      {ready && d.pages ? ` · ${d.pages}쪽` : ""} · {ready ? "읽을 준비가 됐어요" : "이 문서는 읽지 못했어요"}
                    </small>
                  </div>
                  {ready ? <span className="chip pri">준비됐어요</span> : <span className="chip gray">읽지 못했어요</span>}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="sub">아직 올린 문서가 없어요.</p>
        )}
      </div>

      <TasksCard handoverId={handoverId} handover={h} editable={editable} />
    </div>
  );
}

function TasksCard({ handoverId, handover, editable }: { handoverId: string; handover: Handover; editable: boolean }) {
  const api = useApi();
  const qc = useQueryClient();
  const [names, setNames] = useState<Record<string, string>>({});
  const [newTask, setNewTask] = useState("");
  const tasks = [...handover.tasks].sort((a, b) => a.order - b.order);

  const save = useMutation({
    mutationFn: (next: { id: string | null; name: string }[]) => api.updateHandoverTasks(handoverId, { tasks: next }),
    onSuccess: (h) => {
      qc.setQueryData(["handover", handoverId], h);
      setNames({});
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
    },
  });

  const body = (list: HandoverTask[]) => list.map((t) => ({ id: t.id as string | null, name: (names[t.id] ?? t.name).trim() || t.name }));
  const move = (i: number, d: number) => {
    const list = [...tasks];
    const [x] = list.splice(i, 1);
    if (!x) return;
    list.splice(i + d, 0, x);
    save.mutate(body(list));
  };
  const remove = (i: number) => save.mutate(body(tasks.filter((_, j) => j !== i)));
  const rename = (t: HandoverTask) => {
    const n = names[t.id]?.trim();
    if (n && n !== t.name) save.mutate(body(tasks));
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = newTask.trim();
    if (!n) return;
    save.mutate([...body(tasks), { id: null, name: n }], { onSuccess: () => setNewTask("") });
  };

  return (
    <div className="card">
      <div>
        <h2>맡은 업무</h2>
        <p className="sub">
          {editable
            ? "후임자가 가장 헷갈릴 업무를 위로 올려 주세요. 위에서부터 먼저 여쭤볼게요."
            : "위에 있는 업무부터 먼저 여쭤보고 있어요."}
        </p>
      </div>
      {handover.tasks_status === "failed" && !tasks.length && (
        <p className="err">문서에서 업무를 찾지 못했어요.{editable ? " 맡은 업무 이름을 직접 넣어 주세요." : ""}</p>
      )}
      <ol className="tasks">
        {tasks.map((t, i) => (
          <li key={t.id} className="task-row">
            {editable && <span className="grip" aria-hidden="true"><GripIcon /></span>}
            <span className="no">{i + 1}</span>
            <div className="nm">
              <label className="vh" htmlFor={`tn${i}`}>업무 {i + 1} 이름</label>
              <input
                id={`tn${i}`}
                value={names[t.id] ?? t.name}
                readOnly={!editable}
                onChange={(e) => setNames((m) => ({ ...m, [t.id]: e.target.value }))}
                onBlur={() => editable && rename(t)}
              />
              <small>
                {t.source === "document" ? "문서에서 찾았어요" : "직접 넣으셨어요"} · {t.progress}% 채워졌어요
              </small>
            </div>
            {editable && (
              <>
                <div className="mv">
                  <button type="button" aria-label="위로" disabled={!i || save.isPending} onClick={() => move(i, -1)}><UpIcon /></button>
                  <button type="button" aria-label="아래로" disabled={i === tasks.length - 1 || save.isPending} onClick={() => move(i, 1)}><DownIcon /></button>
                </div>
                <button type="button" className="x" aria-label={`${t.name} 지우기`} disabled={save.isPending} onClick={() => remove(i)}><XIcon /></button>
              </>
            )}
          </li>
        ))}
      </ol>
      {editable && !tasks.length && <p className="err">업무가 하나는 있어야 여쭤볼 수 있어요.</p>}
      {save.isError && <p className="err">{handoverErrorMessage(save.error)}</p>}
      {editable && (
        <form className="add" onSubmit={add}>
          <label className="vh" htmlFor="newTask">새 업무 이름</label>
          <input className="txt" id="newTask" placeholder="예) 건축 허가 사전 상담" autoComplete="off" value={newTask} onChange={(e) => setNewTask(e.target.value)} />
          <button className="btn soft" type="submit" disabled={save.isPending || !newTask.trim()}>넣기</button>
        </form>
      )}
    </div>
  );
}
