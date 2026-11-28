import { useState } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserServices, ServicesProvider, type Services } from "@/services/ServicesContext";
import { ApiError } from "@/services/api/ExplainApi";
import {
  HandoverHomeRoute,
  HandoverNewRoute,
  HandoverSheetRoute,
  HandoverSuccessorRoute,
  HandoverTodayRoute,
  HandoverDashboardRoute,
  HandoverHistoryRoute,
  HandoverBlanksRoute,
  HandoverFilesRoute,
  HandoverQuestionsRoute,
} from "@/features/handover/routes";
import { NotFound, RouteError } from "./NotFound";

/**
 * 경로 (넘겨줘 · 인수인계, 휴대폰 우선)
 *   /                               → /handover 로 보낸다
 *   /handover                       첫 화면(#3)
 *   /handover/new                   전임자 · 시작 설정(#4)
 *   /handover/:handoverId           전임자 · 오늘의 질문(#5)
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
      { path: "/handover/:handoverId", element: <HandoverTodayRoute /> },
      { path: "/handover/:handoverId/dashboard", element: <HandoverDashboardRoute /> },
      { path: "/handover/:handoverId/history", element: <HandoverHistoryRoute /> },
      { path: "/handover/:handoverId/document", element: <HandoverSheetRoute /> },
      { path: "/handover/:handoverId/document/blanks", element: <HandoverBlanksRoute /> },
      { path: "/handover/:handoverId/files", element: <HandoverFilesRoute /> },
      { path: "/handover/:handoverId/questions", element: <HandoverQuestionsRoute /> },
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
