import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { OwnerShell } from "../OwnerNav";
import s from "./files.module.css";

const KIND_LABEL: Record<string, string> = {
  duty_table: "업무분장표",
  manual: "업무 매뉴얼",
  previous_handover: "이전 인수인계서",
  memo_list: "메모 목록",
  complaint_log: "민원 처리 기록",
  law: "법령·지침",
  other: "기타",
};

export function FilesPage({ handoverId }: { handoverId: string }) {
  const api = useApi();

  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });

  const daysLeft = handover
    ? Math.max(0, Math.ceil((new Date(handover.departure_date).getTime() - Date.now()) / 86400000))
    : undefined;

  const docs = handover?.documents ?? [];

  return (
    <OwnerShell
      handoverId={handoverId}
      title={handover?.title}
      progress={handover?.progress}
      daysLeft={daysLeft}
      badges={{ files: docs.length }}
    >
      <main className={s.page}>
        <div className={s.ph}>
          <h1 className={s.phTitle}>업무 문서·목록</h1>
          <p className={s.phSub}>AI가 질문을 만들 때 참고한 문서들이에요.</p>
        </div>

        {docs.length === 0 ? (
          <div className={s.empty}>
            <p>등록된 문서가 없어요.</p>
          </div>
        ) : (
          <ul className={s.list}>
            {docs.map((doc) => (
              <li key={doc.id} className={s.item}>
                <span className={s.icon}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
                    <polyline points="13 2 13 9 20 9" />
                  </svg>
                </span>
                <div className={s.info}>
                  <p className={s.name}>{doc.name}</p>
                  <span className={s.kind}>{KIND_LABEL[doc.kind] ?? doc.kind}</span>
                </div>
                <span className={`${s.status} ${doc.status === "ready" ? s.ready : s.failed}`}>
                  {doc.status === "ready" ? "분석 완료" : "분석 실패"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </main>
    </OwnerShell>
  );
}
