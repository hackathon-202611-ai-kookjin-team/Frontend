import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { LogoLockup, LogoMark } from "./Logo";

describe("LogoMark", () => {
  it("그림 파일 없이 화면 읽기에서 숨긴 SVG 하나로 그린다", () => {
    const { container } = render(<LogoMark />);
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(1);
    const svg = svgs[0]!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(container.querySelectorAll("img, image")).toHaveLength(0);
  });

  it("기본 크기는 32, 넘긴 크기를 따른다", () => {
    const one = render(<LogoMark />).container.querySelector("svg")!;
    expect(one.getAttribute("width")).toBe("32");
    const two = render(<LogoMark size={20} />).container.querySelector("svg")!;
    expect(two.getAttribute("width")).toBe("20");
    expect(two.getAttribute("height")).toBe("20");
  });

  it("글자를 넣지 않아 옆 링크의 이름을 바꾸지 않는다", () => {
    const { container } = render(<LogoMark />);
    expect(container.textContent).toBe("");
  });
});

describe("LogoLockup", () => {
  it("심볼 SVG와 '넘겨줘' 텍스트를 포함한다", () => {
    const { container } = render(<LogoLockup />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg!.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("img, image")).toHaveLength(0);
  });

  it("이름은 글자로 남는다: 읽히는 말이 '넘겨줘'다", () => {
    const { container } = render(
      <a href="/">
        <LogoLockup />
      </a>,
    );
    expect(container.textContent).toContain("넘겨줘");
  });

  it("aria-label로 접근성 이름을 제공한다", () => {
    const { container } = render(<LogoLockup />);
    const wrapper = container.firstElementChild;
    expect(wrapper?.getAttribute("aria-label")).toBe("넘겨줘");
  });
});
