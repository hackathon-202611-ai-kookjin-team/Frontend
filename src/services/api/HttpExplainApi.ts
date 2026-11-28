import type {
  HandoverQuestion,
  CreateHandoverInput,
  Handover,
  HandoverAnswerInput,
  HandoverAnswerResult,
  HandoverAskResult,
  HandoverAsked,
  HandoverSentence,
  HandoverSheet,
  HandoverSuccessorSheet,
  HandoverToday,
  HandoverVoiceEditApplyResult,
  HandoverVoiceEditInput,
  HandoverVoiceEditProposal,
  Problem,
  UpdateHandoverPlanInput,
  UpdateHandoverTasksInput,
} from "@/domain/types";
import { ApiError, type ExplainApi } from "./ExplainApi";
import { loadHandoverToken, saveHandoverTokens, withHandoverToken, withHandoverTokenQuery, type HandoverRole } from "./handoverToken";

type Fetch = typeof fetch;

/** fetch 기반 어댑터. baseUrl 은 비워 두면 같은 출처(/api, Vite 프록시)를 쓴다. */
export class HttpExplainApi implements ExplainApi {
  constructor(
    private readonly baseUrl = "",
    private readonly fetchImpl: Fetch = (...args) => fetch(...args),
  ) {}

  // ── 공통 ──
  /** timeoutMs 안에 답이 없으면 끊는다. 받아쓰기·질문 만들기가 멈춰도 무한정 기다리지 않게. */
  private async request<T>(path: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(this.baseUrl + path, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError"))
        throw new ApiError(0, "timeout", "서버 응답이 너무 늦어요. 잠시 뒤 다시 시도해 주세요.");
      throw new ApiError(0, "network", "서버에 연결하지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.");
    }
    if (!res.ok) throw await toApiError(res);
    if (res.status === 204) return undefined as T;
    const type = res.headers.get("content-type") ?? "";
    return (type.includes("json") ? await res.json() : undefined) as T;
  }

  // ── 넘겨줘(인수인계, API.md §8) ──
  /** 인수인계 하나의 요청. 이 기기에 보관한 그 역할의 토큰을 `X-Handover-Token`으로 싣는다. */
  private handover<T>(id: string, role: HandoverRole, path: string, init: RequestInit = {}, timeoutMs?: number): Promise<T> {
    return this.request<T>(`/api/handovers/${enc(id)}${path}`, withHandoverToken(init, loadHandoverToken(id, role)), timeoutMs);
  }
  /** 토큰이 실리는 응답(만들기·시연 시드)은 돌려주기 전에 토큰을 보관한다. 다음 요청부터 바로 쓰인다. */
  private async keepTokens(pending: Promise<Handover>): Promise<Handover> {
    const h = await pending;
    saveHandoverTokens(h);
    return h;
  }

