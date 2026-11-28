import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { OwnerShell } from "../OwnerNav";
import s from "./questions.module.css";

export function QuestionsPage({ handoverId }: { handoverId: string }) {
  const api = useApi();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const { data: today } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
  });

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  const receivedQuestions = today?.questions.filter(
    (q) => q.kind === "successor"
  ) ?? [];

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
      badges={{ received: receivedQuestions.length }}
    >
      <main className={s.page}>
        <div className={s.ph}>
          <h1 className={s.phTitle}>받은 질문</h1>
          <p className={s.phSub}>후임자가 보낸 질문이에요. 답하면 인수인계서에 추가돼요.</p>
        </div>

        {receivedQuestions.length === 0 ? (
          <div className={s.empty}>
            <p>아직 받은 질문이 없어요.</p>
            <p className={s.emptySub}>후임자가 인수인계서를 읽고 질문을 남기면 여기 나타나요.</p>
          </div>
        ) : (
          <ul className={s.list}>
            {receivedQuestions.map((q) => (
              <li key={q.id} className={s.item}>
                <div className={s.qHead}>
                  <span className={s.taskBadge}>{q.task_name}</span>
                  <span className={`${s.statusBadge} ${q.status === "answered" ? s.answered : s.pending}`}>
                    {q.status === "answered" ? "답변 완료" : "미답변"}
                  </span>
                </div>
                <p className={s.qText}>{q.turns[0]?.prompt ?? q.id}</p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </OwnerShell>
  );
}
