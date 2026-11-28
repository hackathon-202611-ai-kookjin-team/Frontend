import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import type { Handover } from "@/domain/types";
import { ApiError, type ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import { HandoverHomePage } from "./HandoverHomePage";

const seeded = { id: "demo-1" } as Handover;

function renderHome(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as Services;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={["/handover"]}>
          <Routes>
            <Route path="/handover" element={<HandoverHomePage />} />
            <Route path="/handover/:id" element={<p>시연 인수인계 화면</p>} />
          </Routes>
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("HandoverHomePage 시연 시작", () => {
  afterEach(() => localStorage.clear());

  it("시연 시작하기 → 시드를 만들고 그 인수인계로 가며, 이어 하기 목록에 남긴다", async () => {
    const seedHandoverDemo = vi.fn(async () => seeded);
    renderHome({ seedHandoverDemo });

    await userEvent.click(screen.getByRole("button", { name: "시연 시작하기" }));

    expect(seedHandoverDemo).toHaveBeenCalledWith(undefined);
    expect(await screen.findByText("시연 인수인계 화면")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("handover.demo.ids") ?? "[]")).toEqual(["demo-1"]);
  });

  it("처음부터 다시 → reset으로 시드를 다시 만든다", async () => {
    const seedHandoverDemo = vi.fn(async () => seeded);
    renderHome({ seedHandoverDemo });

    await userEvent.click(screen.getByRole("button", { name: "처음부터 다시" }));

    expect(seedHandoverDemo).toHaveBeenCalledWith(true);
  });

  it("시드를 만들지 못하면 오류 문구를 보여 주고 머문다", async () => {
    const seedHandoverDemo = vi.fn(async () => {
      throw new ApiError(503, "AI_UNAVAILABLE", "잠시 뒤 다시 해 주세요.");
    });
    renderHome({ seedHandoverDemo });

    await userEvent.click(screen.getByRole("button", { name: "시연 시작하기" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("시연 인수인계 화면")).not.toBeInTheDocument();
  });
});
