import { useState } from "react";
import { useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { saveHandoverTokens, loadHandoverToken } from "@/services/api/handoverToken";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import s from "./handoverHome.module.css";

const LS_KEY = "handover.demo.ids";

function loadDemoIds(): string[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveDemoId(id: string): void {
  try {
    const ids = loadDemoIds().filter((x) => x !== id);
    localStorage.setItem(LS_KEY, JSON.stringify([id, ...ids].slice(0, 10)));
  } catch {
    // 저장 실패해도 이동은 계속한다.
  }
}

/**
 * /handover — 넘겨줘 첫 화면(이슈 #3).
 * 시연 시작 버튼: seedHandoverDemo()로 인수인계를 만들고 /handover/:id로 이동.
 * 이전에 시작한 시연 목록: localStorage에서 불러와 바로 이동할 수 있게 표시.
 */
export function HandoverHomePage() {
  const api = useApi();
  const navigate = useNavigate();
  const [demoIds] = useState<string[]>(() => loadDemoIds());

  const seed = useMutation({
    mutationFn: (reset: boolean) => api.seedHandoverDemo(reset || undefined),
    onSuccess(handover) {
      saveHandoverTokens(handover);
      saveDemoId(handover.id);
      void navigate(`/handover/${handover.id}`);
    },
  });

  return (
    <div className={s.page}>
      <main className={s.body}>
        <h1 className={s.title}>넘겨줘</h1>
        <p className={s.desc}>인수인계 인터뷰를 시작합니다.</p>

        <div className={s.actions}>
          <button
            className={s.primaryBtn}
            onClick={() => seed.mutate(false)}
            disabled={seed.isPending}
          >
            {seed.isPending ? "준비 중…" : "시연 시작하기"}
          </button>
          {seed.isSuccess && (
            <button
              className={s.secondaryBtn}
              onClick={() => seed.mutate(true)}
              disabled={seed.isPending}
            >
              시연 초기화 후 다시 시작
            </button>
          )}
        </div>

        {seed.isError && (
          <p className={s.error}>{handoverErrorMessage(seed.error)}</p>
        )}

        {demoIds.length > 0 && (
          <section className={s.prev}>
            <h2 className={s.prevTitle}>이전에 시작한 시연</h2>
            <ul className={s.prevList}>
              {demoIds.map((id) => {
                const hasToken = !!loadHandoverToken(id, "owner");
                return (
                  <li key={id}>
                    <button
                      className={s.prevBtn}
                      onClick={() => void navigate(`/handover/${id}`)}
                    >
                      <span className={s.prevId}>{id.slice(0, 8)}…</span>
                      {!hasToken && <span className={s.noToken}>(토큰 없음)</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
