import { handoverErrorMessage } from "@/domain/handoverErrors";
import type { Handover } from "@/domain/types";
import { clearHandoverTokenMemory, loadHandoverToken, saveHandoverToken } from "./handoverToken";
import { HttpExplainApi } from "./HttpExplainApi";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const handover = (over: Partial<Handover> = {}): Handover => ({
  id: "h1",
  title: "○○구청 건축과 · 위반건축물 민원",
  owner_name: "김지원",
  departure_date: "2026-12-15",
  complete_by: "2026-12-12",
  today: "2026-12-03",
  day_index: 1,
  phase: "setup",
  demo: false,
  progress: 0,
  owner_token: null,
  successor_token: null,
  successor_url: null,
  created_at: "2026-12-03T00:10:00Z",
  tasks_status: "ready",
  documents: [],
  tasks: [],
  plan: { questions_per_day: 4, suggested_per_day: 4, total_questions: 0, answered: 0, days: 0, finish_date: "2026-12-11" },
  ...over,
});

function setup(response: () => Response = () => jsonResponse(handover())) {
  const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => response());
  const api = new HttpExplainApi("", fetchImpl);
  const call = (i = 0) => {
    const [url, init] = fetchImpl.mock.calls[i]!;
    return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
  };
  return { api, fetchImpl, call };
}

afterEach(() => {
  localStorage.clear();
  clearHandoverTokenMemory();
});

describe("넘겨줘 토큰 헤더", () => {
  beforeEach(() => {
    saveHandoverToken("h1", "owner", "own-1");
    saveHandoverToken("h1", "successor", "suc-1");
  });

  it.each([
    ["getHandover", (api: HttpExplainApi) => api.getHandover("h1"), "/api/handovers/h1", "GET"],
    ["getHandoverToday", (api: HttpExplainApi) => api.getHandoverToday("h1"), "/api/handovers/h1/today", "GET"],
    ["getHandoverSheet", (api: HttpExplainApi) => api.getHandoverSheet("h1"), "/api/handovers/h1/document", "GET"],
    ["startHandover", (api: HttpExplainApi) => api.startHandover("h1"), "/api/handovers/h1/start", "POST"],
    ["nextHandoverDay", (api: HttpExplainApi) => api.nextHandoverDay("h1"), "/api/handovers/h1/demo/next-day", "POST"],
  ] as const)("전임자 경로 %s는 전임자 토큰을 싣는다", async (_name, run, url, method) => {
    const { api, call } = setup();
    await run(api);
    expect(call().url).toBe(url);
    expect(call().init.method ?? "GET").toBe(method);
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
  });

  it("하루 질문 수는 JSON 본문과 전임자 토큰을 함께 보낸다", async () => {
    const { api, call } = setup();
    await api.updateHandoverPlan("h1", { questions_per_day: 5 });
    expect(call().url).toBe("/api/handovers/h1/plan");
    expect(call().init.method).toBe("PUT");
    expect(JSON.parse(String(call().init.body))).toEqual({ questions_per_day: 5 });
    expect(call().headers.get("content-type")).toBe("application/json");
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
  });

  it("승인은 accept_gaps를 보낸다", async () => {
    const { api, call } = setup();
    await api.approveHandover("h1", true);
    expect(call().url).toBe("/api/handovers/h1/approve");
    expect(JSON.parse(String(call().init.body))).toEqual({ accept_gaps: true });
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
  });

  it.each([
    ["getSuccessorSheet", (api: HttpExplainApi) => api.getSuccessorSheet("h1"), "/api/handovers/h1/successor/document"],
    ["askSuccessor", (api: HttpExplainApi) => api.askSuccessor("h1", "불법 주차 민원은 어디로 보내요?"), "/api/handovers/h1/successor/ask"],
    ["getSuccessorAsked", (api: HttpExplainApi) => api.getSuccessorAsked("h1"), "/api/handovers/h1/successor/asked"],
  ] as const)("후임자 경로 %s는 후임자 토큰을 싣는다", async (_name, run, url) => {
    const { api, call } = setup(() => jsonResponse([]));
    await run(api);
    expect(call().url).toBe(url);
    expect(call().headers.get("X-Handover-Token")).toBe("suc-1");
  });

  it("후임자 질문은 question을 JSON으로 보낸다", async () => {
    const { api, call } = setup(() => jsonResponse({ status: "forwarded", answer: null, sentences: [], basis: [], forwarded_question_id: "q88" }));
    const result = await api.askSuccessor("h1", "불법 주차 민원은 어디로 보내요?");
    expect(result.status).toBe("forwarded");
    expect(JSON.parse(String(call().init.body))).toEqual({ question: "불법 주차 민원은 어디로 보내요?" });
  });

  it("보관한 토큰이 없는 인수인계는 헤더를 싣지 않는다", async () => {
    const { api, call } = setup();
    await api.getHandover("other");
    expect(call().headers.has("X-Handover-Token")).toBe(false);
  });

  it("답하기는 multipart로 녹음·길이·받아쓰기·시도 id를 보내고 전임자 토큰을 싣는다", async () => {
    const { api, call } = setup(() =>
      jsonResponse({ question_id: "q7", turn_id: "q7-t1", answer_id: "a19", transcript: "보통은", masked: false, pii_check: false, next_turn: null, question_done: true, document_changes: null, progress: 13 }),
    );
    const audio = new Blob(["x"], { type: "audio/webm" });
    const result = await api.answerHandoverTurn("h1", "q7", "q7-t1", { audio, duration_sec: 12.345, device_transcript: "보통은", client_attempt_id: "try-1" });
    expect(result.document_changes).toBeNull();
    expect(call().url).toBe("/api/handovers/h1/questions/q7/turns/q7-t1/answer");
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
    const form = call().init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get("audio")).toBeInstanceOf(Blob);
    expect(form.get("duration_sec")).toBe("12.35");
    expect(form.get("device_transcript")).toBe("보통은");
    expect(form.get("client_attempt_id")).toBe("try-1");
    expect(form.has("transcript")).toBe(false);
  });

  it("타자 답만 보내면 녹음·길이는 빠진다", async () => {
    const { api, call } = setup(() => jsonResponse({}));
    await api.answerHandoverTurn("h1", "q7", "q7-t1", { transcript: "건설과로 넘겨요" });
    const form = call().init.body as FormData;
    expect(form.get("transcript")).toBe("건설과로 넘겨요");
    expect(form.has("audio")).toBe(false);
    expect(form.has("duration_sec")).toBe(false);
  });

  it("문장 고치기: 고친 문장을 돌려주고, 204(빈 글로 지움)면 null", async () => {
    const sentence = { id: "s31", text: "건설과 도로관리팀으로 이관한다." };
    const first = setup(() => jsonResponse(sentence));
    await expect(first.api.editHandoverSentence("h1", "s31", sentence.text)).resolves.toEqual(sentence);
    expect(first.call().url).toBe("/api/handovers/h1/document/sentences/s31");
    expect(first.call().init.method).toBe("PATCH");
    expect(first.call().headers.get("X-Handover-Token")).toBe("own-1");

    const second = setup(() => new Response(null, { status: 204 }));
    await expect(second.api.editHandoverSentence("h1", "s31", "")).resolves.toBeNull();
  });
});

