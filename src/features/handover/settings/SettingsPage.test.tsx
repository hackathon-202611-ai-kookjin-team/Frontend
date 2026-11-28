import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import { makeHandover } from "../inbox/handoverFixture";
import { SettingsPage } from "./SettingsPage";

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as unknown as Services;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <SettingsPage handoverId="h1" />
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("SettingsPage (일정·계획)", () => {
  it("발령일·완성 목표·기간과 하루 질문 수를 보여 준다", async () => {
    renderPage({ getHandover: vi.fn(async () => makeHandover({ phase: "interview" })) });
    expect(await screen.findByText("하루에 4가지씩 여쭤볼게요")).toBeInTheDocument();
    expect(screen.getByLabelText("발령일")).toHaveValue("2026-12-15");
    expect(screen.getByText("12월 12일 (토)")).toBeInTheDocument();
    // 12.1 시작 ~ 12.12 완성 목표 = 12일, 발령까지 3일
    expect(screen.getByText("이야기 나누는 12일")).toBeInTheDocument();
    expect(screen.getByText("후임자 미리보기 3일")).toBeInTheDocument();
    expect(screen.getByLabelText("날짜별로 여쭤볼 개수").children.length).toBeGreaterThan(0);
  });

  it("+를 누르면 updateHandoverPlan으로 하루 개수를 하나 늘린다", async () => {
    let current = makeHandover({ phase: "interview" });
    const updateHandoverPlan = vi.fn(async (_id: string, input: { questions_per_day: number }) => {
      current = { ...current, plan: { ...current.plan, questions_per_day: input.questions_per_day } };
      return current;
    });
    renderPage({ getHandover: vi.fn(async () => current), updateHandoverPlan });
    fireEvent.click(await screen.findByRole("button", { name: "하루 개수 늘리기" }));
    await waitFor(() => expect(updateHandoverPlan).toHaveBeenCalledWith("h1", { questions_per_day: 5 }));
    expect(await screen.findByText("하루에 5가지씩 여쭤볼게요")).toBeInTheDocument();
  });

  it("발령일이 지난(moved) 뒤에는 계획을 볼 수만 있다", async () => {
    renderPage({ getHandover: vi.fn(async () => makeHandover({ phase: "moved" })) });
    expect(await screen.findByText("발령일이 지나서 계획은 볼 수만 있어요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "하루 개수 늘리기" })).toBeDisabled();
  });

  it("완성 목표보다 늦게 끝나면 늦어진다고 알려 준다", async () => {
    const h = makeHandover({ phase: "interview" });
    renderPage({ getHandover: vi.fn(async () => ({ ...h, plan: { ...h.plan, finish_date: "2026-12-14" } })) });
    expect(await screen.findByText(/완성 목표\(12월 12일 \(토\)\)보다 2일 늦어요/)).toBeInTheDocument();
  });
});
