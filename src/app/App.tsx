import { useState } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserServices, ServicesProvider, type Services } from "@/services/ServicesContext";
import { ApiError } from "@/services/api/ExplainApi";
import {
  HandoverHomeRoute,
  HandoverNewRoute,
  HandoverSheetRoute,
  HandoverOwnerPageRoute,
  HandoverSuccessorMineRoute,
  HandoverSuccessorRoute,
  HandoverTodayRoute,
} from "@/features/handover/routes";
import { NotFound, RouteError } from "./NotFound";

/**
 * 경로 (넘겨줘 · 인수인계, 휴대폰 우선)
 *   /                               → /handover 로 보낸다
 *   /handover                       첫 화면(#3)
 *   /handover/new                   전임자 · 시작 설정(#4)
 *   /handover/:handoverId           전임자 · 홈(시안 vHome)
 *   /handover/:handoverId/today     전임자 · 오늘의 질문(#5)
 *   /handover/:handoverId/{history,gaps,files,inbox,settings} 전임자 · 시안 화면들
 *   /handover/:handoverId/document  전임자 · 자라는 인수인계서(#6)
 *   /handover/:handoverId/successor 후임자 · 받은 링크(?token=)로 인수인계서 보기(#7)
 */
const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Navigate to="/handover" replace /> },
      { path: "/handover", element: <HandoverHomeRoute /> },
      { path: "/handover/new", element: <HandoverNewRoute /> },
      { path: "/handover/:handoverId", element: <HandoverOwnerPageRoute page="home" /> },
      { path: "/handover/:handoverId/today", element: <HandoverTodayRoute /> },
      { path: "/handover/:handoverId/history", element: <HandoverOwnerPageRoute page="history" /> },
      { path: "/handover/:handoverId/gaps", element: <HandoverOwnerPageRoute page="gaps" /> },
      { path: "/handover/:handoverId/files", element: <HandoverOwnerPageRoute page="files" /> },
      { path: "/handover/:handoverId/inbox", element: <HandoverOwnerPageRoute page="inbox" /> },
      { path: "/handover/:handoverId/settings", element: <HandoverOwnerPageRoute page="settings" /> },
      { path: "/handover/:handoverId/successor/asked", element: <HandoverSuccessorMineRoute /> },
      { path: "/handover/:handoverId/document", element: <HandoverSheetRoute /> },
      { path: "/handover/:handoverId/successor", element: <HandoverSuccessorRoute /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

/** 앱의 QueryClient. 없는 주소(404)는 다시 물어도 없으니 재시도하지 않는다. */
function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: (n, e) => !(e instanceof ApiError && e.isNotFound) && n < 2,
      },
    },
  });
}

export function App({ services }: { services?: Services }) {
  const [svc] = useState(() => services ?? createBrowserServices());
  const [qc] = useState(createQueryClient);
  return (
    <ServicesProvider services={svc}>
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ServicesProvider>
  );
}
