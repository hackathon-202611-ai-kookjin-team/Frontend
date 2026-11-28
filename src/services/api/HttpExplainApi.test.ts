import { ApiError } from "./ExplainApi";
import { HttpExplainApi } from "./HttpExplainApi";

describe("오류 본문", () => {
  it("문제 응답(problem+json)의 code·message와 본문 전체를 ApiError로 남긴다", async () => {
    const body = { code: "GAPS_REMAIN", message: "빈 칸이 남았어요.", detail: [{ task_id: "t1", gaps: 2 }] };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status: 409, headers: { "content-type": "application/json" } }));

    const err = await new HttpExplainApi("", fetchImpl).approveHandover("h1", false).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect((err as ApiError).code).toBe("GAPS_REMAIN");
    expect((err as ApiError).message).toBe("빈 칸이 남았어요.");
    expect((err as ApiError).body).toEqual(body);
  });

  it("본문이 JSON이 아니면 상태 코드로 문구를 고른다", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response("oops", { status: 404 }));

    const err = await new HttpExplainApi("", fetchImpl).getHandover("h1").catch((e: unknown) => e);
    expect((err as ApiError).code).toBe("http_error");
    expect((err as ApiError).isNotFound).toBe(true);
    expect((err as ApiError).body).toEqual({});
  });

  it("연결이 안 되면 network 오류로 바꾼다", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));

    const err = await new HttpExplainApi("", fetchImpl).getHandover("h1").catch((e: unknown) => e);
    expect((err as ApiError).code).toBe("network");
    expect((err as ApiError).status).toBe(0);
  });
});
