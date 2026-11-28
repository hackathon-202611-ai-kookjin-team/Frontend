// 후임자 · 내가 물어본 것 (시안 vMine). 인수인계서에 없어 전임자에게 넘긴 질문 목록.
import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { HandoverAskResult, HandoverAsked } from "@/domain/types";
import { fmtD } from "./succShared";

type Reask = { state: "wait" } | { state: "done"; result: HandoverAskResult } | { state: "error"; message: string };

export function MinePage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const [reask, setReask] = useState<Record<string, Reask>>({});

  const asked = useQuery({
    queryKey: ["handover", handoverId, "asked"],
    queryFn: () => api.getSuccessorAsked(handoverId),
  });

  const ask = useMutation({
    mutationFn: (q: string) => api.askSuccessor(handoverId, q),
  });

  const doReask = (item: HandoverAsked) => {
    if (ask.isPending) return;
    setReask((r) => ({ ...r, [item.question_id]: { state: "wait" } }));
    ask.mutate(item.question, {
      onSuccess(result) {
        setReask((r) => ({ ...r, [item.question_id]: { state: "done", result } }));
        void qc.invalidateQueries({ queryKey: ["handover", handoverId, "asked"] });
      },
      onError(err) {
        setReask((r) => ({ ...r, [item.question_id]: { state: "error", message: handoverErrorMessage(err) } }));
      },
    });
  };

  const items = asked.data ?? [];
  const successorPath = `/handover/${handoverId}/successor`;

  return (
    <div className="page">
      <div className="ph">
        <div>
          <h1>내가 물어본 것</h1>
          <p>인수인계서에 없어서 전임자에게 대신 여쭤본 질문이에요. 답이 오면 인수인계서에도 들어가요.</p>
        </div>
      </div>
      {asked.isLoading ? (
        <div className="skeleton" aria-busy="true"><i /><i /><small>불러오고 있어요…</small></div>
      ) : asked.isError ? (
        <div className="card">
          <p className="err">{handoverErrorMessage(asked.error)}</p>
          <button type="button" className="btn soft small" style={{ justifySelf: "start" }} onClick={() => void asked.refetch()}>다시 불러올게요</button>
        </div>
      ) : items.length ? (
        <ul className="mine">
          {items.map((f) => {
            const r = reask[f.question_id];
            return (
              <li key={f.question_id}>
                <span className="ctx">{fmtD(f.asked_at) ?? ""}</span>
                <b>{f.question}</b>
                {f.status === "answered" ? (
                  <>
                    <span className="chip pri" style={{ justifySelf: "start" }}>답이 왔어요</span>
                    {!r || r.state === "error" ? (
                      <>
                        {r?.state === "error" && <p className="err">{r.message}</p>}
                        <button type="button" className="btn line small" style={{ justifySelf: "start" }} disabled={ask.isPending} onClick={() => doReask(f)}>
                          다시 물어보기
                        </button>
                      </>
                    ) : r.state === "wait" ? (
                      <div className="typing"><i /><i /><i /><span>인수인계서를 찾아보고 있어요</span></div>
                    ) : r.result.status === "answered" ? (
                      <p>{r.result.answer}</p>
                    ) : (
                      <p className="sub">인수인계서에서 아직 답을 찾지 못해 전임자에게 다시 여쭤봤어요.</p>
                    )}
                  </>
                ) : (
                  <span className="chip gray" style={{ justifySelf: "start" }}>답을 기다리고 있어요</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card empty-state">
          <h2>아직 물어본 게 없어요</h2>
          <p>인수인계서 화면 오른쪽에서 궁금한 걸 물어보세요. 없는 내용은 전임자에게 대신 여쭤볼게요.</p>
          <Link className="btn primary" to={successorPath}>인수인계서로 가기</Link>
        </div>
      )}
    </div>
  );
}
