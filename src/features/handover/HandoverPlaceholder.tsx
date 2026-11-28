import type { ReactNode } from "react";
import { ButtonLink } from "@/shared/ui";
import s from "./placeholder.module.css";

/** 아직 만들지 않은 넘겨줘 화면. 각 이슈(#N)에서 자기 화면으로 바꾼다. */
export function HandoverPlaceholder({
  title,
  issue,
  link,
  footer,
}: {
  title: string;
  issue: number;
  link?: { to: string; label: string };
  /** 화면 아래에 붙는 것(전임자 탭 막대 등). */
  footer?: ReactNode;
}) {
  return (
    <div className={s.page}>
      <main className={s.body}>
        <h1>{title}</h1>
        <p>이 화면은 #{issue}에서 만들어요</p>
        {link && (
          <ButtonLink to={link.to} variant="secondary">
            {link.label}
          </ButtonLink>
        )}
      </main>
      {footer}
    </div>
  );
}
