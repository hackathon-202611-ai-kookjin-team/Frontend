import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/services/ServicesContext";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { HandoverBasis, HandoverSectionKey, HandoverSentence, HandoverSheet, HandoverToday } from "@/domain/types";

const SECTIONS: { key: HandoverSectionKey; label: string }[] = [
  { key: "procedure", label: "일의 순서" },
  { key: "exceptions", label: "애매할 때 판단 기준" },
  { key: "people", label: "같이 일하는 사람" },
  { key: "schedule", label: "꼭 챙길 일정" },
  { key: "mistakes", label: "자주 하는 실수" },
];

interface Item {
  sentence: HandoverSentence;
  taskName: string;
  section: string;
}

/**
 * 답한 기록(시안 vHistory). 인수인계서 문장을 적힌 날(`added_on`)별로 묶고,
 * 문장마다 근거가 된 말씀(`basis.quote`)과 그 녹음 구간, 오늘 질문이면 여쭌 질문까지 보여 준다.
 * 지난 날의 질문 글은 API가 주지 않아(`/today`는 오늘 것만) 오늘 문장에만 "AI가 여쭌 것"이 붙는다.
 */
export function HistoryPage({ handoverId }: { handoverId: string }) {
  const api = useApi();
  const { data: handover } = useQuery({
    queryKey: ["handover", handoverId],
    queryFn: () => api.getHandover(handoverId),
  });
  const { data: sheet, isPending, isError, error, refetch } = useQuery({
    queryKey: ["handover", handoverId, "sheet"],
    queryFn: () => api.getHandoverSheet(handoverId),
  });
  const { data: today } = useQuery({
    queryKey: ["handover", handoverId, "today"],
    queryFn: () => api.getHandoverToday(handoverId),
  });

  const head = (
    <div className="ph">
      <div>
        <h1>답한 기록</h1>
        <p>날마다 무엇을 여쭤봤고 어떻게 답하셨는지, 그리고 인수인계서에 어떻게 적었는지 모았어요.</p>
      </div>
    </div>
  );

  if (isPending) {
    return (
      <div className="page">
        {head}
        <div className="card empty-state" role="status">
          <p>기록을 불러오는 중이에요…</p>
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className="page">
        {head}
        <div className="card empty-state" role="alert">
          <p>{handoverErrorMessage(error)}</p>
          <button type="button" className="btn line small" onClick={() => void refetch()}>
            다시 불러오기
          </button>
        </div>
      </div>
    );
  }

  const days = groupByDay(sheet);
  const prompts = turnPrompts(today);
  const ownerName = handover?.owner_name ?? null;
  const dayIndexOf = (iso: string) => {
    const base = handover ?? (today ? { today: today.today, day_index: today.day_index } : null);
    if (!base) return null;
    const n = base.day_index - daysBetween(iso, base.today);
    return n >= 1 ? n : null;
  };

  return (
    <div className="page">
      {head}
      {days.length === 0 ? (
        <div className="card empty-state">
          <h2>아직 답한 게 없어요</h2>
        </div>
      ) : (
        days.map(([day, list]) => {
          const n = dayIndexOf(day);
          return (
            <section key={day} className="hday">
              <h2>
                {fmtDate(day)}
                {n ? ` · ${n}일째` : ""} · {list.length}문장
              </h2>
              {list.map((it) => (
                <HistoryItem
                  key={it.sentence.id}
                  handoverId={handoverId}
                  item={it}
                  ownerName={ownerName}
                  prompts={prompts}
                />
              ))}
            </section>
          );
        })
      )}
    </div>
  );
}

function HistoryItem({
  handoverId,
  item,
  ownerName,
  prompts,
}: {
  handoverId: string;
  item: Item;
  ownerName: string | null;
  prompts: Map<string, string>;
}) {
  const api = useApi();
  const { sentence } = item;
  // 같은 답에서 나온 근거는 한 묶음으로: 말씀 한 줄(인용마다 형광펜) + 녹음 하나.
  const bases = sentence.basis;
  const byAnswer = new Map<string, HandoverBasis[]>();
  for (const b of bases) byAnswer.set(b.answer_id, [...(byAnswer.get(b.answer_id) ?? []), b]);
  const asked = uniqueBy(
    bases.map((b) => (b.turn_id ? prompts.get(b.turn_id) : undefined)).filter((p): p is string => !!p),
    (p) => p,
  );
  return (
    <div className="hitem">
      {asked.map((q) => (
        <div key={q} className="ev-row">
          <span className="who ai">AI가 여쭌 것</span>
          <p>{q}</p>
        </div>
      ))}
      {[...byAnswer.entries()].map(([answerId, group]) => (
        <BasisRows key={answerId} group={group} ownerName={ownerName} audioUrl={audioUrl(api, handoverId, group)} />
      ))}
      <div className="hs">
        <span className="who">
          인수인계서에 적은 문장 · {item.taskName} › {item.section}
        </span>
        <p>{sentence.text}</p>
        <Link
          className="link"
          to={`/handover/${handoverId}/document`}
          style={{ justifySelf: "start", fontSize: 13 }}
        >
          인수인계서에서 보기 ›
        </Link>
      </div>
    </div>
  );
}

