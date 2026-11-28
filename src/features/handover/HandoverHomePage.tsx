import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { loadHandoverToken } from "@/services/api/handoverToken";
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
 * 시연 시작: seedHandoverDemo()로 인수인계를 만들고 /handover/:id로 이동.
 * 처음부터 다시: reset=true로 시연 초기화 후 이동 (항상 표시).
 * 새 인수인계 시작: /handover/new (전임자 시작 설정 화면 #4).
 * 이전에 시작한 시연 목록: localStorage에서 불러와 바로 이동.
 */
export function HandoverHomePage() {
  const api = useApi();
  const navigate = useNavigate();
  const [demoIds] = useState<string[]>(() => loadDemoIds());

  const seed = useMutation({
    mutationFn: (reset: boolean) => api.seedHandoverDemo(reset || undefined),
    onSuccess(handover) {
      saveDemoId(handover.id);
      void navigate(`/handover/${handover.id}`);
    },
  });

  return (
    <div className={s.page}>
      <main className={s.body}>
        <header className={s.header}>
          <h1 className={s.title}>넘겨줘</h1>
          <p className={s.subtitle}>AI가 질문하고, 노하우는 전임자의 말로 남습니다.</p>
        </header>

        <section className={s.section}>
          <h2 className={s.sectionTitle}>시연</h2>
          <div className={s.actions}>
            <button
              className={s.primaryBtn}
              onClick={() => seed.mutate(false)}
              disabled={seed.isPending}
            >
              {seed.isPending ? "준비 중…" : "시연 시작하기"}
            </button>
            <button
              className={s.secondaryBtn}
              onClick={() => seed.mutate(true)}
              disabled={seed.isPending}
            >
              처음부터 다시
            </button>
          </div>
          {seed.isError && (
            <p className={s.error}>{handoverErrorMessage(seed.error)}</p>
          )}
        </section>

        <section className={s.section}>
          <h2 className={s.sectionTitle}>실제 사용</h2>
          <Link to="/handover/new" className={s.newLink}>
            새 인수인계 시작 →
          </Link>
        </section>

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
