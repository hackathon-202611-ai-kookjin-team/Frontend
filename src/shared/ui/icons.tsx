import type { ReactNode } from "react";

// 화면에서 쓰는 선 그림(16px, 글자색을 따른다). 모두 장식이라 화면 읽기 프로그램에는 숨긴다.

function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const ChecklistIcon = () => (
  <Icon>
    <path d="M2.4 4.2l1 1 1.8-2M2.4 9l1 1 1.8-2M7.6 4.4h6M7.6 9.2h6M2.6 13h10.8" />
  </Icon>
);

export const DocIcon = () => (
  <Icon>
    <path d="M4 1.8h5.2L12.4 5v8.4a.8.8 0 0 1-.8.8H4a.8.8 0 0 1-.8-.8V2.6a.8.8 0 0 1 .8-.8zM9 1.8V5.2h3.4M5.6 8.4h4.8M5.6 11h4.8" />
  </Icon>
);
