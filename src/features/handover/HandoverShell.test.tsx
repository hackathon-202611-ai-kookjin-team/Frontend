import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { HandoverShell } from "./HandoverShell";

function renderShell(path: string, role: "owner" | "successor") {
  const pattern = role === "successor" ? "/handover/:handoverId/successor" : "/handover/:handoverId";
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={<HandoverShell role={role}><p>내용</p></HandoverShell>} />
      </Routes>
    </MemoryRouter>,
  );
}

const hrefs = (name: string) =>
  screen.getAllByRole("link", { name }).map((a) => a.getAttribute("href"));

describe("HandoverShell 링크", () => {
  it("후임자 화면의 로고·메뉴·아래 탭은 전임자 화면이 아니라 후임자 화면으로 간다", () => {
    renderShell("/handover/h1/successor", "successor");
    expect(hrefs("넘겨줘 홈")).toEqual(["/handover/h1/successor", "/handover/h1/successor"]);
    expect(hrefs("인수인계서")).toEqual(["/handover/h1/successor", "/handover/h1/successor"]);
    expect(hrefs("후임자")).toEqual(["/handover/h1/successor"]);
  });

  it("전임자 화면의 로고·메뉴는 전임자 화면으로 간다", () => {
    renderShell("/handover/h1", "owner");
    expect(hrefs("넘겨줘 홈")).toEqual(["/handover/h1", "/handover/h1"]);
    expect(hrefs("전체 보기")).toEqual(["/handover/h1/document"]);
    expect(hrefs("후임자")).toEqual(["/handover/h1/successor"]);
  });
});