describe("말로 고치기", () => {
  beforeEach(() => saveHandoverToken("h1", "owner", "own-1"));

  const proposal = {
    proposal_id: "ve1",
    task_id: "t1",
    instruction: "건축과가 아니라 건설과야",
    before: [{ id: "s1", section: "people", text: "건축과로 넘긴다." }],
    after: [{ section: "people", text: "건설과로 넘긴다." }],
    fallback: false,
  };

  it("고친 안 받기는 multipart로 sentence_ids(JSON)·녹음·길이를 보내고 전임자 토큰을 싣는다", async () => {
    const { api, call } = setup(() => jsonResponse(proposal, 201));
    const audio = new Blob(["x"], { type: "audio/webm" });
    const result = await api.proposeHandoverVoiceEdit("h1", ["s1", "s2"], {
      audio,
      duration_sec: 3.456,
      device_transcript: "건축과가 아니라 건설과야",
      client_attempt_id: "ve-try-1",
    });
    expect(result).toEqual(proposal);
    expect(call().url).toBe("/api/handovers/h1/document/voice-edit");
    expect(call().init.method).toBe("POST");
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
    const form = call().init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get("sentence_ids")).toBe(JSON.stringify(["s1", "s2"]));
    expect(form.get("audio")).toBeInstanceOf(Blob);
    expect(form.get("duration_sec")).toBe("3.46");
    expect(form.get("device_transcript")).toBe("건축과가 아니라 건설과야");
    expect(form.get("client_attempt_id")).toBe("ve-try-1");
  });

  it("기기 받아쓰기만 보내면 녹음·길이는 빠진다", async () => {
    const { api, call } = setup(() => jsonResponse({ ...proposal, after: [], fallback: true }, 201));
    const result = await api.proposeHandoverVoiceEdit("h1", ["s1"], { device_transcript: "이 문장 지워 줘" });
    expect(result.fallback).toBe(true);
    const form = call().init.body as FormData;
    expect(form.get("sentence_ids")).toBe('["s1"]');
    expect(form.has("audio")).toBe(false);
    expect(form.has("duration_sec")).toBe(false);
    expect(form.has("client_attempt_id")).toBe(false);
  });

  it("고친 안 넣기는 …/apply로 POST하고 바뀐 문장을 돌려준다", async () => {
    const applied = {
      document_changes: { task_id: "t1", added: [], updated: ["s1"], dropped: 0, raw: 0 },
      sentences: [
        { id: "s1", task_id: "t1", section: "people", text: "건설과로 넘긴다.", edited: true, original_text: "건축과로 넘긴다.", masked: false, pii_check: false, changed_after_approval: false },
      ],
    };
    const { api, call } = setup(() => jsonResponse(applied));
    await expect(api.applyHandoverVoiceEdit("h1", "ve1")).resolves.toEqual(applied);
    expect(call().url).toBe("/api/handovers/h1/document/voice-edit/ve1/apply");
    expect(call().init.method).toBe("POST");
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
  });

  it("고친 안 버리기는 DELETE하고 204를 받는다", async () => {
    const { api, call } = setup(() => new Response(null, { status: 204 }));
    await expect(api.discardHandoverVoiceEdit("h1", "ve1")).resolves.toBeUndefined();
    expect(call().url).toBe("/api/handovers/h1/document/voice-edit/ve1");
    expect(call().init.method).toBe("DELETE");
    expect(call().headers.get("X-Handover-Token")).toBe("own-1");
  });

  it("그사이 문장이 바뀌었으면 PROPOSAL_STALE로 던지고 화면 문구로 바뀐다", async () => {
    const { api } = setup(() => jsonResponse({ code: "PROPOSAL_STALE", message: "stale" }, 409));
    const error = await api.applyHandoverVoiceEdit("h1", "ve1").catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 409, code: "PROPOSAL_STALE" });
    expect(handoverErrorMessage(error)).toBe("그사이 문장이 바뀌었어요. 다시 골라 주세요.");
  });
});

