import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { BrandLogo } from "@/shared/ui/Logo";
import { I } from "./home/icons";

/** 넘겨줘 첫 화면(시안 `obTop` + `vLanding`). */
export function HandoverHomePage() {
  const api = useApi();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"owner" | "successor" | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** 예시로 먼저 보기: 시연 인수인계를 만들고(토큰은 api가 보관) 그 화면을 연다. */
  const openDemo = async (who: "owner" | "successor") => {
    if (busy) return;
    setBusy(who);
    setError(null);
    try {
      const h = await api.seedHandoverDemo(true);
      const base = `/handover/${encodeURIComponent(h.id)}`;
      void navigate(who === "owner" ? base : `${base}/successor`);
    } catch (e) {
      setError(handoverErrorMessage(e));
      setBusy(null);
    }
  };

  return (
    <div className="screen" id="screen">
      <div id="app" className="ob">
        <header className="ob-top">
          <Link className="brand" to="/handover" aria-label="IT다 처음으로"><BrandLogo /><b>IT다</b></Link>
          <nav className="seg" aria-label="누구의 화면">
            <Link to="/handover" aria-current="page">전임자</Link>
            <a href="#successor" onClick={(e) => { e.preventDefault(); void openDemo("successor"); }}>후임자</a>
          </nav>
        </header>
        <main className="ob-main">
          <div className="page wide">
            <section className="hero">
              <div>
                <p className="eyebrow">공공기관 인수인계 도우미</p>
                <h1>떠나시기 전에,<br />하루 몇 분만<br /><em>이야기해 주세요</em></h1>
                <p className="lead">업무 문서를 보면서 궁금한 걸 하나씩 여쭤볼게요. 말씀해 주신 그대로 후임자를 위한 인수인계서가 차곡차곡 채워져요.</p>
                <div className="row" style={{ marginTop: 30 }}>
                  <Link className="btn primary big" to="/handover/new">시작할게요</Link>
                  <button type="button" className="btn soft big" onClick={() => void openDemo("owner")} disabled={busy !== null}>
                    {busy ? "예시를 준비하고 있어요…" : "예시로 먼저 볼게요"}
                  </button>
                </div>
                {error && <p className="sub" role="alert" style={{ marginTop: 12, color: "var(--warn)" }}>{error}</p>}
                <p className="sub" style={{ marginTop: 12 }}>처음 설정은 5분이면 끝나요.</p>
              </div>
              <div className="vis" aria-hidden="true">
                <div className="v-card">
                  <span className="v-h">인수인계서 · 애매할 때 판단 기준</span>
                  <p className="v-s">위반건축물 민원은 보통 건축과로 보내지만, <mark className="hl-me">도로를 점용한 경우는 건설과로</mark> 넘긴다.</p>
                </div>
                <div className="v-card" style={{ boxShadow: "inset 0 0 0 2px var(--pri)" }}>
                  <span className="qlabel">여쭤볼게요</span>
                  <p className="qc-q">도로 점용 여부는 무엇을 보고 판단하셨어요?</p>
                  <span className="btn primary small" style={{ justifySelf: "start" }}>{I.mic} 말로 답하기</span>
                </div>
                <p className="v-cap">빈 칸마다 질문이 있고, 그 자리에서 답하면 칸이 채워져요.</p>
              </div>
            </section>
            <section>
              <h2 className="h2">이렇게 함께해요</h2>
              <ol className="how">
                <li><span className="num">처음 5분</span><b>떠나는 날과 문서를 알려 주세요</b><p>업무분장표와 매뉴얼을 주시면 맡은 업무를 찾아서, 완성 목표일까지 여쭤볼 걸 나눠 둘게요.</p></li>
                <li><span className="num">하루 8분쯤</span><b>편하실 때 몇 가지만 답해 주세요</b><p>문서의 한 곳을 짚어서 여쭤볼게요. 말로 하셔도 되고 글로 쓰셔도 돼요.</p></li>
                <li><span className="num">떠나기 3일 전</span><b>훑어보시고 후임자에게 넘겨 주세요</b><p>남은 3일 동안 후임자가 미리 읽고, 궁금한 건 바로 물어볼 수 있어요.</p></li>
              </ol>
            </section>
            <section className="promise">
              <div><b>지어내지 않아요</b><p>말씀하신 것만 적어요. 모르는 건 모른다고 할게요.</p></div>
              <div><b>모든 문장에 원래 말씀이 붙어 있어요</b><p>문장을 누르면 어떤 질문에 어떻게 답하셨는지, 녹음까지 들을 수 있어요.</p></div>
              <div><b>넘기는 건 전임자가 정해요</b><p>직접 확인하고 넘기시기 전에는 후임자가 볼 수 없어요.</p></div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
