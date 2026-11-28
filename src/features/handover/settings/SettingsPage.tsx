// 전임자 · 일정·계획 (시안 vSettings = depCard(true) + planCard(true)).
// 하루 질문 수(PUT /plan, 1~10)는 어느 단계에서나 바꿀 수 있다(moved 단계는 409 MOVED_READ_ONLY → 읽기만).
// 발령일을 바꾸는 API는 없어서 날짜는 보여 주기만 한다.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { Handover } from "@/domain/types";

const MIN_PER_DAY = 1;
const MAX_PER_DAY = 10;

function parseDate(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 864e5);
const fmtD = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
const fmtS = (d: Date) => `${d.getMonth() + 1}.${d.getDate()}`;

export function SettingsPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const handover = useQuery({ queryKey: ["handover", handoverId], queryFn: () => api.getHandover(handoverId) });
  const h = handover.data;

  if (handover.isLoading) {
    return (
      <div className="page narrow">
        <div className="skeleton" aria-busy="true"><i /><i /><small>일정을 불러오고 있어요…</small></div>
      </div>
    );
  }
  if (handover.isError || !h) {
    return (
      <div className="page narrow">
        <div className="card">
          <p className="err">{handover.isError ? handoverErrorMessage(handover.error) : "잠시 뒤 다시 시도해 주세요."}</p>
          <button type="button" className="btn soft small" style={{ justifySelf: "start" }} onClick={() => void handover.refetch()}>다시 불러올게요</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page narrow">
      <div className="ph">
        <div>
          <h1>일정·계획</h1>
          <p>하루에 여쭤볼 개수를 바꾸면 내일 질문부터 다시 나눠요.</p>
        </div>
      </div>
      <DepCard h={h} />
      <PlanCard handoverId={handoverId} h={h} />
    </div>
  );
}

/** 시작한 날: 오늘에서 (몇째 날 − 1)일 앞. 시작 전이면 오늘. */
function startDate(h: Handover): Date {
  const today = parseDate(h.today);
  return h.day_index >= 1 ? addDays(today, -(h.day_index - 1)) : today;
}

function DepCard({ h }: { h: Handover }) {
  const start = startDate(h);
  const complete = parseDate(h.complete_by);
  const dep = parseDate(h.departure_date);
  const cd = dayDiff(start, complete) + 1;
  const dd = dayDiff(start, dep) + 1;
  const started = h.phase !== "setup";
  const day = Math.max(1, h.day_index);
  return (
    <div className="card">
      <p className="big-q">언제 떠나세요?</p>
      <label className="vh" htmlFor="dep">발령일</label>
      <input className="date-in" type="date" id="dep" value={h.departure_date.slice(0, 10)} readOnly disabled />
      <p className="sub">발령일은 여기서 바꿀 수 없어요.</p>
      <div className="facts">
        <div><small>인수인계서 완성 목표</small><b>{fmtD(complete)}</b></div>
        <div><small>이야기 나눌 기간</small><b>{cd}일</b></div>
        <div><small>후임자가 미리 볼 기간</small><b>{dd - cd}일</b></div>
      </div>
      <div className="tl">
        {started && (
          <span className="tl-now" style={{ left: `calc(${Math.min(100, ((Math.min(day, dd) - 0.5) / dd) * 100)}% - 1px)` }} />
        )}
        <div className="tl-bar">
          <span className="tl-int" style={{ flex: cd }}>이야기 나누는 {cd}일</span>
          <span className="tl-pre" style={{ flex: Math.max(1, dd - cd) }}>후임자 미리보기 {dd - cd}일</span>
        </div>
        <div className="tl-cap">
          <span>{fmtS(start)} 시작</span>
          <span>{fmtS(complete)} 완성 목표</span>
          <span>{fmtS(dep)} 발령</span>
        </div>
      </div>
    </div>
  );
}

function PlanCard({ handoverId, h }: { handoverId: string; h: Handover }) {
  const api = useApi();
  const qc = useQueryClient();
  const plan = h.plan;
  const per = plan.questions_per_day;
  const readOnly = h.phase === "moved";

  const update = useMutation({
    mutationFn: (n: number) => api.updateHandoverPlan(handoverId, { questions_per_day: n }),
    onSuccess: (next) => {
      qc.setQueryData(["handover", handoverId], next);
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
    },
  });

  const today = parseDate(h.today);
  const complete = parseDate(h.complete_by);
  const dep = parseDate(h.departure_date);
  const finish = parseDate(plan.finish_date);
  const remaining = Math.max(0, plan.total_questions - plan.answered);
  const late = dayDiff(complete, finish);
  const need = per > 0 ? Math.ceil(remaining / per) : 0;
  const span = Math.max(need, dayDiff(today, dep));
  const cols = Array.from({ length: span }, (_, k) => {
    const date = addDays(today, k);
    const n = Math.max(0, Math.min(per, remaining - k * per));
    const after = dayDiff(complete, date) > 0;
    const pre = after && n === 0;
    return { key: k, date, n, cls: after && n ? "late" : pre ? "pre" : "", height: pre ? 6 : Math.min(60, Math.max(4, (n / 8) * 60)) };
  });

  return (
    <div className="card">
      <p className="big-q">하루에 {per}가지씩 여쭤볼게요</p>
      <p className="sub" style={{ fontSize: 15 }}>
        {late > 0 || !remaining ? "" : `그러면 ${fmtD(finish)}에 다 채워져요. `}
        하루 {per * 2}분쯤이면 돼요. 업무 {h.tasks.length}개에 {plan.total_questions}가지를 중요한 업무부터 나눠 뒀어요.
        {plan.answered ? ` 지금까지 ${plan.answered}가지에 답하셨어요.` : ""}
      </p>
      <div className="row">
        <span className="sub">하루에 여쭤볼 개수</span>
        <div className="stepper">
          <button
            type="button"
            aria-label="하루 개수 줄이기"
            disabled={readOnly || update.isPending || per <= MIN_PER_DAY}
            onClick={() => update.mutate(per - 1)}
          >
            −
          </button>
          <b>{per}가지</b>
          <button
            type="button"
            aria-label="하루 개수 늘리기"
            disabled={readOnly || update.isPending || per >= MAX_PER_DAY}
            onClick={() => update.mutate(per + 1)}
          >
            +
          </button>
        </div>
        {plan.suggested_per_day > per && !readOnly && <span className="sub">권하는 개수는 {plan.suggested_per_day}가지예요</span>}
      </div>
      {readOnly && <p className="sub">발령일이 지나서 계획은 볼 수만 있어요.</p>}
      {update.isError && <p className="err">{handoverErrorMessage(update.error)}</p>}
      {late > 0 && remaining > 0 && (
        <p className="err">이대로면 완성 목표({fmtD(complete)})보다 {late}일 늦어요. 하루에 조금만 더 여쭤봐도 될까요?</p>
      )}
      {cols.length > 0 && (
        <div className="days" aria-label="날짜별로 여쭤볼 개수">
          {cols.map((c) => (
            <div key={c.key} className={c.cls || undefined} title={`${fmtD(c.date)} · ${c.n}개`}>
              <i style={{ height: c.height }} />
              <small>{fmtS(c.date)}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
