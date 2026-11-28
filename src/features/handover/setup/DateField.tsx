import { useEffect, useRef, useState } from "react";
import s from "./dateField.module.css";

interface Props {
  id: string;
  /** "YYYY-MM-DD" 또는 빈 문자열 */
  value: string;
  /** 고를 수 있는 가장 이른 날 "YYYY-MM-DD" */
  min?: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/** 날짜 글자를 시간대와 상관없이 다루려고 UTC로만 계산한다. */
const parse = (v: string) => {
  const [y, m, d] = v.split("-").map(Number);
  return { y: y!, m: m! - 1, d: d! };
};
const label = (v: string) => {
  const { y, m, d } = parse(v);
  const w = WEEK[new Date(Date.UTC(y, m, d)).getUTCDay()];
  return `${y}년 ${m + 1}월 ${d}일 (${w})`;
};

/** 시안 색에 맞춘 날짜 고르기. 브라우저 기본 달력(mm/dd/yyyy) 대신 쓴다. */
export function DateField({ id, value, min, onChange, placeholder = "날짜를 골라 주세요" }: Props) {
  const [open, setOpen] = useState(false);
  const base = value || min || ymd(new Date().getFullYear(), new Date().getMonth(), 1);
  const [view, setView] = useState(() => ({ y: parse(base).y, m: parse(base).m }));
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const toggle = () => {
    if (!open) { const p = parse(value || base); setView({ y: p.y, m: p.m }); }
    setOpen((v) => !v);
  };
  const move = (step: number) => setView(({ y, m }) => {
    const t = new Date(Date.UTC(y, m + step, 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() };
  });

  const first = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay();
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells: Array<number | null> = [...Array<null>(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const minMonth = min ? min.slice(0, 7) : "";
  const canPrev = !minMonth || `${view.y}-${pad(view.m + 1)}` > minMonth;

  return (
    <div className={s.wrap} ref={wrap}>
      {/* 값은 이 입력이 갖는다(라벨·폼·읽기 도구용). 화면에는 아래 버튼과 달력이 보인다. */}
      <input className="vh" type="date" id={id} value={value} min={min} tabIndex={-1} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className={`${s.trigger} ${value ? "" : s.empty} ${open ? s.on : ""}`} onClick={toggle} aria-haspopup="dialog" aria-expanded={open}>
        <span>{value ? label(value) : placeholder}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      {open && (
        <div className={s.pop} role="dialog" aria-label="날짜 고르기">
          <div className={s.head}>
            <button type="button" className={s.nav} onClick={() => move(-1)} disabled={!canPrev} aria-label="이전 달">‹</button>
            <b aria-live="polite">{view.y}년 {view.m + 1}월</b>
            <button type="button" className={s.nav} onClick={() => move(1)} aria-label="다음 달">›</button>
          </div>
          <div className={s.grid} aria-hidden>
            {WEEK.map((w) => <span key={w} className={s.week}>{w}</span>)}
          </div>
          <div className={s.grid}>
            {cells.map((d, i) => {
              if (d === null) return <span key={`b${i}`} />;
              const v = ymd(view.y, view.m, d);
              const off = !!min && v < min;
              return (
                <button
                  key={v}
                  type="button"
                  className={`${s.day} ${v === value ? s.picked : ""}`}
                  disabled={off}
                  aria-pressed={v === value}
                  aria-label={label(v)}
                  onClick={() => { onChange(v); setOpen(false); }}
                >
                  {d}
                </button>
              );
            })}
          </div>
          {min && <p className={s.hint}>{label(min)}부터 고를 수 있어요</p>}
        </div>
      )}
    </div>
  );
}
