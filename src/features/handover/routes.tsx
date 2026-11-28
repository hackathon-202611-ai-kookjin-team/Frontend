// 넘겨줘 경로마다 그리는 화면(App.tsx의 경로 표). 각자 맡은 이슈의 컴포넌트 하나만 자기 화면으로 바꾼다.
import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { saveHandoverToken } from "@/services/api/handoverToken";
import { HandoverHomePage } from "./HandoverHomePage";
import { SetupPage } from "./setup/SetupPage";
import { TodayPage } from "./today/TodayPage";
import { SuccessorPage } from "./successor/SuccessorPage";
import { SheetPage } from "./sheet/SheetPage";
import { DashboardPage } from "./dashboard/DashboardPage";
import { HistoryPage } from "./history/HistoryPage";
import { BlanksPage } from "./blanks/BlanksPage";
import { FilesPage } from "./files/FilesPage";
import { QuestionsPage } from "./questions/QuestionsPage";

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
  return <TodayPage handoverId={handoverId} />;
}

/** /handover/:handoverId/document — 전임자 · 자라는 인수인계서(#6) */
export function HandoverSheetRoute() {
  const { handoverId = "" } = useParams();
  return <SheetPage handoverId={handoverId} />;
}

/** /handover/:handoverId/successor?token=… — 후임자(#7) */
export function HandoverSuccessorRoute() {
  const { handoverId = "" } = useParams();
  useSuccessorLinkToken(handoverId);
  return <SuccessorPage handoverId={handoverId} />;
}

/** /handover/:handoverId/dashboard — 홈 대시보드 */
export function HandoverDashboardRoute() {
  const { handoverId = "" } = useParams();
  return <DashboardPage handoverId={handoverId} />;
}

/** /handover/:handoverId/history — 답한 기록 */
export function HandoverHistoryRoute() {
  const { handoverId = "" } = useParams();
  return <HistoryPage handoverId={handoverId} />;
}

/** /handover/:handoverId/document/blanks — 빈 칸 */
export function HandoverBlanksRoute() {
  const { handoverId = "" } = useParams();
  return <BlanksPage handoverId={handoverId} />;
}

/** /handover/:handoverId/files — 업무 문서·목록 */
export function HandoverFilesRoute() {
  const { handoverId = "" } = useParams();
  return <FilesPage handoverId={handoverId} />;
}

/** /handover/:handoverId/questions — 받은 질문 */
export function HandoverQuestionsRoute() {
  const { handoverId = "" } = useParams();
  return <QuestionsPage handoverId={handoverId} />;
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
