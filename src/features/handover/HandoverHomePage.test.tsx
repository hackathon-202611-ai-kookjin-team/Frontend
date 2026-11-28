import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { ServicesProvider } from "@/services/ServicesContext";
import { HandoverHomePage } from "./HandoverHomePage";

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname}</output>;
}

function renderLanding(seed: ReturnType<typeof vi.fn>) {
  render(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <ServicesProvider services={{ api: { seedHandoverDemo: seed } } as any}>
      <MemoryRouter initialEntries={["/handover"]}>
        <Routes><Route path="*" element={<><HandoverHomePage /><Where /></>} /></Routes>
      </MemoryRouter>
    </ServicesProvider>,
  );
}

describe("첫 화면(시안 vLanding)", () => {
  it("시작할게요는 시작 설정으로 간다", () => {
    renderLanding(vi.fn());
    expect(screen.getByRole("link", { name: "시작할게요" })).toHaveAttribute("href", "/handover/new");
    expect(screen.getByRole("link", { name: "전임자" })).toHaveAttribute("aria-current", "page");
  });

  it("예시로 먼저 볼게요는 시연 인수인계를 새로 만들고 그 홈을 연다", async () => {
    const seed = vi.fn().mockResolvedValue({ id: "demo1" });
    renderLanding(seed);
    fireEvent.click(screen.getByRole("button", { name: "예시로 먼저 볼게요" }));
    expect(seed).toHaveBeenCalledWith(true);
    expect(await screen.findByText("/handover/demo1")).toBeInTheDocument();
  });

  it("시연을 만들지 못하면 이유를 보여 주고 다시 누를 수 있다", async () => {
    const seed = vi.fn().mockRejectedValue(new Error("boom"));
    renderLanding(seed);
    fireEvent.click(screen.getByRole("button", { name: "예시로 먼저 볼게요" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "예시로 먼저 볼게요" })).toBeEnabled();
  });
});
