// 넘겨줘 화면의 오류 문구(API.md §8-8, §2). 무엇이 일어났고 무엇을 하면 되는지 한 문장으로.
import { ApiError } from "@/services/api/ExplainApi";

const WRONG_LINK = "링크가 맞지 않아요. 받은 링크로 다시 열어 주세요.";

const MESSAGES: Readonly<Record<string, string>> = {
  HANDOVER_UNAUTHORIZED: WRONG_LINK,
  HANDOVER_FORBIDDEN: WRONG_LINK,
  HANDOVER_NOT_FOUND: "인수인계를 찾을 수 없어요. 받은 링크를 다시 확인해 주세요.",
  NOT_APPROVED_YET: "전임자가 아직 승인하지 않았어요.",
  DEMO_ONLY: "시연용 인수인계에서만 다음 날로 넘길 수 있어요.",
  DEPARTURE_TOO_SOON: "발령일이 너무 가까워요. 오늘부터 4일 뒤 이후로 정해 주세요.",
  NO_TASKS: "업무가 없어요. 업무를 하나 이상 넣어 주세요.",
  ALREADY_STARTED: "인터뷰를 시작해서 업무 목록은 바꿀 수 없어요.",
  MOVED_READ_ONLY: "발령일이 지나서 이제 읽기만 할 수 있어요.",
  SENTENCE_NOT_FOUND: "그 문장은 이미 지워졌어요. 화면을 새로 고쳐 주세요.",
  PROPOSAL_NOT_FOUND: "고친 안이 없어요. 다시 말해 주세요.",
  PROPOSAL_STALE: "그사이 문장이 바뀌었어요. 다시 골라 주세요.",
  GAPS_REMAIN: "아직 빈 칸이 있어요. 빈 칸을 확인한 뒤 넘겨 주세요.",
  TODAY_NOT_DONE: "오늘 질문을 먼저 끝내 주세요.",
  NOTHING_TO_PULL: "더 당겨 올 질문이 없어요.",
  EXPORT_UNAVAILABLE: "한글 내보내기 엔진이 없어요. 잠시 뒤 다시 눌러 주세요.",
  EXPORT_FAILED: "한글 파일을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.",
  EMPTY_ANSWER: "잘 안 들렸어요. 다시 말해 주세요.",
  TRANSCRIPTION_FAILED: "받아쓰지 못했어요. 같은 녹음을 다시 보내 주세요.",
  ANSWER_IN_PROGRESS: "앞의 답을 아직 정리하고 있어요. 잠시 뒤 다시 확인해 주세요.",
  VALIDATION_ERROR: "같은 업무에서 5문장까지 고를 수 있어요.",
};

const FALLBACK = "요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.";

/** 넘겨줘 요청이 실패했을 때 화면에 보여 줄 한 문장. */
export function handoverErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return FALLBACK;
  const known = MESSAGES[e.code];
  if (known) return known;
  // 연결 문제·시간 초과는 어댑터가 만든 문구가 이미 다음 할 일을 말해 준다.
  if (e.code === "network" || e.code === "timeout") return e.message;
  return FALLBACK;
}
