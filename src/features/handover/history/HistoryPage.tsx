import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { OwnerShell } from "../OwnerNav";
import s from "./history.module.css";

export function HistoryPage({ handoverId }: { handoverId: string }) {
  const api = useApi();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
    >
      <main className={s.page}>
        <div className={s.ph}>
          <h1 className={s.phTitle}>답한 기록</h1>
          <p className={s.phSub}>지금까지 답한 모든 질문과 AI가 받아 적은 내용을 볼 수 있어요.</p>
        </div>
        <div className={s.empty}>
          <p>답한 기록 화면은 준비 중이에요.</p>
        </div>
      </main>
    </OwnerShell>
  );
}
