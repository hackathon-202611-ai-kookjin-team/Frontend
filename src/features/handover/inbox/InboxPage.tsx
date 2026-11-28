// 전임자 · 받은 질문 (시안 vInbox). 후임자가 넘긴 질문은 오늘의 질문에 kind "successor"로 들어온다(API.md §8-7).
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { HandoverQuestion } from "@/domain/types";

function fmtD(iso: string | null | undefined): string | null {
  if (!iso) return null;
  // 날짜만 온 값(YYYY-MM-DD)은 그 날로, 시각이 붙은 값은 이 기기 시간대로 읽는다.
  const date = iso.includes("T") ? new Date(iso) : new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${"일월화수목금토"[date.getDay()]})`;
}

export function InboxPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const handover = useQuery({ queryKey: ["handover", handoverId], queryFn: () => api.getHandover(handoverId) });
  const today = useQuery({ queryKey: ["handover", handoverId, "today"], queryFn: () => api.getHandoverToday(handoverId) });
  const approved = handover.data ? handover.data.phase === "preview" || handover.data.phase === "moved" : false;
  const sheet = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
    enabled: approved,
  });
  const [cur, setCur] = useState<string | null>(null);

  const h = handover.data;
  const fromSuccessor = (today.data?.questions ?? []).filter((q) => q.kind === "successor");
  const waiting = fromSuccessor.filter((q) => q.status === "pending" || q.status === "skipped" || q.id === cur);
  const answered = fromSuccessor.filter((q) => (q.status === "answered" || q.status === "not_applicable") && q.id !== cur);
  const ownerName = h?.owner_name ?? "전임자";
  const approvedOn = fmtD(sheet.data?.approved_at);

  if (handover.isLoading || today.isLoading) {
    return (
      <div className="page">
        <div className="skeleton" aria-busy="true"><i /><i /><small>받은 질문을 불러오고 있어요…</small></div>
      </div>
    );
  }
  if (handover.isError || today.isError || !h) {
    const err = handover.error ?? today.error;
    return (
      <div className="page">
        <div className="card">
          <p className="err">{err ? handoverErrorMessage(err) : "잠시 뒤 다시 시도해 주세요."}</p>
          <button type="button" className="btn soft small" style={{ justifySelf: "start" }} onClick={() => { void handover.refetch(); void today.refetch(); }}>
            다시 불러올게요
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>받은 질문</h1>
          <p>후임자가 인수인계서에서 답을 못 찾아 {ownerName} 님께 넘긴 질문이에요.</p>
        </div>
      </div>
      {approved ? (
        <div className="card" style={{ gridTemplateColumns: "auto 1fr", alignItems: "center", gap: 18 }}>
          <div className="seal" aria-hidden="true">{ownerName}<br />확인</div>
          <div>
            <h2>{approvedOn ? `${approvedOn}에 후임자에게 넘기셨어요` : "후임자에게 넘기셨어요"}</h2>
            <p className="sub" style={{ fontSize: 14 }}>
              후임자가 인수인계서에서 답을 못 찾으면 그 질문이 여기로 와요. 답해 주시면 인수인계서에도 들어가요.
            </p>
          </div>
        </div>
      ) : (
        <div className="card">
          <h2>아직 후임자에게 넘기기 전이에요</h2>
          <p className="sub" style={{ fontSize: 14 }}>
            완성 목표일은 {fmtD(h.complete_by) ?? h.complete_by}이에요. 넘기면 후임자가 미리 읽고, 궁금한 건 여기로 물어봐요.
          </p>
          <Link className="btn primary" to={`/handover/${handoverId}/document`} style={{ justifySelf: "start" }}>후임자에게 넘기기</Link>
        </div>
      )}
      {waiting.length ? (
        <div className="qlist">
          {waiting.map((q) => (
            <InboxCard
              key={q.id}
              handoverId={handoverId}
              q={q}
              ownerName={ownerName}
              active={cur === q.id}
              readOnly={h.phase === "moved"}
              onActivate={() => setCur(q.id)}
              onClose={() => setCur(null)}
            />
          ))}
        </div>
      ) : approved ? (
        <div className="card empty-state">
          <h2>기다리는 질문이 없어요</h2>
          <p>후임자가 물어본 건 모두 인수인계서에서 답을 찾았거나, 답해 주셨어요.</p>
        </div>
      ) : null}
      {answered.length > 0 && (
        <section className="hday">
          <h2>답해 주신 질문</h2>
          {answered.map((q) => (
            <div key={q.id} className="hitem">
              <div className="ev-row"><span className="who ai">후임자가 물은 것</span><p>{q.turns[0]?.prompt}</p></div>
              <div className="ev-row">
                <span className="who">{ownerName} 님 답</span>
                <p>{q.status === "not_applicable" ? "해당 없다고 답하셨어요." : q.turns.map((t) => t.transcript).filter(Boolean).join(" ")}</p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

/* ── 질문 카드 — 시안 qCard(ctx=true) + cardInner(글로 답하기) ── */
function InboxCard({
  handoverId,
  q,
  ownerName,
  active,
  readOnly,
  onActivate,
  onClose,
}: {
  handoverId: string;
  q: HandoverQuestion;
  ownerName: string;
  active: boolean;
  readOnly: boolean;
  onActivate: () => void;
  onClose: () => void;
}) {
  const api = useApi();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pendingTurn = q.turns.find((t) => t.status === "pending");
  const started = q.turns.some((t) => t.status === "answered");
  const done = q.status === "answered" || q.status === "not_applicable";

  const answer = useMutation({
    mutationFn: (transcript: string) => api.answerHandoverTurn(handoverId, q.id, pendingTurn!.id, { transcript }),
    onSuccess: async () => {
      setText("");
      setError(null);
      await qc.invalidateQueries({ queryKey: ["handover", handoverId] });
    },
    onError: (e) => setError(handoverErrorMessage(e)),
  });

  const ctx = <span className="ctx">{q.task_name} › 후임자 질문</span>;

  if (!active) {
    return (
      <div className="qcard" id={`card-${q.id}`}>
        {ctx}
        <span className="qlabel">후임자가 궁금해해요</span>
        <p className="qc-q">{q.turns[0]?.prompt}</p>
        {!readOnly && (
          <div className="row">
            <button type="button" className="btn primary small" onClick={onActivate}>{started ? "이어서 답하기" : "답하기"}</button>
            {started && <span className="sub">답하시던 중이에요</span>}
          </div>
        )}
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || !pendingTurn || answer.isPending) return;
    answer.mutate(t);
  };

  return (
    <div className="qcard active" id={`card-${q.id}`}>
      {ctx}
      <span className="qlabel"><span>후임자가 궁금해해요</span></span>
      <div className="qc-src"><span className="s-t">후임자가 인수인계서에서 답을 못 찾았어요</span></div>
      <div className="thread">
        {q.turns.map((t, i) => (
          <div key={t.id} style={{ display: "contents" }}>
            {i === 0 ? (
              <p className="qc-q">{t.prompt}</p>
            ) : (
              <div className="bubble ai"><span className="who ai">조금 더 여쭤볼게요</span><span>{t.prompt}</span></div>
            )}
            {t.transcript && (
              <div className="bubble me"><span className="who">{ownerName} 님</span><span>{t.transcript}</span></div>
            )}
          </div>
        ))}
      </div>
      {done || !pendingTurn ? (
        <div className="done-note">
          <b>고마워요. 후임자에게도 답이 생겼다고 알려 줬어요.</b>
          <div className="row"><button type="button" className="btn soft small" onClick={onClose}>접기</button></div>
        </div>
      ) : answer.isPending ? (
        <div className="typing" aria-label="정리하는 중"><i /><i /><i /><span>말씀하신 걸 적고 있어요</span></div>
      ) : (
        <form className="typebox" onSubmit={submit}>
          <label className="vh" htmlFor={`typed-${q.id}`}>글로 답하기</label>
          <textarea id={`typed-${q.id}`} placeholder="생각나시는 대로 적어 주세요." value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="err">{error}</p>}
          <div className="row end">
            <button type="button" className="btn soft small" onClick={onClose}>취소</button>
            <button type="submit" className="btn primary small" disabled={!text.trim()}>이렇게 답할게요</button>
          </div>
        </form>
      )}
    </div>
  );
}
