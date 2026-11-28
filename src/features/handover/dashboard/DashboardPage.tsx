import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { useApi } from "@/services/ServicesContext";
import { OwnerShell } from "../OwnerNav";
import s from "./dashboard.module.css";

export function DashboardPage({ handoverId }: { handoverId: string }) {
  const api = useApi();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const { data: today } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
  });

  const pct = handover ? Math.round(handover.progress * 100) : 0;
  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;
  const todayPending = today ? today.total - today.done : undefined;
  const base = `/handover/${handoverId}`;

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
      badges={{ today: todayPending }}
    >
      <main className={s.page}>
        <div className={s.header}>
          <div>
            <p className={s.owner}>{handover?.owner_name ?? "—"}</p>
            <h1 className={s.title}>{handover?.title ?? "인수인계서"}</h1>
          </div>
          {daysLeft != null && (
            <span className={s.days}>{daysLeft}일 남음</span>
          )}
        </div>

        {/* 통계 카드 */}
        <div className={s.stats}>
          <div className={s.stat}>
            <span className={s.statVal}>{pct}%</span>
            <span className={s.statLabel}>완성도</span>
          </div>
          <div className={s.stat}>
            <span className={s.statVal}>{today?.done ?? "—"}</span>
            <span className={s.statLabel}>답한 질문</span>
          </div>
          <div className={s.stat}>
            <span className={s.statVal}>{today?.total ?? "—"}</span>
            <span className={s.statLabel}>전체 질문</span>
          </div>
          <div className={s.stat}>
            <span className={s.statVal}>{handover?.tasks.length ?? "—"}</span>
            <span className={s.statLabel}>업무 수</span>
          </div>
        </div>

        {/* 진행률 바 */}
        <div className={s.progressSection}>
          <div className={s.progressRow}>
            <span className={s.progressLabel}>전체 진행</span>
            <span className={s.progressPct}>{pct}%</span>
          </div>
          <div className={s.progressBar}>
            <div className={s.progressFill} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* 업무별 진행률 */}
        {handover && handover.tasks.length > 0 && (
          <div className={s.taskList}>
            <h2 className={s.sectionTitle}>업무별 진행</h2>
            {handover.tasks.map((task) => {
              const taskPct = Math.round(task.progress * 100);
              return (
                <div key={task.id} className={s.taskRow}>
                  <span className={s.taskName}>{task.name}</span>
                  <div className={s.taskBar}>
                    <div className={s.taskFill} style={{ width: `${taskPct}%` }} />
                  </div>
                  <span className={s.taskPct}>{taskPct}%</span>
                </div>
              );
            })}
          </div>
        )}

        {/* 바로가기 */}
        <div className={s.shortcuts}>
          <h2 className={s.sectionTitle}>바로가기</h2>
          <div className={s.shortcutGrid}>
            <Link to={base} className={s.shortcut}>
              <span className={s.shortcutIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                </svg>
              </span>
              <span className={s.shortcutLabel}>오늘의 질문</span>
              {todayPending != null && todayPending > 0 && (
                <span className={s.shortcutBadge}>{todayPending}개 남음</span>
              )}
            </Link>
            <Link to={`${base}/document`} className={s.shortcut}>
              <span className={s.shortcutIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" />
                </svg>
              </span>
              <span className={s.shortcutLabel}>인수인계서</span>
            </Link>
          </div>
        </div>
      </main>
    </OwnerShell>
  );
}
