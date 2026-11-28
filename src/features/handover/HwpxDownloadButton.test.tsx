import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { HwpxDownloadButton } from "./HwpxDownloadButton";
import type { ExplainApi } from "@/services/api/ExplainApi";
import { ServicesProvider, type Services } from "@/services/ServicesContext";

function makeApi(exportUrl = "/api/handovers/h1/export.hwpx?token=tok"): Partial<ExplainApi> {
  return { handoverExportUrl: vi.fn().mockReturnValue(exportUrl) };
}

function makeServices(api: Partial<ExplainApi>): Services {
  return { api: api as ExplainApi } as Services;
}

function renderBtn(props: Parameters<typeof HwpxDownloadButton>[0], api = makeApi()) {
  return render(
    <ServicesProvider services={makeServices(api)}>
      <HwpxDownloadButton {...props} />
    </ServicesProvider>,
  );
}

describe("HwpxDownloadButton", () => {
  it("전임자 버튼: href가 handoverExportUrl 결과다", () => {
    renderBtn({ handoverId: "h1", role: "owner" });
    const link = screen.getByRole("link", { name: "한글로 내려받기" });
    expect(link).toHaveAttribute("href", "/api/handovers/h1/export.hwpx?token=tok");
    expect(link).toHaveAttribute("download");
  });

  it("승인 전(isDraft)이면 초안 안내가 보인다", () => {
    renderBtn({ handoverId: "h1", role: "owner", isDraft: true });
    expect(screen.getByText("승인 전이라 초안으로 내려받아요")).toBeInTheDocument();
  });

  it("승인 후(isDraft=false)이면 초안 안내가 없다", () => {
    renderBtn({ handoverId: "h1", role: "owner", isDraft: false });
    expect(screen.queryByText("승인 전이라 초안으로 내려받아요")).toBeNull();
  });

  it("visible=false이면 아무것도 렌더하지 않는다(후임자 승인 전)", () => {
    renderBtn({ handoverId: "h1", role: "successor", visible: false });
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("후임자 승인 뒤(visible=true)에는 후임자 토큰 주소를 쓴다", () => {
    const api = makeApi("/api/handovers/h1/export.hwpx?token=suc-tok");
    renderBtn({ handoverId: "h1", role: "successor", visible: true }, api);
    const link = screen.getByRole("link", { name: "한글로 내려받기" });
    expect(link).toHaveAttribute("href", "/api/handovers/h1/export.hwpx?token=suc-tok");
  });
});
