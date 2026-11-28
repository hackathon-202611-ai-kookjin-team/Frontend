import {
  clearHandoverTokenMemory,
  loadHandoverToken,
  saveHandoverToken,
  saveHandoverTokens,
  withHandoverToken,
  withHandoverTokenQuery,
} from "./handoverToken";

afterEach(() => {
  localStorage.clear();
  clearHandoverTokenMemory();
  vi.restoreAllMocks();
});

describe("넘겨줘 토큰 보관", () => {
  it("인수인계 id와 역할별로 따로 보관한다", () => {
    saveHandoverToken("h1", "owner", " own-1 ");
    saveHandoverToken("h1", "successor", "suc-1");
    saveHandoverToken("h2", "owner", "own-2");
    expect(loadHandoverToken("h1", "owner")).toBe("own-1");
    expect(loadHandoverToken("h1", "successor")).toBe("suc-1");
    expect(loadHandoverToken("h2", "owner")).toBe("own-2");
    expect(loadHandoverToken("h2", "successor")).toBeNull();
  });

  it("만든 응답의 토큰 중 null인 것은 건너뛴다", () => {
    saveHandoverToken("h1", "successor", "old");
    saveHandoverTokens({ id: "h1", owner_token: "own", successor_token: null });
    expect(loadHandoverToken("h1", "owner")).toBe("own");
    expect(loadHandoverToken("h1", "successor")).toBe("old");
  });

  it("빈 토큰은 저장하지 않는다", () => {
    saveHandoverToken("h1", "owner", "   ");
    expect(loadHandoverToken("h1", "owner")).toBeNull();
  });

  it("저장소가 막혀도(읽기·쓰기 모두 예외) 메모리에 두고 읽는다", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => saveHandoverToken("h1", "owner", "own")).not.toThrow();
    expect(loadHandoverToken("h1", "owner")).toBe("own");
    expect(loadHandoverToken("h1", "successor")).toBeNull();
  });

  it("다시 열어도(메모리가 비어도) 저장소에서 읽는다", () => {
    saveHandoverToken("h1", "owner", "own");
    clearHandoverTokenMemory();
    expect(loadHandoverToken("h1", "owner")).toBe("own");
  });
});

describe("withHandoverToken", () => {
  it("토큰이 없으면 요청을 그대로 둔다", () => {
    const init = { method: "GET" };
    expect(withHandoverToken(init, null)).toBe(init);
  });

  it("X-Handover-Token을 싣고 이미 있던 헤더는 지킨다", () => {
    const out = withHandoverToken({ method: "PUT", headers: { "content-type": "application/json" } }, "own");
    const headers = new Headers(out.headers);
    expect(headers.get("X-Handover-Token")).toBe("own");
    expect(headers.get("content-type")).toBe("application/json");
    expect(out.method).toBe("PUT");
  });
});

describe("withHandoverTokenQuery", () => {
  it("토큰이 없으면 주소를 그대로 둔다", () => {
    expect(withHandoverTokenQuery("/api/handovers/h1/answers/a1/audio", null)).toBe("/api/handovers/h1/answers/a1/audio");
  });

  it("쿼리가 없으면 ?, 있으면 &로 붙이고 값은 인코딩한다", () => {
    expect(withHandoverTokenQuery("/api/x", "a b&c")).toBe("/api/x?token=a%20b%26c");
    expect(withHandoverTokenQuery("/api/x/speech?v=3f9a", "t")).toBe("/api/x/speech?v=3f9a&token=t");
  });

  it("이미 token이 있으면 다시 붙이지 않고, # 뒤는 지킨다", () => {
    expect(withHandoverTokenQuery("/api/x?token=old", "t")).toBe("/api/x?token=old");
    expect(withHandoverTokenQuery("/api/x?w=360#top", "t")).toBe("/api/x?w=360&token=t#top");
  });

  it("다른 이름의 *_token 쿼리는 token으로 보지 않는다", () => {
    expect(withHandoverTokenQuery("/api/x?professor_token=p", "t")).toBe("/api/x?professor_token=p&token=t");
  });
});
