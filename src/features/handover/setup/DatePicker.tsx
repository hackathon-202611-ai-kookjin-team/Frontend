import { useState, useEffect, useRef } from "react";
import s from "./datePicker.module.css";

interface Props {
  value: string;       // "YYYY-MM-DD" or ""
  min?: string;        // "YYYY-MM-DD"
  onChange: (ymd: string) => void;
  id?: string;
  ariaLabel?: string;
  hasError?: boolean;
  "data-testid"?: string;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function parseYmd(ymd: string): { y: number; m: number; d: number } | null {
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return null;
  return { y, m: m - 1, d };
}

function toYmd(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function DatePicker({ value, min, onChange, id, ariaLabel, hasError, "data-testid": testId }: Props) {
  const parsed = parseYmd(value);
  const today = new Date();
  const minParsed = parseYmd(min ?? "");

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.y ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed?.m ?? today.getMonth());
  const wrapRef = useRef<HTMLDivElement>(null);

  // 바깥 클릭 시 닫기
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // value 바뀌면 뷰 동기화
  useEffect(() => {
    if (parsed) { setViewYear(parsed.y); setViewMonth(parsed.m); }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  function isDisabled(y: number, m: number, d: number) {
    if (!minParsed) return false;
    const ymd = toYmd(y, m, d);
    return ymd < (min ?? "");
  }

  function selectDay(d: number) {
    const ymd = toYmd(viewYear, viewMonth, d);
    if (isDisabled(viewYear, viewMonth, d)) return;
    onChange(ymd);
    setOpen(false);
  }

  // 이번 달 첫 번째 날의 요일
  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const totalDays = daysInMonth(viewYear, viewMonth);
  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => i + 1),
  ];
  // 6줄 맞추기
  while (cells.length % 7 !== 0) cells.push(null);

  const displayValue = parsed
    ? `${parsed.y}년 ${parsed.m + 1}월 ${parsed.d}일`
    : "";

  return (
    <div className={s.wrap} ref={wrapRef}>
      {/* 테스트·접근성용 input — 시각적으로 숨김, fireEvent.change로 값 세팅 가능 */}
      <input
        type="date"
        aria-label={ariaLabel}
        value={value}
        min={min}
        data-testid={testId}
        onChange={(e) => onChange(e.target.value)}
        style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none", overflow: "hidden", clip: "rect(0,0,0,0)", whiteSpace: "nowrap" }}
        tabIndex={-1}
      />
      {/* 텍스트 표시 + 아이콘 버튼 */}
      <button
        type="button"
        id={id}
        aria-label="달력 열기"
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`${s.trigger} ${hasError ? s.triggerError : ""} ${open ? s.triggerOpen : ""}`}
        onClick={() => setOpen(o => !o)}
      >
        <span className={`${s.triggerText} ${!displayValue ? s.triggerPlaceholder : ""}`}>
          {displayValue || "날짜 선택"}
        </span>
        <svg className={s.icon} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <rect x="2" y="4" width="16" height="14" rx="3" />
          <path d="M2 8h16M6 2v4M14 2v4" strokeLinecap="round" />
        </svg>
      </button>

      {/* 달력 팝업 */}
      {open && (
        <div className={s.popup} role="dialog" aria-label="날짜 선택 달력">
          {/* 헤더 */}
          <div className={s.nav}>
            <button type="button" className={s.navBtn} onClick={prevMonth} aria-label="이전 달">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M10 3L5 8l5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className={s.navTitle}>{viewYear}년 {viewMonth + 1}월</span>
            <button type="button" className={s.navBtn} onClick={nextMonth} aria-label="다음 달">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M6 3l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          {/* 요일 헤더 */}
          <div className={s.grid}>
            {WEEKDAYS.map(w => (
              <span key={w} className={`${s.cell} ${s.weekday} ${w === "일" ? s.sun : w === "토" ? s.sat : ""}`}>{w}</span>
            ))}

            {/* 날짜 셀 */}
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} className={s.cell} />;
              const ymd = toYmd(viewYear, viewMonth, d);
              const isSelected = ymd === value;
              const isToday = viewYear === today.getFullYear() && viewMonth === today.getMonth() && d === today.getDate();
              const disabled = isDisabled(viewYear, viewMonth, d);
              const isSun = new Date(viewYear, viewMonth, d).getDay() === 0;
              const isSat = new Date(viewYear, viewMonth, d).getDay() === 6;
              return (
                <button
                  key={d}
                  type="button"
                  className={`${s.cell} ${s.day}
                    ${isSelected ? s.selected : ""}
                    ${isToday && !isSelected ? s.today : ""}
                    ${disabled ? s.disabled : ""}
                    ${isSun && !isSelected ? s.sun : ""}
                    ${isSat && !isSelected ? s.sat : ""}
                  `}
                  onClick={() => selectDay(d)}
                  disabled={disabled}
                  aria-label={`${viewYear}년 ${viewMonth + 1}월 ${d}일${isSelected ? " (선택됨)" : ""}${isToday ? " (오늘)" : ""}`}
                  aria-pressed={isSelected}
                >
                  {d}
                </button>
              );
            })}
          </div>

          {/* 하단 — 오늘 / 삭제 */}
          <div className={s.footer}>
            <button type="button" className={s.footerBtn} onClick={() => { onChange(""); setOpen(false); }}>
              삭제
            </button>
            <button
              type="button"
              className={s.footerBtnRight}
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
              }}
            >
              이번 달
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
