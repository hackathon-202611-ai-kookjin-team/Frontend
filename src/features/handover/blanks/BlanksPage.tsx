import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { useApi } from "@/services/ServicesContext";
import { OwnerShell } from "../OwnerNav";
import s from "./blanks.module.css";

export function BlanksPage({ handoverId }: { handoverId: string }) {
  const api = useApi();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const { data: sheet } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
  });

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  const blankTasks = sheet?.tasks.filter((task) =>
    task.gaps.length > 0
  ) ?? [];

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
      badges={{ blanks: blankTasks.length }}
    >
      <main className={s.page}>
        <div className={s.ph}>
          <h1 className={s.phTitle}>빈 칸</h1>
          <p className={s.phSub}>아직 채우지 못한 항목이에요. 오늘의 질문에서 답하면 자동으로 채워져요.</p>
        </div>

        {blankTasks.length === 0 ? (
          <div className={s.empty}>
            <p>모든 항목이 채워졌어요!</p>
          </div>
        ) : (
          <div className={s.list}>
            {blankTasks.map((task) => (
              <div key={task.task_id} className={s.taskCard}>
                <p className={s.taskName}>{task.name}</p>
                <ul className={s.sectionList}>
                  {task.gaps.map((gap) => (
                    <li key={gap} className={s.sectionItem}>
                      <span className={s.sectionTag}>{gap}</span>
                      <span className={s.blank}>비어 있음</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className={s.foot}>
          <Link to={`/handover/${handoverId}/document`} className={s.docLink}>
            인수인계서 전체 보기 →
          </Link>
        </div>
      </main>
    </OwnerShell>
  );
}
