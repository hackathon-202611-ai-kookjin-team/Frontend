import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DateField } from "./DateField";

describe("날짜 고르기", () => {
  it("고른 날짜를 한국어로 보여 주고, 달력에서 누른 날을 YYYY-MM-DD로 알린다", () => {
    const onChange = vi.fn();
    render(<DateField id="dep" value="2026-12-09" min="2026-12-03" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /2026년 12월 9일 \(수\)/ }));
    expect(screen.getByRole("dialog", { name: "날짜 고르기" })).toBeInTheDocument();
    expect(screen.getByText("2026년 12월")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2026년 12월 15일 (화)" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-15");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("가장 이른 날보다 앞선 날과 그 앞 달은 고를 수 없다", () => {
    render(<DateField id="dep" value="" min="2026-12-03" onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /날짜를 골라 주세요/ }));
    expect(screen.getByRole("button", { name: "2026년 12월 2일 (수)" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "2026년 12월 3일 (목)" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "이전 달" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "다음 달" }));
    expect(screen.getByText("2027년 1월")).toBeInTheDocument();
  });
});
