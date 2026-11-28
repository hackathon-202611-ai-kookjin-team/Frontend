import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

function renderPage(api: Partial<ExplainApi>, entry = "/handover/h1/document") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const services = { api } as any;
  return render(
    <QueryClientProvider client={qc}>
      <ServicesProvider services={services}>
        <MemoryRouter initialEntries={[entry]}>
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

  it("문장을 누르면 그 아래에 원래 말씀·녹음·고치기 버튼이 펼쳐진다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      handoverMediaUrl: vi.fn((_id: string, path: string) => `${path}?token=own-tok`),
    });

    const s1 = FAKE_SHEET.tasks[0]!.sections.exceptions[0]!;
    const row = await screen.findByRole("button", { name: new RegExp(s1.text.slice(0, 10)) });
    expect(row).toHaveAttribute("aria-expanded", "false");
    // 펼치기 전에는 고치기 버튼이 보이지 않는다(시안: 근거 안에 있다).
    expect(screen.queryByRole("button", { name: "직접 고칠게요" })).not.toBeInTheDocument();

    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(s1.basis[0]!.quote)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "녹음 듣기" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "직접 고칠게요" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "말로 고칠게요" })).toBeInTheDocument();
  });

  it("승인 뒤에도 펼친 근거에서 [직접 고칠게요]로 그 자리에서 고쳐 저장한다", async () => {
    const editHandoverSentence = vi.fn(async () => null);
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: "2026-11-29T10:00:00Z" })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      handoverMediaUrl: vi.fn((_id: string, path: string) => path),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      editHandoverSentence: editHandoverSentence as any,
    });

    const s1 = FAKE_SHEET.tasks[0]!.sections.exceptions[0]!;
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(s1.text.slice(0, 10)) }));
    fireEvent.click(screen.getByRole("button", { name: "직접 고칠게요" }));

    expect(screen.getByText("직접 고치기 · 원래 말씀과의 연결은 그대로 둘게요")).toBeInTheDocument();
    const box = screen.getByRole("textbox", { name: "문장 고치기" });
    expect(box).toHaveValue(s1.text);
    const save = screen.getByRole("button", { name: "저장할게요" });
    expect(save).toBeDisabled(); // 바꾼 게 없으면 저장하지 않는다

    fireEvent.change(box, { target: { value: "도로를 점용한 위반건축물 민원은 건설과로 넘긴다." } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(editHandoverSentence).toHaveBeenCalledWith("h1", s1.id, "도로를 점용한 위반건축물 민원은 건설과로 넘긴다."),
    );
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "문장 고치기" })).not.toBeInTheDocument());
  });

  it("펼친 근거의 [말로 고칠게요]로 문장을 고르면 말로 고치기 칸이 열린다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: "2026-11-29T10:00:00Z" })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      handoverMediaUrl: vi.fn((_id: string, path: string) => path),
    });

    const s1 = FAKE_SHEET.tasks[0]!.sections.exceptions[0]!;
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(s1.text.slice(0, 10)) }));
    const pick = screen.getByRole("button", { name: "말로 고칠게요" });
    expect(pick).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pick);
    expect(screen.getByRole("button", { name: "말로 고치기에서 뺄게요" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("말로 고칠 문장")).toBeInTheDocument();
  });

  it("문장 표시 칩: 오늘 적었어요·직접 고치셨어요·말씀 그대로·넘긴 뒤 바뀜", async () => {
    const base = makeSheet({ approved_at: "2026-11-29T10:00:00Z" });
    const t1 = base.tasks[0]!;
    const changed = { ...t1.sections.exceptions[1]!, is_new_today: false, changed_after_approval: true };
    const sheet: HandoverSheet = {
      ...base,
      tasks: [{ ...t1, sections: { ...t1.sections, exceptions: [t1.sections.exceptions[0]!, changed] } }, ...base.tasks.slice(1)],
    };
    renderPage({
      getHandoverSheet: vi.fn(async () => sheet),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
    });

    expect((await screen.findAllByText("오늘 적었어요")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("직접 고치셨어요").length).toBeGreaterThan(0);
    expect(screen.getAllByText("말씀 그대로").length).toBeGreaterThan(0);
    expect(screen.getAllByText("넘긴 뒤 바뀜").length).toBe(1);
  });

  it("빈 칸이 있으면 확인 창에 빈 칸 목록을 보여 주고, [넘길게요]는 빈 칸 수락 값과 함께 보낸 뒤 후임자 화면으로 안내한다", async () => {
    const approveHandover = vi.fn(async () => undefined);
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      approveHandover: approveHandover as any,
    });

    fireEvent.click(await screen.findByRole("button", { name: "후임자에게 넘기기" }));
    const dialog = screen.getByRole("dialog", { name: "후임자에게 넘길까요?" });
    const gapList = within(dialog).getByRole("list", { name: "비어 있는 칸" });
    const t1 = FAKE_SHEET.tasks[0]!;
    expect(within(gapList).getByText(new RegExp(`^${t1.name} · 일의 순서`))).toBeInTheDocument();
    expect(within(dialog).getByText(/녹음에는 이름이나 연락처가 남아 있을 수 있어요/)).toBeInTheDocument();

    // 원칙 4: 빈 칸을 직접 확인해야 넘길 수 있다
    const confirmBtn = within(dialog).getByRole("button", { name: "넘길게요" });
    expect(confirmBtn).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "빈 칸이 있는 채로 넘길게요" }));
    expect(confirmBtn).toBeEnabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => expect(approveHandover).toHaveBeenCalledWith("h1", true));
    const done = await screen.findByRole("dialog", { name: "후임자에게 넘겼어요" });
    expect(within(done).getByRole("link", { name: "후임자 화면 보기" })).toHaveAttribute("href", "/handover/h1/successor");
  });

  it("[조금 더 채울게요]를 누르면 승인하지 않고 창을 닫는다", async () => {
    const approveHandover = vi.fn(async () => undefined);
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      approveHandover: approveHandover as any,
    });

    fireEvent.click(await screen.findByRole("button", { name: "후임자에게 넘기기" }));
    fireEvent.click(screen.getByRole("button", { name: "조금 더 채울게요" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(approveHandover).not.toHaveBeenCalled();
  });

  it("승인 뒤에는 넘기기 대신 후임자 화면 링크를 보여 준다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: "2026-11-29T10:00:00Z" })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
    });

    expect(await screen.findByRole("link", { name: "후임자 화면 보기" })).toHaveAttribute("href", "/handover/h1/successor");
    expect(screen.queryByRole("button", { name: "후임자에게 넘기기" })).not.toBeInTheDocument();
  });

  it("펼친 근거의 [더 여쭤봐 주세요]는 그 문장을 다시 묻게 하고, 오늘 질문으로 가는 길을 보여 준다", async () => {
    const reaskHandoverSentence = vi.fn(async () => ({}));
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      handoverMediaUrl: vi.fn((_id: string, path: string) => path),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      reaskHandoverSentence: reaskHandoverSentence as any,
    });

    const s1 = FAKE_SHEET.tasks[0]!.sections.exceptions[0]!;
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(s1.text.slice(0, 10)) }));
    fireEvent.click(screen.getByRole("button", { name: "더 여쭤봐 주세요" }));
    await waitFor(() => expect(reaskHandoverSentence).toHaveBeenCalledWith("h1", s1.id));
    expect(await screen.findByText("오늘 질문 맨 앞에 넣어 뒀어요.")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "오늘 질문으로" });
    expect(links.some((a) => a.getAttribute("href") === "/handover/h1/today")).toBe(true);
  });

  it("비어 있는 칸의 [오늘 질문에서 채우기]는 오늘의 질문 주소로 간다", async () => {
    renderPage({
      getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
      getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
      handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
    });
    expect((await screen.findAllByText("아직 비어 있어요")).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "오늘 질문에서 채우기" }).length).toBe(
      FAKE_SHEET.tasks.reduce((n, t) => n + t.gaps.length, 0),
    );
  });

  it("?approve=1로 열면 넘길까요? 확인 창이 바로 열린다", async () => {
    renderPage(
      {
        getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: null })),
        getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
        handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      },
      "/handover/h1/document?approve=1",
    );
    expect(await screen.findByRole("dialog", { name: "후임자에게 넘길까요?" })).toBeInTheDocument();
  });

  it("이미 넘긴 문서면 ?approve=1이어도 확인 창을 열지 않는다", async () => {
    renderPage(
      {
        getHandoverSheet: vi.fn(async () => makeSheet({ approved_at: "2026-11-29T10:00:00Z" })),
        getHandover: vi.fn(async () => { throw new ApiError(404, "NOT_FOUND", "없음"); }),
        handoverExportUrl: vi.fn(() => "/api/handovers/h1/export.hwpx?token=own-tok"),
      },
      "/handover/h1/document?approve=1",
    );
    expect(await screen.findByRole("link", { name: "후임자 화면 보기" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
