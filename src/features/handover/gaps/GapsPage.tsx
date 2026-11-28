// 빈 칸 — 시안 vGaps를 그대로 옮긴 것. 클래스는 webview.css.
// 시안의 [여쭤봐 주세요]는 그 칸 질문을 새로 만들지만, API에는 칸을 골라 질문을 만드는 기능이 없다.
// 그래서 오늘 몫에 그 칸 질문이 있으면 시안처럼 질문 카드로 보여 주고, 버튼은 모두 오늘의 질문으로 보낸다(지어내지 않음).
import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { PendingQCard, SECTIONS, pendingFor } from "../sheet/sheetShared";

export function GapsPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const navigate = useNavigate();
  const { data: sheet, isLoading, error, refetch } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
    retry: 1,
  });
  const { data: today } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
    retry: false,
  });

  const todayPath = `/handover/${handoverId}/today`;

  if (isLoading && !sheet) {
    return (
      <div className="page">
        <div className="card empty-state"><p>빈 칸을 모으는 중이에요…</p></div>
      </div>
    );
  }
  if (!sheet) {
    return (
      <div className="page">
        <div className="card empty-state">
          <p>{handoverErrorMessage(error)}</p>
          <button type="button" className="btn primary" onClick={() => void refetch()}>다시 시도</button>
        </div>
      </div>
    );
  }

  const n = sheet.tasks.reduce((a, t) => a + t.gaps.length, 0);
  const groups = sheet.tasks.filter((t) => t.gaps.length > 0);

  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>빈 칸 {n}곳</h1>
          <p>비어 있는 칸만 모았어요. 오늘의 질문에 답하시면 그 칸이 바로 채워져요. 넘긴 뒤에도 채울 수 있어요.</p>
        </div>
      </div>
      {groups.length ? (
        groups.map((t) => (
          <section key={t.task_id} className="gtask" aria-label={t.name}>
            <h2>
              {t.name}
              <span>{t.gaps.length}곳 비어 있어요</span>
            </h2>
            {SECTIONS.filter((s) => t.gaps.includes(s.key)).map((s) => {
              // 시안: 그 칸 질문이 오늘 몫에 있으면 질문 카드, 없으면 빈 칸 줄.
              const here = pendingFor(today, t.task_id, s.key);
              if (here.length) {
                return here.map((q) => (
                  <div key={q.id}>
                    <p className="ctx" style={{ marginBottom: 6 }}>{s.name}</p>
                    <PendingQCard q={q} todayPath={todayPath} />
                  </div>
                ));
              }
              return (
                <div key={s.key} className="gaprow">
                  <div>
                    <b>{s.name}</b>
                    <span>아직 비어 있어요</span>
                  </div>
                  <button type="button" className="btn line small" onClick={() => void navigate(todayPath)}>
                    오늘 질문에서 채우기
                  </button>
                </div>
              );
            })}
          </section>
        ))
      ) : (
        <div className="card empty-state">
          <h2>빈 칸이 하나도 없어요</h2>
          <p>모든 칸이 채워졌어요. 정말 고생 많으셨어요.</p>
          <Link className="btn primary" to={`/handover/${handoverId}/document`}>인수인계서 보기</Link>
        </div>
      )}
    </div>
  );
}
