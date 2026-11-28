import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import { ApiError, type ExplainApi } from "@/services/api/ExplainApi";
import type { HandoverSheet } from "@/domain/types";
import { SheetPage } from "./SheetPage";
import { FAKE_SHEET } from "./fixtures";

function makeSheet(overrides: Partial<HandoverSheet> = {}): HandoverSheet {
  return { ...FAKE_SHEET, ...overrides };
}

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const services = { api } as any;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={["/handover/h1/document"]}>
          <SheetPage handoverId="h1" />
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("인수인계서 화면", () => {
  it("불러오기가 실패하면 가짜 문장을 그리지 않고 오류 문구와 다시 시도 버튼을 보여 준다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => {
        throw new ApiError(401, "HANDOVER_UNAUTHORIZED", "토큰 없음");
      }),
      getHandover: vi.fn(async () => {
        throw new ApiError(401, "HANDOVER_UNAUTHORIZED", "토큰 없음");
      }),
    });

    // 화면은 retry: 1로 한 번 더 묻고 나서 오류를 보여 준다.
    expect(await screen.findByRole("button", { name: "다시 시도" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText("링크가 맞지 않아요. 받은 링크로 다시 열어 주세요.")).toBeInTheDocument();
    const fakeText = FAKE_SHEET.tasks[0]?.sections.exceptions[0]?.text ?? "";
    expect(fakeText).not.toBe("");
    expect(screen.queryByText(fakeText)).not.toBeInTheDocument();
  });

  it("승인 전이면 한글 내려받기 버튼이 초안 안내와 함께 표시된다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
    });

    const link = await screen.findByRole("link", { name: "한글로 내려받기" });
    expect(link).toHaveAttribute("href", "/api/handovers/h1/export.hwpx?token=own-tok");
    expect(screen.getByText("승인 전이라 초안으로 내려받아요")).toBeInTheDocument();
  });

  it("승인 후에는 한글 내려받기 버튼이 초안 안내 없이 표시된다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: "2026-11-29T10:00:00Z" })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
    });

    expect(await screen.findByRole("link", { name: "한글로 내려받기" })).toBeInTheDocument();
    expect(screen.queryByText("승인 전이라 초안으로 내려받아요")).not.toBeInTheDocument();
  });
});