describe("토큰이 실리는 응답", () => {
  it("createHandover는 multipart로 보내고 응답의 토큰을 보관한 뒤 돌려준다", async () => {
    const { api, call } = setup(() => jsonResponse(handover({ id: "hX", owner_token: "own-x", successor_token: "suc-x" }), 201));
    const files = [new File(["a"], "업무분장표.hwp"), new File(["b"], "지침.pdf")];
    const h = await api.createHandover({ title: "자리", owner_name: "김지원", departure_date: "2026-12-15", files, kinds: ["duty_table"] });
    expect(h.id).toBe("hX");
    expect(loadHandoverToken("hX", "owner")).toBe("own-x");
    expect(loadHandoverToken("hX", "successor")).toBe("suc-x");
    expect(call().url).toBe("/api/handovers");
    const form = call().init.body as FormData;
    expect(form.get("title")).toBe("자리");
    expect(form.getAll("files")).toHaveLength(2);
    // 빠진 kind는 other로 채워 files와 순서를 맞춘다.
    expect(form.getAll("kinds")).toEqual(["duty_table", "other"]);
    expect(form.has("task_names")).toBe(false);
  });

  it("문서 없이 시작하면 task_names를 JSON 문자열로 보낸다", async () => {
    const { api, call } = setup(() => jsonResponse(handover(), 201));
    await api.createHandover({ title: "자리", owner_name: "김지원", departure_date: "2026-12-15", files: [], kinds: [], task_names: ["민원 접수", "이행강제금"] });
    const form = call().init.body as FormData;
    expect(form.get("task_names")).toBe(JSON.stringify(["민원 접수", "이행강제금"]));
    expect(form.has("files")).toBe(false);
  });

  it("시연 시드는 reset 쿼리로 보내고 토큰을 보관한다", async () => {
    const { api, call } = setup(() => jsonResponse(handover({ id: "hS", demo: true, owner_token: "own-s", successor_token: "suc-s" }), 201));
    await api.seedHandoverDemo();
    expect(call().url).toBe("/api/demo/handover-seed?reset=false");
    expect(call().init.method).toBe("POST");
    expect(loadHandoverToken("hS", "owner")).toBe("own-s");

    await api.seedHandoverDemo(true);
    expect(call(1).url).toBe("/api/demo/handover-seed?reset=true");
  });

  it("실패한 만들기는 서버의 오류 코드로 던진다", async () => {
    const { api } = setup(() => jsonResponse({ code: "DEPARTURE_TOO_SOON", message: "너무 가까워요" }, 422));
    await expect(api.createHandover({ title: "자리", owner_name: "김", departure_date: "2026-12-04", files: [], kinds: [], task_names: ["a"] })).rejects.toMatchObject({
      code: "DEPARTURE_TOO_SOON",
    });
  });
});

