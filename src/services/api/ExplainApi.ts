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
  UpdateHandoverPlanInput,
  UpdateHandoverTasksInput,
} from "@/domain/types";
import type { HandoverRole } from "./handoverToken";

/**
 * 넘겨줘(인수인계, API.md §8). 요청마다 이 기기에 보관한 토큰(`handoverToken.ts`)을 `X-Handover-Token`으로 싣는다:
 * 전임자 경로(§8-3~§8-6)는 전임자 토큰, 후임자 경로(§8-7)는 후임자 토큰.
 */
export interface HandoverApi {
  /** 인수인계를 만든다. 문서 변환·업무 뽑기가 끝날 때까지 기다린다. 응답의 토큰은 돌려주기 전에 보관한다. */
  createHandover(input: CreateHandoverInput): Promise<Handover>;
  updateHandoverPlan(id: string, input: UpdateHandoverPlanInput): Promise<Handover>;
  /** 업무 목록을 고친다(`PUT …/tasks`). `id: null`은 새 업무, 빠진 업무는 삭제된다. */
  updateHandoverTasks(id: string, input: UpdateHandoverTasksInput): Promise<Handover>;
  /** 인터뷰를 시작한다. 질문을 다 만들 때까지 기다린다. */
  startHandover(id: string): Promise<Handover>;
  /** 시연용 인수인계(`POST /api/demo/handover-seed`). 응답의 토큰은 돌려주기 전에 보관한다. */
  seedHandoverDemo(reset?: boolean): Promise<Handover>;
  getHandover(id: string): Promise<Handover>;
  /** 시연: 다음 날로 넘기기. 시연용이 아니면 403 `DEMO_ONLY`. */
  nextHandoverDay(id: string): Promise<Handover>;
  getHandoverToday(id: string): Promise<HandoverToday>;
  /** 질문 미루기·해당 없음(`POST …/questions/{qid}/skip`). `later`는 다음 날 맨 앞, `not_applicable`은 "해당 없음"으로 기록. */
  skipHandoverQuestion(id: string, questionId: string, reason: "later" | "not_applicable"): Promise<HandoverQuestion>;
  /** 더 하기: 오늘 몫을 다 끝낸 뒤 다음 날 질문 하나를 오늘로 당긴다(`POST …/questions/pull`). 409 `TODAY_NOT_DONE`·`NOTHING_TO_PULL`. */
  pullHandoverQuestion(id: string): Promise<HandoverToday>;
  answerHandoverTurn(id: string, questionId: string, turnId: string, input: HandoverAnswerInput): Promise<HandoverAnswerResult>;
  /** 자라는 인수인계서(`GET …/document`). */
  getHandoverSheet(id: string): Promise<HandoverSheet>;
  /** 다시 묻게 하기(`POST …/document/sentences/{sid}/reask`): 그 문장으로 꼬리질문을 만들어 오늘 몫 맨 앞에 넣는다. */
  reaskHandoverSentence(id: string, sentenceId: string, note?: string): Promise<HandoverQuestion>;
  /** 문장 직접 고치기. 빈 글이면 서버가 문장을 지우고(204) null을 돌려준다. */
  editHandoverSentence(id: string, sentenceId: string, text: string): Promise<HandoverSentence | null>;
  /**
   * 말로 고치기: 고른 문장(1~5개, 같은 업무)을 말한 대로 고친 안을 받는다. 아직 인수인계서에 넣지 않는다.
   * `fallback`이면 고치지 못한 안이다. 고칠 때 한 녹음은 근거(`answer_id` 예: `ve-a1`)가 되어 `handoverMediaUrl`로 듣는다.
   */
  proposeHandoverVoiceEdit(id: string, sentenceIds: string[], input: HandoverVoiceEditInput): Promise<HandoverVoiceEditProposal>;
  /** 고친 안을 넣는다. 그사이 문장이 바뀌었으면 409 `PROPOSAL_STALE`, 안이 없으면 404 `PROPOSAL_NOT_FOUND`. */
  applyHandoverVoiceEdit(id: string, proposalId: string): Promise<HandoverVoiceEditApplyResult>;
  /** 고친 안을 버린다(204). */
  discardHandoverVoiceEdit(id: string, proposalId: string): Promise<void>;
  /** 후임자에게 넘기기. 빈 칸이 남았는데 `acceptGaps`가 false면 409 `GAPS_REMAIN`. */
  approveHandover(id: string, acceptGaps: boolean): Promise<Handover>;
  /** 후임자: 승인된 인수인계서. 승인 전이면 409 `NOT_APPROVED_YET`. */
  getSuccessorSheet(id: string): Promise<HandoverSuccessorSheet>;
  askSuccessor(id: string, question: string): Promise<HandoverAskResult>;
  getSuccessorAsked(id: string): Promise<HandoverAsked[]>;
  /** 쪽 그림 주소(`<img>`용, `?token=`을 붙인다). `width`는 360~2000. */
  handoverPageImageUrl(id: string, documentId: string, page: number, width?: number, role?: HandoverRole): string;
  /** 서버가 준 미디어 주소(`speech_url`, `/answers/{id}/audio`)를 `<audio>`가 열 주소로. 있던 쿼리(`?v=`)는 지킨다. */
  handoverMediaUrl(id: string, path: string, role?: HandoverRole): string;
  /** 한글(HWPX) 내려받기 주소. `<a href={…} download>`에 바로 쓴다. `?token=`이 실려 있어 헤더 없이 내려받힌다. */
  handoverExportUrl(id: string, role?: HandoverRole): string;
}

/** 화면이 의존하는 유일한 서버 계약(포트). 화면은 HTTP·fetch를 모른다. */
export type ExplainApi = HandoverApi;

/** 서버가 돌려준 문제 응답(problem+json)을 화면이 다룰 수 있는 오류로 바꾼다. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** 문제 응답 본문 전체. `code`·`message` 말고 오류마다 딸려 오는 값(`GAPS_REMAIN`의 `detail` 등)을 읽을 때 쓴다. 본문이 없으면 빈 객체. */
    readonly body: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }

  get isNotFound() {
    return this.status === 404;
  }
}
