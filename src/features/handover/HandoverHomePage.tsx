import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { loadHandoverToken } from "@/services/api/handoverToken";
import { LogoLockup } from "@/shared/ui/Logo";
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
  } catch {}
}

export function HandoverHomePage() {
  const api = useApi();
  const navigate = useNavigate();
  const [demoIds] = useState<string[]>(() => loadDemoIds());

  // 시연 시작: 시드 인수인계를 만들고(처음부터 다시면 reset) 그 화면으로 간다. 다음에 이어 하도록 id를 남긴다.
  const seed = useMutation({
    mutationFn: (reset: boolean) => api.seedHandoverDemo(reset || undefined),
    onSuccess(handover) {
      saveDemoId(handover.id);
      void navigate(`/handover/${handover.id}`);
    },
  });

  return (
    <div className={s.wrap}>
      {/* 상단 헤더 */}
      <header className={s.topBar}>
        <LogoLockup height={28} />
      </header>

      <div className={s.inner}>
        {/* ── 히어로 ── */}
        <section className={s.hero}>
          <div>
            <p className={s.eyebrow}>공공기관 인수인계 도우미</p>
            <h1 className={s.heroTitle}>
              떠나시기 전에,<br />
              하루 몇 분만<br />
              <em>이야기해 주세요</em>
            </h1>
            <p className={s.lead}>
              업무 문서를 보면서 궁금한 걸 하나씩 여쭤볼게요.
              말씀해 주신 그대로 후임자를 위한 인수인계서가 차곡차곡 채워져요.
            </p>

            <div className={s.heroActions}>
              <button
                type="button"
                className={s.btnPrimary}
                onClick={() => seed.mutate(false)}
                disabled={seed.isPending}
              >
                {seed.isPending ? "준비 중…" : "시연 시작하기"}
              </button>
              <button
                type="button"
                className={s.btnSoft}
                onClick={() => seed.mutate(true)}
                disabled={seed.isPending}
              >
                처음부터 다시
              </button>
            </div>
            {seed.isError && (
              <p className={s.error} role="alert">
                {handoverErrorMessage(seed.error)}
              </p>
            )}

            <p className={s.heroSub}>처음 설정은 5분이면 끝나요.</p>
          </div>

          {/* 오른쪽 미리보기 */}
          <div className={s.vis} aria-hidden="true">
            <div className={s.vCard}>
              <span className={s.vHead}>인수인계서 · 애매할 때 판단 기준</span>
              <p className={s.vBody}>
                위반건축물 민원은 보통 건축과로 보내지만,{" "}
                <mark>도로를 점용한 경우는 건설과로</mark> 넘긴다.
              </p>
            </div>
            <div className={s.vCardAccent}>
              <span className={s.qlabel}>여쭤볼게요</span>
              <p className={s.qText}>도로 점용 여부는 무엇을 보고 판단하셨어요?</p>
              <span className={s.micBtn}>🎙 말로 답하기</span>
            </div>
            <p className={s.vCap}>빈 칸마다 질문이 있고, 그 자리에서 답하면 칸이 채워져요.</p>
          </div>
        </section>

        {/* ── 이렇게 함께해요 ── */}
        <section className={s.section}>
          <h2>이렇게 함께해요</h2>
          <ol className={s.how}>
            <li className={s.howItem}>
              <span className={s.howNum}>처음 5분</span>
              <b>떠나는 날과 문서를 알려 주세요</b>
              <p>업무분장표와 매뉴얼을 주시면 맡은 업무를 찾아서, 완성 목표일까지 여쭤볼 걸 나눠 둘게요.</p>
            </li>
            <li className={s.howItem}>
              <span className={s.howNum}>하루 8분쯤</span>
              <b>편하실 때 몇 가지만 답해 주세요</b>
              <p>문서의 한 곳을 짚어서 여쭤볼게요. 말로 하셔도 되고 글로 쓰셔도 돼요.</p>
            </li>
            <li className={s.howItem}>
              <span className={s.howNum}>떠나기 3일 전</span>
              <b>훑어보시고 후임자에게 넘겨 주세요</b>
              <p>남은 3일 동안 후임자가 미리 읽고, 궁금한 건 바로 물어볼 수 있어요.</p>
            </li>
          </ol>
        </section>

        {/* ── 약속 ── */}
        <section className={s.promise}>
          <div>
            <p className={s.promiseLabel}>지어내지 않아요</p>
            <p>말씀하신 것만 적어요. 모르는 건 모른다고 할게요.</p>
          </div>
          <div>
            <p className={s.promiseLabel}>모든 문장에 원래 말씀이 붙어 있어요</p>
            <p>문장을 누르면 어떤 질문에 어떻게 답하셨는지, 녹음까지 들을 수 있어요.</p>
          </div>
          <div>
            <p className={s.promiseLabel}>넘기는 건 전임자가 정해요</p>
            <p>직접 확인하고 넘기시기 전에는 후임자가 볼 수 없어요.</p>
          </div>
        </section>

        {/* ── 실제 사용 / 이전 세션 ── */}
        <section>
          <Link to="/handover/new" className={s.btnPrimary}>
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
      </div>
    </div>
  );
}