  createHandover(input: CreateHandoverInput) {
    const form = new FormData();
    form.set("title", input.title);
    form.set("owner_name", input.owner_name);
    form.set("departure_date", input.departure_date);
    input.files.forEach((file, i) => {
      form.append("files", file);
      form.append("kinds", input.kinds[i] ?? "other");
    });
    if (input.task_names && input.task_names.length > 0) form.set("task_names", JSON.stringify(input.task_names));
    // 서버가 문서 변환·업무 뽑기를 끝낼 때까지 기다린다(§8-9).
    return this.keepTokens(this.request<Handover>("/api/handovers", { method: "POST", body: form }, SLOW_TIMEOUT_MS));
  }
  updateHandoverPlan(id: string, input: UpdateHandoverPlanInput) {
    return this.handover<Handover>(id, "owner", "/plan", jsonInit("PUT", input));
  }
  updateHandoverTasks(id: string, input: UpdateHandoverTasksInput) {
    return this.handover<Handover>(id, "owner", "/tasks", jsonInit("PUT", input));
  }
  startHandover(id: string) {
    // 질문을 다 만들 때까지 기다린다(최대 35초, §8-9).
    return this.handover<Handover>(id, "owner", "/start", { method: "POST" }, SLOW_TIMEOUT_MS);
  }
  seedHandoverDemo(reset = false) {
    return this.keepTokens(this.request<Handover>(`/api/demo/handover-seed?reset=${reset}`, { method: "POST" }, SLOW_TIMEOUT_MS));
  }
  getHandover(id: string) {
    return this.handover<Handover>(id, "owner", "");
  }
  nextHandoverDay(id: string) {
    return this.handover<Handover>(id, "owner", "/demo/next-day", { method: "POST" });
  }
  getHandoverToday(id: string) {
    return this.handover<HandoverToday>(id, "owner", "/today");
  }
  skipHandoverQuestion(id: string, questionId: string, reason: "later" | "not_applicable") {
    return this.handover<HandoverQuestion>(id, "owner", `/questions/${enc(questionId)}/skip`, jsonInit("POST", { reason }));
  }
  pullHandoverQuestion(id: string) {
    return this.handover<HandoverToday>(id, "owner", "/questions/pull", { method: "POST" });
  }
  answerHandoverTurn(id: string, questionId: string, turnId: string, input: HandoverAnswerInput) {
    const form = new FormData();
    if (input.audio) form.set("audio", input.audio, fileNameFor(input.audio));
    if (input.duration_sec !== undefined) form.set("duration_sec", input.duration_sec.toFixed(2));
    if (input.transcript) form.set("transcript", input.transcript);
    if (input.device_transcript) form.set("device_transcript", input.device_transcript);
    if (input.client_attempt_id) form.set("client_attempt_id", input.client_attempt_id);
    return this.handover<HandoverAnswerResult>(
      id,
      "owner",
      `/questions/${enc(questionId)}/turns/${enc(turnId)}/answer`,
      { method: "POST", body: form },
      SLOW_TIMEOUT_MS,
    );
  }
  getHandoverSheet(id: string) {
    return this.handover<HandoverSheet>(id, "owner", "/document");
  }
  reaskHandoverSentence(id: string, sentenceId: string, note?: string) {
    return this.handover<HandoverQuestion>(id, "owner", `/document/sentences/${enc(sentenceId)}/reask`, jsonInit("POST", note ? { note } : {}));
  }
  async editHandoverSentence(id: string, sentenceId: string, text: string) {
    // 빈 글이면 서버가 문장을 지우고 204로 답한다.
    const sentence = await this.handover<HandoverSentence | undefined>(id, "owner", `/document/sentences/${enc(sentenceId)}`, jsonInit("PATCH", { text }));
    return sentence ?? null;
  }
  proposeHandoverVoiceEdit(id: string, sentenceIds: string[], input: HandoverVoiceEditInput) {
    const form = new FormData();
    form.set("sentence_ids", JSON.stringify(sentenceIds));
    if (input.audio) form.set("audio", input.audio, fileNameFor(input.audio));
    if (input.duration_sec !== undefined) form.set("duration_sec", input.duration_sec.toFixed(2));
    if (input.device_transcript) form.set("device_transcript", input.device_transcript);
    if (input.client_attempt_id) form.set("client_attempt_id", input.client_attempt_id);
    // 받아쓰기와 고친 안 만들기를 함께 하므로 답하기처럼 넉넉히 기다린다.
    return this.handover<HandoverVoiceEditProposal>(id, "owner", "/document/voice-edit", { method: "POST", body: form }, SLOW_TIMEOUT_MS);
  }
  applyHandoverVoiceEdit(id: string, proposalId: string) {
    return this.handover<HandoverVoiceEditApplyResult>(id, "owner", `/document/voice-edit/${enc(proposalId)}/apply`, { method: "POST" });
  }
  async discardHandoverVoiceEdit(id: string, proposalId: string) {
    await this.handover<void>(id, "owner", `/document/voice-edit/${enc(proposalId)}`, { method: "DELETE" });
  }
  approveHandover(id: string, acceptGaps: boolean) {
    return this.handover<Handover>(id, "owner", "/approve", jsonInit("POST", { accept_gaps: acceptGaps }));
  }
  getSuccessorSheet(id: string) {
    return this.handover<HandoverSuccessorSheet>(id, "successor", "/successor/document");
  }
  askSuccessor(id: string, question: string) {
    // 서버가 후임자 답을 만드는 데 최대 15초를 쓴다(§8-9). 기본 제한 시간에 바짝 붙어 넉넉히 기다린다.
    return this.handover<HandoverAskResult>(id, "successor", "/successor/ask", jsonInit("POST", { question }), SLOW_TIMEOUT_MS);
  }
  getSuccessorAsked(id: string) {
    return this.handover<HandoverAsked[]>(id, "successor", "/successor/asked");
  }
  handoverPageImageUrl(id: string, documentId: string, page: number, width?: number, role: HandoverRole = "owner") {
    const query = width === undefined ? "" : `?w=${Math.round(width)}`;
    return this.handoverMediaUrl(id, `/api/handovers/${enc(id)}/documents/${enc(documentId)}/pages/${page}.png${query}`, role);
  }
  /** 우리 서버의 경로(`/api/…`)에만 토큰을 붙인다. 외부 주소에는 토큰을 보내지 않는다. */
  handoverMediaUrl(id: string, path: string, role: HandoverRole = "owner") {
    const url = path.startsWith("http") ? path : this.baseUrl + path;
    return path.startsWith("/api/") ? withHandoverTokenQuery(url, loadHandoverToken(id, role)) : url;
  }
  handoverExportUrl(id: string, role: HandoverRole = "owner") {
    return this.handoverMediaUrl(id, `/api/handovers/${enc(id)}/export.hwpx`, role);
  }
}

const enc = encodeURIComponent;
const DEFAULT_TIMEOUT_MS = 20_000;
/** 문서 변환·업무 뽑기, 질문 만들기, 받아쓰기 + 꼬리질문, 후임자 답 만들기처럼 서버가 AI를 부르는 요청. */
const SLOW_TIMEOUT_MS = 120_000;

function jsonInit(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

function fileNameFor(blob: Blob) {
  if (blob.type.includes("mp4")) return "answer.mp4";
  if (blob.type.includes("ogg")) return "answer.ogg";
  if (blob.type.includes("wav")) return "answer.wav";
  return "answer.webm";
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const p = (await res.json()) as Partial<Problem>;
    const body = p && typeof p === "object" && !Array.isArray(p) ? (p as Record<string, unknown>) : {};
    return new ApiError(res.status, p.code ?? "http_error", p.message ?? fallbackMessage(res.status), body);
  } catch {
    return new ApiError(res.status, "http_error", fallbackMessage(res.status));
  }
}

function fallbackMessage(status: number) {
  if (status === 404) return "찾을 수 없어요. 주소를 다시 확인해 주세요.";
  if (status >= 500) return "서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.";
  return "요청을 처리하지 못했어요.";
}
