import { NavLink } from "react-router";
import { ChecklistIcon, DocIcon } from "@/shared/ui/icons";
import s from "./ownerNav.module.css";

/** 전임자 휴대폰 화면(오늘의 질문 · 인수인계서)의 아래 탭 막대. 지금 화면은 `aria-current="page"`. */
export function OwnerNav({ handoverId }: { handoverId: string }) {
  const base = `/handover/${encodeURIComponent(handoverId)}`;
  return (
    <>
      <div className={s.spacer} aria-hidden />
      <nav className={s.nav} aria-label="인수인계 메뉴">
        <NavLink to={base} end className={s.tab}>
          <ChecklistIcon />
          오늘의 질문
        </NavLink>
        <NavLink to={`${base}/document`} className={s.tab}>
          <DocIcon />
          인수인계서
        </NavLink>
      </nav>
    </>
  );
}