function BasisRows({ group, ownerName, audioUrl }: { group: HandoverBasis[]; ownerName: string | null; audioUrl: string | null }) {
  const quotes = uniqueBy(group, (b) => b.quote);
  const timed = group.filter((b) => b.start_ms !== null);
  const startMs = timed.length ? Math.min(...timed.map((b) => b.start_ms!)) : null;
  const ends = timed.map((b) => b.end_ms).filter((v): v is number => v !== null);
  const endMs = ends.length ? Math.max(...ends) : null;
  return (
    <>
      <div className="ev-row">
        <span className="who">{ownerName ? `${ownerName} 님이 하신 말씀` : "하신 말씀"}</span>
        <p>
          {quotes.map((b, i) => (
            <span key={i}>
              {i > 0 && " … "}
              <mark className="hl-me">{b.quote}</mark>
            </span>
          ))}
        </p>
      </div>
      {audioUrl ? (
        <Player url={audioUrl} startMs={startMs} endMs={endMs} />
      ) : (
        <p className="note">글로 쓰신 답이라 녹음은 없어요.</p>
      )}
    </>
  );
}

/* 녹음 플레이어(시안 player): 그 말씀 구간만 들려준다. */
function Player({ url, startMs, endMs }: { url: string; startMs: number | null; endMs: number | null }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [failed, setFailed] = useState(false);
  const start = (startMs ?? 0) / 1000;
  const end = endMs !== null && endMs > (startMs ?? 0) ? endMs / 1000 : null;
  const dur = end !== null ? end - start : null;

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = () => {
    if (!audioRef.current) {
      const a = new Audio(url);
      a.ontimeupdate = () => {
        setElapsed(Math.max(0, a.currentTime - start));
        if (end !== null && a.currentTime >= end) {
          a.pause();
          setPlaying(false);
        }
      };
      a.onended = () => setPlaying(false);
      a.onerror = () => {
        setFailed(true);
        setPlaying(false);
      };
      audioRef.current = a;
    }
    const a = audioRef.current;
    if (playing) {
      a.pause();
      setPlaying(false);
      return;
    }
    if (a.currentTime < start || (end !== null && a.currentTime >= end)) a.currentTime = start;
    setFailed(false);
    a.play().then(
      () => setPlaying(true),
      () => {
        setFailed(true);
        setPlaying(false);
      },
    );
  };

  const pct = dur ? Math.min(100, (elapsed / dur) * 100) : 0;
  return (
    <div className="player">
      <button type="button" className="play" onClick={toggle} aria-label={playing ? "녹음 멈추기" : "녹음 듣기"}>
        {playing ? (
          <svg viewBox="0 0 24 24" aria-hidden focusable="false">
            <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden focusable="false">
            <path d="M7 4l13 8-13 8z" fill="currentColor" />
          </svg>
        )}
      </button>
      <div className="trk">
        <div className="rail2">
          <i style={{ width: `${pct}%` }} />
        </div>
        <small>
          {failed
            ? "녹음을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요."
            : `녹음 ${mmss(elapsed)}${dur ? ` / ${mmss(dur)}` : ""}`}
        </small>
      </div>
    </div>
  );
}

// ── 헬퍼 ──────────────────────────────────────────────────────

function audioUrl(api: ReturnType<typeof useApi>, handoverId: string, group: HandoverBasis[]) {
  // 녹음 위치가 없으면 타자 답이다(API §8: 타자 답이면 start_ms·end_ms가 null).
  if (!group.some((b) => b.start_ms !== null)) return null;
  return api.handoverMediaUrl(handoverId, `/api/handovers/${handoverId}/answers/${group[0]!.answer_id}/audio`, "owner");
}

/** 적힌 날 최신순, 그날 안에서는 업무·칸 순서대로. */
function groupByDay(sheet: HandoverSheet): [string, Item[]][] {
  const map = new Map<string, Item[]>();
  for (const task of sheet.tasks) {
    for (const { key, label } of SECTIONS) {
      for (const sentence of task.sections[key] ?? []) {
        const day = sentence.added_on;
        if (!map.has(day)) map.set(day, []);
        map.get(day)!.push({ sentence, taskName: task.name, section: label });
      }
    }
  }
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
}

function turnPrompts(today: HandoverToday | undefined) {
  const map = new Map<string, string>();
  for (const q of today?.questions ?? []) for (const t of q.turns) map.set(t.id, t.prompt);
  return map;
}

function uniqueBy<T>(list: T[], key: (v: T) => string) {
  const seen = new Set<string>();
  return list.filter((v) => {
    const k = key(v);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function daysBetween(fromIso: string, toIso: string) {
  const ms = Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}월 ${d}일 (${WEEK[day]})`;
}

function mmss(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
