import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServicesProvider } from "@/services/ServicesContext";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { HandoverShell } from "./HandoverShell";

const handover = { id: "h1", owner_name: "김민수", today: "2026-11-30", day_index: 3, complete_by: "2026-12-07", departure_date: "2026-12-10", progress: 40 };
const q = (id: string, kind: string, status: string) => ({ id, kind, status });

function makeApi(approvedAt: string | null = null) {
  return {
    getHandover: vi.fn().mockResolvedValue(handover),
    getHandoverToday: vi.fn().mockResolvedValue({
      today: "2026-11-30", day_index: 3, estimated_minutes: 8, done: 1, total: 4,
      questions: [q("a", "exception", "answered"), q("b", "people", "pending"), q("c", "successor", "pending"), q("d", "mistake", "skipped")],
    }),
    getHandoverSheet: vi.fn().mockResolvedValue({
      handover_id: "h1", today: "2026-11-30", progress: 42, approved_at: approvedAt,
      tasks: [{ task_id: "t1", name: "민원", progress: 40, sections: {}, gaps: ["people", "schedule"] }, { task_id: "t2", name: "점검", progress: 40, sections: {}, gaps: ["mistakes"] }],
    }),
    getSuccessorAsked: vi.fn().mockResolvedValue([{ question_id: "x", question: "?", status: "pending", asked_at: "" }, { question_id: "y", question: "?", status: "answered", asked_at: "" }]),
  };
}

function renderShell(path: string, role: "owner" | "successor", api = makeApi()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const services = { api: api as unknown as ExplainApi, createTranscriber: () => ({ supported: false, start: vi.fn(), stop: vi.fn() }), questionSpeaker: undefined };
  const pattern = role === "successor" ? "/handover/:handoverId/successor/*" : "/handover/:handoverId/*";
  render(
    <QueryClientProvider client={qc}>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <ServicesProvider services={services as any}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={pattern} element={<HandoverShell role={role}><p>내용</p></HandoverShell>} />
          </Routes>
        </MemoryRouter>
      </ServicesProvider>
    </QueryClientProvider>,
  );
  return api;
}

const hrefs = (name: string | RegExp) => screen.getAllByRole("link", { name }).map((a) => a.getAttribute("href"));

describe("HandoverShell 링크", () => {
  it("후임자 화면의 로고·메뉴는 전임자 화면이 아니라 후임자 화면으로 가고, 전임자 API를 부르지 않는다", async () => {
    const api = renderShell("/handover/h1/successor", "successor");
    expect(hrefs("IT다 처음으로")).toEqual(["/handover/h1/successor", "/handover/h1/successor"]);
    expect(hrefs("인수인계서")).toEqual(["/handover/h1/successor"]);
    expect(hrefs(/내가 물어본 것/)).toEqual(["/handover/h1/successor/asked"]);
    expect(hrefs("후임자")).toEqual(["/handover/h1/successor"]);
    // 전임자로 가는 링크는 역할 전환의 "전임자" 하나뿐이다.
    const owner = screen.getAllByRole("link").filter((a) => !a.getAttribute("href")!.startsWith("/handover/h1/successor"));
    expect(owner.map((a) => a.textContent)).toEqual(["전임자"]);
    expect(screen.getByRole("link", { name: "후임자" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "인수인계서" })).toHaveAttribute("aria-current", "page");
    // 내가 물어본 것 배지 = 물어본 질문 수
    expect(await screen.findByRole("link", { name: /^내가 물어본 것\s*2$/ })).toBeInTheDocument();
    expect(api.getSuccessorAsked).toHaveBeenCalledWith("h1");
    expect(api.getHandover).not.toHaveBeenCalled();
    expect(api.getHandoverToday).not.toHaveBeenCalled();
    expect(api.getHandoverSheet).not.toHaveBeenCalled();
  });

  it("전임자 화면의 로고·메뉴는 시안 메뉴대로 전임자 화면으로 간다", () => {
    renderShell("/handover/h1", "owner");
    expect(hrefs("IT다 처음으로")).toEqual(["/handover/h1", "/handover/h1"]);
    const nav = within(screen.getByRole("navigation"));
    expect(nav.getAllByRole("link").map((a) => [a.textContent?.replace(/\d+%?$/, ""), a.getAttribute("href")])).toEqual([
      ["홈", "/handover/h1"],
      ["오늘의 질문", "/handover/h1/today"],
      ["답한 기록", "/handover/h1/history"],
      ["전체 보기", "/handover/h1/document"],
      ["빈 칸", "/handover/h1/gaps"],
      ["업무 문서·목록", "/handover/h1/files"],
      ["받은 질문", "/handover/h1/inbox"],
      ["일정·계획", "/handover/h1/settings"],
    ]);
    expect(hrefs("후임자")).toEqual(["/handover/h1/successor"]);
    expect(screen.getByRole("link", { name: "전임자" })).toHaveAttribute("aria-current", "page");
    // 홈은 end: 홈에서만 지금 화면이다
    expect(screen.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
  });

  it("다른 전임자 화면에서는 그 메뉴만 지금 화면이고 홈은 아니다", () => {
    renderShell("/handover/h1/today", "owner");
    expect(screen.getByRole("link", { name: "홈" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: /^오늘의 질문/ })).toHaveAttribute("aria-current", "page");
    expect(document.querySelector(".mtop .pg")).toHaveTextContent("오늘의 질문");
  });
});

describe("HandoverShell 배지·진행", () => {
  it("남은 오늘 질문·인수인계서 %·빈 칸·후임자 질문 수와 완성 목표를 서버 값으로 보여 준다", async () => {
    renderShell("/handover/h1", "owner");
    // 오늘 남은 것: pending 2개(미룬 건 빼고), 후임자가 넘긴 pending 1개
    expect(await screen.findByRole("link", { name: /^오늘의 질문\s*2$/ })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /^전체 보기\s*42%$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^빈 칸\s*3$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^받은 질문\s*1$/ })).toBeInTheDocument();
    expect(await screen.findByText("3일째 · 완성 목표 12.7")).toBeInTheDocument();
    expect(screen.getByText("AI는 질문만 해요. 노하우는 김민수 님의 것이에요.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "후임자에게 넘기기" })).toHaveAttribute("href", "/handover/h1/document?approve=1");
  });

  it("넘긴 뒤에는 넘긴 날을 보여 주고 넘기기 버튼은 없다", async () => {
    renderShell("/handover/h1", "owner", makeApi("2026-12-07"));
    expect(await screen.findByText("✓ 12.7에 후임자에게 넘겼어요")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "후임자에게 넘기기" })).toBeNull();
  });

  it("모바일 메뉴 버튼은 서랍을 열고, 가림막을 누르면 닫는다", () => {
    renderShell("/handover/h1", "owner");
    const shell = document.querySelector(".shell")!;
    fireEvent.click(screen.getByRole("button", { name: "메뉴 열기" }));
    expect(shell).toHaveClass("nav-open");
    fireEvent.click(document.querySelector(".scrim")!);
    expect(shell).not.toHaveClass("nav-open");
  });
});
