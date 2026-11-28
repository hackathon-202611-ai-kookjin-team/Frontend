import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import s from "./demoNextDay.module.css";

interface Props {
  handoverId: string;
}

/**
 * 시연용 "다음 날로 넘기기" 버튼.
 * demo=true인 인수인계에서만 사용. nextHandoverDay()를 호출하고 handover 쿼리를 무효화한다.
 * 이슈 #5(오늘의 질문)·#6(인수인계서) 화면 하단에 붙인다.
 */
export function DemoNextDay({ handoverId }: Props) {
  const api = useApi();
  const qc = useQueryClient();

  const next = useMutation({
    mutationFn: () => api.nextHandoverDay(handoverId),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ["handover", handoverId] });
      void qc.invalidateQueries({ queryKey: ["handoverToday", handoverId] });
    },
  });

  return (
    <div className={s.bar}>
      <span className={s.label}>시연 모드</span>
      <button
        className={s.btn}
        onClick={() => next.mutate()}
        disabled={next.isPending}
      >
        {next.isPending ? "넘기는 중…" : "다음 날로 넘기기"}
      </button>
      {next.isError && (
        <span className={s.error}>{handoverErrorMessage(next.error)}</span>
      )}
    </div>
  );
}
