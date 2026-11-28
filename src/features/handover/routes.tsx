// 넘겨줘 경로마다 그리는 화면(App.tsx의 경로 표). 각자 맡은 이슈의 컴포넌트 하나만 자기 화면으로 바꾼다.
import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { saveHandoverToken } from "@/services/api/handoverToken";
import { HandoverHomePage } from "./HandoverHomePage";
import { SetupPage } from "./setup/SetupPage";
import { TodayPage } from "./today/TodayPage";
import { SuccessorPage } from "./successor/SuccessorPage";
import { SheetPage } from "./sheet/SheetPage";
import { HomePage } from "./home/HomePage";
import { HistoryPage } from "./history/HistoryPage";
import { GapsPage } from "./gaps/GapsPage";
import { FilesPage } from "./files/FilesPage";
import { InboxPage } from "./inbox/InboxPage";
import { SettingsPage } from "./settings/SettingsPage";
import { MinePage } from "./successor/MinePage";
import { HandoverShell } from "./HandoverShell";

/** /handover — 넘겨줘 첫 화면(#3) */
export function HandoverHomeRoute() {
  return <HandoverHomePage />;
}

/** /handover/new — 시작 설정(#4) */
export function HandoverNewRoute() {
  return <SetupPage />;
}

/** /handover/:handoverId — 전임자 · 오늘의 질문(#5) */
export function HandoverTodayRoute() {
  const { handoverId = "" } = useParams();
  return (
    <HandoverShell role="owner">
      <TodayPage handoverId={handoverId} />
    </HandoverShell>
  );
}

/** /handover/:handoverId/document — 전임자 · 자라는 인수인계서(#6) */
export function HandoverSheetRoute() {
  const { handoverId = "" } = useParams();
  return (
    <HandoverShell role="owner">
      <SheetPage handoverId={handoverId} />
    </HandoverShell>
  );
}

/** /handover/:handoverId/successor?token=… — 후임자(#7) */
export function HandoverSuccessorRoute() {
  const { handoverId = "" } = useParams();
  useSuccessorLinkToken(handoverId);
  return (
    <HandoverShell role="successor">
      <SuccessorPage handoverId={handoverId} />
    </HandoverShell>
  );
}

/**
 * 후임자가 받은 링크(`successor_url`, `?token=…`)의 토큰을 이 기기에 보관하고 주소창에서 지운다.
 * 보관은 그리는 도중에 바로 해서(같은 값을 다시 저장해도 같다), 아래 화면의 첫 요청부터 토큰이 실린다.
 */
export function useSuccessorLinkToken(handoverId: string) {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = params.get("token");
  const saved = useRef<string | null>(null);
  if (token && handoverId && saved.current !== `${handoverId}:${token}`) {
    saveHandoverToken(handoverId, "successor", token);
    saved.current = `${handoverId}:${token}`;
  }
  useEffect(() => {
    if (!token) return;
    const rest = new URLSearchParams(params);
    rest.delete("token");
    const search = rest.toString();
    // 토큰이 주소창·방문 기록에 남지 않게 지금 기록을 바꿔 끼운다.
    void navigate({ pathname: location.pathname, search: search ? `?${search}` : "", hash: location.hash }, { replace: true });
  }, [token, params, location.pathname, location.hash, navigate]);
}

/** 시안의 전임자 화면들(홈·답한 기록·빈 칸·업무 문서·받은 질문·일정). 주소: /handover/:id(홈), /:id/<page> */
const OWNER_PAGES = {
  home: HomePage,
  history: HistoryPage,
  gaps: GapsPage,
  files: FilesPage,
  inbox: InboxPage,
  settings: SettingsPage,
} as const;

export function HandoverOwnerPageRoute({ page }: { page: keyof typeof OWNER_PAGES }) {
  const { handoverId = "" } = useParams();
  const Page = OWNER_PAGES[page];
  return (
    <HandoverShell role="owner">
      <Page handoverId={handoverId} />
    </HandoverShell>
  );
}

/** /handover/:handoverId/successor/asked — 후임자 · 내가 물어본 것(시안 vMine) */
export function HandoverSuccessorMineRoute() {
  const { handoverId = "" } = useParams();
  useSuccessorLinkToken(handoverId);
  return (
    <HandoverShell role="successor">
      <MinePage handoverId={handoverId} />
    </HandoverShell>
  );
}
