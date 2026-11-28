import { ApiError } from "@/services/api/ExplainApi";
import { handoverErrorMessage } from "./handoverErrors";

const err = (status: number, code: string, message = "서버 문구") => new ApiError(status, code, message);

describe("handoverErrorMessage", () => {
  it.each([
    [401, "HANDOVER_UNAUTHORIZED"],
    [403, "HANDOVER_FORBIDDEN"],
  ])("%s %s: 받은 링크로 다시 열게 한다", (status, code) => {
    expect(handoverErrorMessage(err(status, code))).toBe("링크가 맞지 않아요. 받은 링크로 다시 열어 주세요.");
  });

  it("승인 전 후임자", () => {
    expect(handoverErrorMessage(err(409, "NOT_APPROVED_YET"))).toBe("전임자가 아직 승인하지 않았어요.");
  });

  it("녹음 문제는 다음 할 일을 말한다", () => {
    expect(handoverErrorMessage(err(422, "EMPTY_ANSWER"))).toBe("잘 안 들렸어요. 다시 말해 주세요.");
    expect(handoverErrorMessage(err(503, "TRANSCRIPTION_FAILED"))).toBe("받아쓰지 못했어요. 같은 녹음을 다시 보내 주세요.");
  });

  it("말로 고치기의 고친 안 오류는 다시 말하거나 다시 고르게 한다", () => {
    expect(handoverErrorMessage(err(404, "PROPOSAL_NOT_FOUND"))).toBe("고친 안이 없어요. 다시 말해 주세요.");
    expect(handoverErrorMessage(err(409, "PROPOSAL_STALE"))).toBe("그사이 문장이 바뀌었어요. 다시 골라 주세요.");
  });

  it("HWPX 내보내기 오류는 잠시 뒤 다시 누르게 한다", () => {
    expect(handoverErrorMessage(err(503, "EXPORT_UNAVAILABLE"))).toBe("한글 내보내기 엔진이 없어요. 잠시 뒤 다시 눌러 주세요.");
    expect(handoverErrorMessage(err(503, "EXPORT_FAILED"))).toBe("한글 파일을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  });

  it.each(["DEMO_ONLY", "DEPARTURE_TOO_SOON", "NO_TASKS", "ANSWER_IN_PROGRESS", "GAPS_REMAIN"])("%s는 서버 문구가 아닌 화면 문구를 쓴다", (code) => {
    const message = handoverErrorMessage(err(409, code));
    expect(message).not.toBe("서버 문구");
    expect(message).toMatch(/요\.$/);
  });

  it("연결 문제·시간 초과는 어댑터의 문구를 그대로 쓴다", () => {
    expect(handoverErrorMessage(err(0, "network", "서버에 연결하지 못했어요."))).toBe("서버에 연결하지 못했어요.");
    expect(handoverErrorMessage(err(0, "timeout", "서버 응답이 너무 늦어요."))).toBe("서버 응답이 너무 늦어요.");
  });

  it("모르는 오류와 ApiError가 아닌 것은 한 문장 기본 문구", () => {
    const fallback = "요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
    expect(handoverErrorMessage(err(500, "INTERNAL"))).toBe(fallback);
    expect(handoverErrorMessage(new Error("boom"))).toBe(fallback);
    expect(handoverErrorMessage(undefined)).toBe(fallback);
  });
});