describe("미디어 주소", () => {
  beforeEach(() => {
    saveHandoverToken("h1", "owner", "own-1");
    saveHandoverToken("h1", "successor", "suc-1");
  });

  it("쪽 그림 주소에 너비와 역할의 토큰을 붙인다", () => {
    const { api } = setup();
    expect(api.handoverPageImageUrl("h1", "d2", 1, 360)).toBe("/api/handovers/h1/documents/d2/pages/1.png?w=360&token=own-1");
    expect(api.handoverPageImageUrl("h1", "d2", 2, undefined, "successor")).toBe("/api/handovers/h1/documents/d2/pages/2.png?token=suc-1");
  });

  it("speech_url의 ?v=를 지키고 토큰을 붙인다", () => {
    const { api } = setup();
    expect(api.handoverMediaUrl("h1", "/api/handovers/h1/questions/q7/turns/q7-t1/speech?v=3f9a0c51e2")).toBe(
      "/api/handovers/h1/questions/q7/turns/q7-t1/speech?v=3f9a0c51e2&token=own-1",
    );
    expect(api.handoverMediaUrl("h1", "/api/handovers/h1/answers/a19/audio", "successor")).toBe("/api/handovers/h1/answers/a19/audio?token=suc-1");
  });

  it("baseUrl을 앞에 붙이고, 외부 주소에는 토큰을 보내지 않는다", () => {
    const api = new HttpExplainApi("https://api.example.test", vi.fn<typeof fetch>());
    expect(api.handoverMediaUrl("h1", "/api/handovers/h1/answers/a1/audio")).toBe("https://api.example.test/api/handovers/h1/answers/a1/audio?token=own-1");
    expect(api.handoverMediaUrl("h1", "https://cdn.example.test/a.mp3")).toBe("https://cdn.example.test/a.mp3");
  });

  it("HWPX 내려받기 주소에 역할 토큰을 붙인다", () => {
    const { api } = setup();
    expect(api.handoverExportUrl("h1")).toBe("/api/handovers/h1/export.hwpx?token=own-1");
    expect(api.handoverExportUrl("h1", "successor")).toBe("/api/handovers/h1/export.hwpx?token=suc-1");
  });
});

describe("질문 미루기·더 하기·다시 묻게 하기", () => {
  it("전임자 토큰을 싣고 API.md §8 경로·본문으로 보낸다", async () => {
    localStorage.setItem("seolmyeong.handoverToken.owner.h9", "own-9");
    const calls: Array<[string, RequestInit | undefined]> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return new Response(JSON.stringify({ id: "q1" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    const api = new HttpExplainApi("", fetchImpl);
    await api.skipHandoverQuestion("h9", "q1", "later");
    await api.pullHandoverQuestion("h9");
    await api.reaskHandoverSentence("h9", "s3", "부서 이름이 틀렸어요");
    expect(calls.map(([u, i]) => `${i?.method} ${u}`)).toEqual([
      "POST /api/handovers/h9/questions/q1/skip",
      "POST /api/handovers/h9/questions/pull",
      "POST /api/handovers/h9/document/sentences/s3/reask",
    ]);
    expect(JSON.parse(String(calls[0]![1]!.body))).toEqual({ reason: "later" });
    expect(JSON.parse(String(calls[2]![1]!.body))).toEqual({ note: "부서 이름이 틀렸어요" });
    expect(new Headers(calls[1]![1]!.headers).get("X-Handover-Token")).toBe("own-9");
  });
});
