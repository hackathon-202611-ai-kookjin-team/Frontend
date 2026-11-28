import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { clearHandoverTokenMemory, loadHandoverToken } from "@/services/api/handoverToken";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { HandoverSheetRoute, HandoverSuccessorRoute, HandoverTodayRoute } from "./routes";

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname + l.search}</output>;
}

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false }, mutations: { retry: false } } });
  const services = { api: {} as unknown as ExplainApi } as Services;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/handover/:handoverId" element={<HandoverTodayRoute />} />
            <Route path="/handover/:handoverId/document" element={<HandoverSheetRoute />} />
            <Route path="/handover/:handoverId/successor" element={<HandoverSuccessorRoute />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  localStorage.clear();
  clearHandoverTokenMemory();
});

describe("OwnerNav", () => {
  it("오늘의 질문 화면에서는 첫 탭이 지금 화면이다", () => {
    renderAt("/handover/h1");
    const today = screen.getByRole("link", { name: "오늘의 질문" });
    const sheet = screen.getByRole("link", { name: "인수인계서" });
    expect(today).toHaveAttribute("aria-current", "page");
    expect(sheet).not.toHaveAttribute("aria-current");
    expect(today).toHaveAttribute("href", "/handover/h1");
    expect(sheet).toHaveAttribute("href", "/handover/h1/document");
  });

  it("인수인계서 화면에서는 둘째 탭만 지금 화면이다(첫 탭은 end)", () => {
    renderAt("/handover/h1/document");
    expect(screen.getByRole("link", { name: "인수인계서" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "오늘의 질문" })).not.toHaveAttribute("aria-current");
  });
});

describe("후임자 링크", () => {
  it("?token=을 후임자 토큰으로 보관하고 주소에서 지운다(다른 쿼리는 남긴다)", async () => {
    renderAt("/handover/h1/successor?token=suc-abc&from=mail");
    expect(loadHandoverToken("h1", "successor")).toBe("suc-abc");
    expect(loadHandoverToken("h1", "owner")).toBeNull();
    expect(await screen.findByText("/handover/h1/successor?from=mail")).toBeInTheDocument();
  });

  it("토큰 없이 다시 열면 보관한 토큰을 그대로 둔다", () => {
    localStorage.setItem("seolmyeong.handoverToken.successor.h1", "kept");
    renderAt("/handover/h1/successor");
    expect(loadHandoverToken("h1", "successor")).toBe("kept");
    expect(screen.getByTestId("where")).toHaveTextContent("/handover/h1/successor");
  });
});
