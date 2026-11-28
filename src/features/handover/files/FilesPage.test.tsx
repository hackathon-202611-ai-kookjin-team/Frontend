import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";
import type { Handover } from "@/domain/types";
import { makeHandover } from "../inbox/handoverFixture";
import { FilesPage } from "./FilesPage";

const base = (over: Partial<Handover> = {}) =>
  makeHandover({
    phase: "interview",
    documents: [
      { id: "d1", name: "업무분장표.hwp", kind: "duty_table", pages: 1, status: "ready" },
      { id: "d2", name: "깨진파일.pdf", kind: "manual", pages: 0, status: "failed" },
    ],
    tasks: [
      { id: "t1", name: "민원 접수", order: 1, source: "document", progress: 40 },
      { id: "t2", name: "이행강제금", order: 2, source: "manual", progress: 0 },
    ],
    ...over,
  });

function renderPage(api: Partial<ExplainApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const services = { api: api as unknown as ExplainApi } as unknown as Services;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <FilesPage handoverId="h1" />
      </ServicesProvider>
    </QueryClientProvider>,
  );
}

describe("FilesPage (업무 문서·목록)", () => {
  it("올린 문서를 상태와 함께, 업무를 순서대로 보여 준다(시작 뒤엔 읽기만)", async () => {
    renderPage({ getHandover: vi.fn(async () => base()) });
    expect(await screen.findByText("업무분장표.hwp")).toBeInTheDocument();
    expect(screen.getByText("업무분장표 · 1쪽 · 읽을 준비가 됐어요")).toBeInTheDocument();
    expect(screen.getByText("준비됐어요")).toHaveClass("chip", "pri");
    expect(screen.getByText("읽지 못했어요")).toHaveClass("chip", "gray");
    expect(screen.getByLabelText("업무 1 이름")).toHaveValue("민원 접수");
    expect(screen.getByLabelText("업무 1 이름")).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "위로" })).toBeNull();
    expect(screen.queryByLabelText("새 업무 이름")).toBeNull();
  });

  it("시작 전(setup)이면 순서를 바꿔 updateHandoverTasks로 보낸다", async () => {
    const updateHandoverTasks = vi.fn(async () => base({ phase: "setup" }));
    renderPage({ getHandover: vi.fn(async () => base({ phase: "setup" })), updateHandoverTasks });
    const downs = await screen.findAllByRole("button", { name: "아래로" });
    fireEvent.click(downs[0]!);
    await waitFor(() =>
      expect(updateHandoverTasks).toHaveBeenCalledWith("h1", { tasks: [{ id: "t2", name: "이행강제금" }, { id: "t1", name: "민원 접수" }] }),
    );
  });

  it("문서가 없으면 '아직 올린 문서가 없어요'", async () => {
    renderPage({ getHandover: vi.fn(async () => base({ documents: [] })) });
    expect(await screen.findByText("아직 올린 문서가 없어요.")).toBeInTheDocument();
  });
});
