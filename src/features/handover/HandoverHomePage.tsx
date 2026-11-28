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

const LOGO = (
  <svg viewBox="0 0 32 32" aria-hidden="true" className={s.logoSvg}>
    <rect className={s.lgBg} width="32" height="32" rx="9" />
    <path className={s.lgBubble} d="M10 8.5h12a3.5 3.5 0 0 1 3.5 3.5v6.5a3.5 3.5 0 0 1-3.5 3.5h-5.6l-4.3 3.3c-.6.4-1.3 0-1.3-.6V22H10a3.5 3.5 0 0 1-3.5-3.5V12A3.5 3.5 0 0 1 10 8.5z" />
    <path className={s.lgArrow} d="M11.5 15.25h8.5M16.75 12l3.25 3.25-3.25 3.25" />
  </svg>
);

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
    <div className={s.ob}>
      {/* 상단 바 */}
      <div className={s.obTop}>
        <a href="/handover" className={s.brand}>
          {LOGO}
          <b>넘겨줘</b>
        </a>
        <div className={s.seg}>
          <a href="#how" className={s.segLink}>어떻게 해요?</a>
          <Link to="/handover/new" className={`${s.segLink} ${s.segActive}`}>시작하기</Link>
        </div>
      </div>

      <div className={s.obMain}>
        <div className={s.page}>
          {/* 히어로 */}
          <section className={s.hero}>
            <div className={s.heroText}>
              <p className={s.eyebrow}>AI 인수인계 도우미</p>
              <h1 className={s.heroH1}>
                전임자가 말하면<br />
                <em>AI가 듣고 적어요</em>
              </h1>
              <p className={s.lead}>
                질문에 말로 답하면 AI가 인수인계서를 완성해 줘요. 경험과 판단 기준까지 남길 수 있어요.
              </p>
              <div className={s.heroActions}>
                <button
                  className={`${s.btn} ${s.btnPrimary} ${s.btnBig}`}
                  onClick={() => seed.mutate(false)}
                  disabled={seed.isPending}
                >
                  {seed.isPending ? "준비 중…" : "시연 시작하기"}
                </button>
                <Link to="/handover/new" className={`${s.btn} ${s.btnSoft}`}>
                  새 인수인계 시작
                </Link>
              </div>
              {seed.isError && (
                <p className={s.err}>{handoverErrorMessage(seed.error)}</p>
              )}
            </div>
            <div className={s.vis}>
              <div className={s.visCard}>
                <p className={s.visH}>오늘의 질문 · 위반건축물 민원 접수</p>
                <p className={s.visS}>
                  <mark className={s.hl}>'접수 후 3일 이내 소관 부서로 이관한다'</mark>고 돼 있는데,
                  어느 부서로 보낼지 애매했던 민원이 있었나요?
                </p>
                <p className={s.visCap}>AI 질문 · 근거: 위반건축물 민원 처리지침 제5조</p>
              </div>
              <div className={s.visCard}>
                <p className={s.visH}>인수인계서에 추가됨</p>
                <p className={s.visS}>
                  도로 점용 여부는 지적도와 현장 사진을 같이 놓고 판단한다. 애매하면 건설과 도로관리팀에 먼저 묻는다.
                </p>
              </div>
            </div>
          </section>

          {/* 작동 방식 */}
          <section id="how">
            <h2 className={s.h2}>이렇게 작동해요</h2>
            <ul className={s.how}>
              <li>
                <span className={s.howNum}>1단계</span>
                <b>업무 목록과 문서 올리기</b>
                <p>업무 이름과 처리 지침, 업무분장표를 올리면 AI가 질문을 준비해요.</p>
              </li>
              <li>
                <span className={s.howNum}>2단계</span>
                <b>매일 질문에 말로 답하기</b>
                <p>하루 3~5개씩, 녹음 버튼을 누르고 편하게 말해요. AI가 받아 적어요.</p>
              </li>
              <li>
                <span className={s.howNum}>3단계</span>
                <b>후임자에게 넘기기</b>
                <p>완성된 인수인계서를 검토하고 한 번 눌러 후임자에게 전달해요.</p>
              </li>
            </ul>
          </section>

          {/* 약속 */}
          <div className={s.promise}>
            <div>
              <b>말만 하면 돼요</b>
              <p>녹음한 내용을 AI가 직접 정리해요. 타자는 필요 없어요.</p>
            </div>
            <div>
              <b>근거가 남아요</b>
              <p>모든 문장에 녹음과 원본 질문이 연결돼 있어요.</p>
            </div>
            <div>
              <b>노하우까지 담아요</b>
              <b>애매한 상황, 지혜로운 판단도 인수인계서에 적혀요.</b>
            </div>
          </div>

          {/* 이전 시연 목록 */}
          {demoIds.length > 0 && (
            <div className={s.prev}>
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
            </div>
          )}

          {/* 처음부터 다시 (숨겨진 개발용) */}
          <div className={s.resetRow}>
            <button
              className={s.resetBtn}
              onClick={() => seed.mutate(true)}
              disabled={seed.isPending}
            >
              시연 처음부터 다시
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
