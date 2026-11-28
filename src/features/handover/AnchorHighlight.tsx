import { useEffect, useRef } from "react";
import { useApi } from "@/services/ServicesContext";
import type { HandoverAnchor } from "@/domain/types";
import type { HandoverRole } from "@/services/api/handoverToken";
import s from "./anchorHighlight.module.css";

interface Props {
  handoverId: string;
  anchor: HandoverAnchor;
  /** owner(기본) 또는 successor 역할의 토큰으로 그림을 연다. */
  role?: HandoverRole;
  /** 하이라이트 색조. global.css --tone-* 변수 이름(예: "question", "gap"). 없으면 기본 파란색. */
  tone?: string;
  className?: string;
}

/**
 * 인수인계 문서의 한 쪽을 그리고, 앵커 box 위치에 하이라이트 상자를 올린다.
 * box가 null이면 발췌(excerpt)만 보여 준다.
 */
export function AnchorHighlight({ handoverId, anchor, role = "owner", tone, className }: Props) {
  const api = useApi();
  const boxRef = useRef<HTMLDivElement>(null);

  const src = api.handoverPageImageUrl(handoverId, anchor.document_id, anchor.page, 1200, role);

  // 그림이 로드된 뒤 하이라이트 상자 위치로 스크롤한다.
  useEffect(() => {
    if (!anchor.box || !boxRef.current) return;
    boxRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [anchor.box, anchor.page]);

  return (
    <figure
      className={[s.container, className].filter(Boolean).join(" ")}
      data-tone={tone}
      aria-label={anchor.label}
    >
      <div className={s.page}>
        <img src={src} alt={`${anchor.label} ${anchor.page}쪽`} className={s.img} />
        {anchor.box && (
          <div
            ref={boxRef}
            className={s.box}
            style={{
              left: `${anchor.box[0] * 100}%`,
              top: `${anchor.box[1] * 100}%`,
              width: `${(anchor.box[2] - anchor.box[0]) * 100}%`,
              height: `${(anchor.box[3] - anchor.box[1]) * 100}%`,
            }}
          />
        )}
      </div>
      {anchor.excerpt && <figcaption className={s.excerpt}>{anchor.excerpt}</figcaption>}
    </figure>
  );
}
