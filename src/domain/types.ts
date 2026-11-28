// 백엔드 API 계약(백엔드 저장소의 API.md §8, app/api/schemas.py)을 그대로 옮긴 타입.
// 서버는 응답의 모든 필드를 늘 보낸다(기본값이 있는 필드도 생략하지 않는다). 그래서 응답 타입에는 "?"를 쓰지 않고,
// 값이 비어 있을 수 있으면 "| null"로 적는다. "?"는 요청(입력) 타입에서 보내지 않아도 되는 필드에만 쓴다.

/** 쪽 위의 상자 하나: 글 문단·표·그래프 한 줄. box는 쪽 크기에 대한 0~1 비율 [x0, y0, x1, y1]. */
export type Box = [number, number, number, number];
export type RegionKind = "text" | "table" | "figure" | "handwriting";

export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  message: string;
  detail: string | null;
  instance: string | null;
}

// ── 넘겨줘(인수인계) ───────────────────────────────────

export type HandoverPhase = "setup" | "interview" | "review" | "preview" | "moved";
export type HandoverTasksStatus = "ready" | "failed";
export type HandoverDocumentKind = "duty_table" | "manual" | "previous_handover" | "memo_list" | "complaint_log" | "law" | "other";
export type HandoverDocumentStatus = "ready" | "failed";

export interface HandoverDocument {
  id: string;
  name: string;
  kind: HandoverDocumentKind;
  pages: number;
  status: HandoverDocumentStatus;
}

export interface HandoverTask {
  id: string;
  name: string;
  order: number;
  source: "document" | "manual";
  progress: number;
}

export interface HandoverPlan {
  questions_per_day: number;
  suggested_per_day: number;
  total_questions: number;
  answered: number;
  days: number;
  finish_date: string;
}

export interface Handover {
  id: string;
  title: string;
  owner_name: string;
  departure_date: string;
  complete_by: string;
  today: string;
  day_index: number;
  phase: HandoverPhase;
  demo: boolean;
  progress: number;
  owner_token: string | null;
  successor_token: string | null;
  successor_url: string | null;
  created_at: string;
  tasks_status: HandoverTasksStatus;
  documents: HandoverDocument[];
  tasks: HandoverTask[];
  plan: HandoverPlan;
}

export interface CreateHandoverInput {
  title: string;
  owner_name: string;
  departure_date: string;
  files: File[];
  kinds: HandoverDocumentKind[];
  /** 문서 없이 시작할 때 업무 이름 목록(서버에는 JSON 문자열 배열로 보낸다). */
  task_names?: string[];
}

export interface UpdateHandoverPlanInput {
  questions_per_day: number;
}

export interface UpdateHandoverTasksInput {
  tasks: { id: string | null; name: string }[];
}

// §8-4 오늘의 질문
export type HandoverQuestionKind = "exception" | "people" | "schedule" | "mistake" | "practice" | "reask" | "successor";
/** `skipped`는 "나중에"(다음 날로 미룸), `not_applicable`은 "해당 없음". */
export type HandoverQuestionStatus = "pending" | "answered" | "skipped" | "not_applicable";
export type HandoverTurnKind = "main" | "follow_up";
export type HandoverTurnStatus = "pending" | "answered";

/**
 * 질문이 짚는 문서의 한 곳. §4의 region 모양에 `document_id`를 더한 것.
 * 서버가 문서에서 그 곳을 찾지 못하면 `box`·`block`이 null이고, 화면은 `label`과 `excerpt`만 보여 준다.
 */
export interface HandoverAnchor {
  kind: "region";
  document_id: string;
  page: number;
  block: number | null;
  region_kind: RegionKind | null;
  box: Box | null;
  label: string;
  excerpt: string;
}

export interface HandoverTurn {
  id: string;
  kind: HandoverTurnKind;
  prompt: string;
  /** 꼬리질문이 인용한 직전 답의 표현. 본 질문이면 null. */
  quote: string | null;
  status: HandoverTurnStatus;
  transcript: string | null;
  /** 그 턴을 읽어 주는 소리. 직접 조립하지 말고 이 값을 `handoverMediaUrl`로 연다(`?v=`는 문장의 지문). */
  speech_url: string;
}

export interface HandoverQuestion {
  id: string;
  task_id: string;
  task_name: string;
  kind: HandoverQuestionKind;
  status: HandoverQuestionStatus;
  /** 아직 날짜에 배정되지 않은 질문이면 null. */
  scheduled_date: string | null;
  /** 문서 없이 시작한 업무와 후임자가 넘긴 질문(`successor`)은 null. */
  anchor: HandoverAnchor | null;
  turns: HandoverTurn[];
}

/** `GET /today`. 더 하기(`POST /questions/pull`) 응답은 같은 모양에 `plan`이 함께 온다. */
export interface HandoverToday {
  today: string;
  day_index: number;
  estimated_minutes: number;
  done: number;
  total: number;
  questions: HandoverQuestion[];
  plan?: HandoverPlan;
}

/** 답하기. 녹음(`audio` + `duration_sec`)이나 타자 답(`transcript`) 중 하나는 있어야 한다. */
export interface HandoverAnswerInput {
  audio?: Blob;
  transcript?: string;
  device_transcript?: string;
  duration_sec?: number;
  client_attempt_id?: string;
}

/** 답 하나가 인수인계서에 남긴 변화. `dropped`는 근거 검사에서 버린 AI 문장 수, `raw`는 원문으로 넣은 문장 수. */
export interface HandoverDocumentChanges {
  task_id: string;
  added: string[];
  updated: string[];
  dropped: number;
  raw: number;
}

export interface HandoverAnswerResult {
  question_id: string;
  turn_id: string;
  answer_id: string;
  /** 서버가 들은 말(개인정보를 가린 뒤). 화면은 이것을 보여 준다. */
  transcript: string;
  masked: boolean;
  pii_check: boolean;
  /** 꼬리질문. 없거나 근거 검사에 걸리면 null. */
  next_turn: HandoverTurn | null;
  question_done: boolean;
  /** 정리가 늦으면 null(인수인계서 조회에 나중에 반영된다). */
  document_changes: HandoverDocumentChanges | null;
  progress: number;
}

// §8-5 자라는 인수인계서
export type HandoverSectionKey = "procedure" | "exceptions" | "people" | "schedule" | "mistakes";

/** 문장의 근거가 된 답. 녹음 위치(`start_ms`·`end_ms`)는 타자 답이면 null. */
export interface HandoverBasis {
  answer_id: string;
  /** 말로 고치기로 생긴 답처럼 질문에 딸리지 않은 답이면 null일 수 있다. */
  question_id: string | null;
  turn_id: string | null;
  quote: string;
  start_ms: number | null;
  end_ms: number | null;
}

export interface HandoverSentence {
  id: string;
  text: string;
  basis: HandoverBasis[];
  /** 전임자가 고친 문장("전임자 수정"). */
  edited: boolean;
  /** 고치기 전 AI가 정리한 문장. 고친 적이 없으면 null. */
  original_text: string | null;
  /** 근거 검사를 통과하지 못해 답 원문을 그대로 넣은 문장("정리 안 됨"). */
  raw: boolean;
  masked: boolean;
  pii_check: boolean;
  /** 승인한 뒤에 새로 생기거나 바뀐 문장("승인 후 바뀜"). */
  changed_after_approval: boolean;
  added_on: string;
  is_new_today: boolean;
}

// 말로 고치기(`POST …/document/voice-edit`)
/** 말로 고치기 요청. 녹음(`audio` + `duration_sec`)이나 기기 받아쓰기(`device_transcript`) 중 하나는 있어야 한다. 같은 `client_attempt_id`면 같은 안을 돌려준다. */
export type HandoverVoiceEditInput = Omit<HandoverAnswerInput, "transcript">;

/** 고친 안의 문장 하나. */
export interface HandoverVoiceEditDraft {
  section: HandoverSectionKey;
  text: string;
}

/** 고친 안. `after`가 비면 고른 문장을 지우는 안, `fallback`이면 고치지 못한 것(다시 말하거나 직접 고치게 한다). */
export interface HandoverVoiceEditProposal {
  proposal_id: string;
  task_id: string;
  /** 서버가 들은 고칠 말. */
  instruction: string;
  before: (HandoverVoiceEditDraft & { id: string })[];
  after: HandoverVoiceEditDraft[];
  fallback: boolean;
}

/** 고친 안을 넣은 뒤의 문장. 근거(`basis`)는 인수인계서를 다시 불러 받는다. */
export type HandoverVoiceEditSentence = Pick<
  HandoverSentence,
  "id" | "text" | "edited" | "original_text" | "masked" | "pii_check" | "changed_after_approval"
> & { task_id: string; section: HandoverSectionKey };

export interface HandoverVoiceEditApplyResult {
  document_changes: HandoverDocumentChanges;
  sentences: HandoverVoiceEditSentence[];
}

export interface HandoverSheetTask {
  task_id: string;
  name: string;
  progress: number;
  sections: Record<HandoverSectionKey, HandoverSentence[]>;
  /** 아직 문장이 없는 칸("빈 곳 경고"). */
  gaps: HandoverSectionKey[];
}

/** 승인 화면용 알림. `audio_pii_notice`는 늘 true(녹음은 가리지 못한다는 안내). */
export interface HandoverApprovalNotes {
  gaps: number;
  raw_sentences: number;
  pii_check_sentences: number;
  audio_pii_notice: boolean;
}

/** 자라는 인수인계서(`GET /api/handovers/{id}/document`). 올린 파일(`HandoverDocument`)과 다르다. */
export interface HandoverSheet {
  handover_id: string;
  today: string;
  progress: number;
  approved_at: string | null;
  approval_notes: HandoverApprovalNotes;
  tasks: HandoverSheetTask[];
}

// §8-7 후임자
/** 후임자가 보는 문장: 고치기 전 문장(`original_text`)은 빠진다. */
export type HandoverSuccessorSentence = Omit<HandoverSentence, "original_text">;

export interface HandoverSuccessorSheetTask extends Omit<HandoverSheetTask, "sections"> {
  sections: Record<HandoverSectionKey, HandoverSuccessorSentence[]>;
}

/** `GET /successor/document`: 인수인계서에서 `original_text`와 `approval_notes`를 뺀 것. */
export interface HandoverSuccessorSheet extends Omit<HandoverSheet, "approval_notes" | "tasks"> {
  tasks: HandoverSuccessorSheetTask[];
}

/** 후임자 답의 근거. 인수인계서의 근거와 달리 질문·턴 id는 오지 않는다. */
export type HandoverAskBasis = Pick<HandoverBasis, "answer_id" | "quote" | "start_ms" | "end_ms">;

/** 인수인계서에 물어보기. 근거가 없으면 지어내지 않고 전임자에게 넘긴다(`forwarded`). */
export type HandoverAskResult =
  | { status: "answered"; answer: string; sentences: string[]; basis: HandoverAskBasis[]; forwarded_question_id: null }
  | { status: "forwarded"; answer: null; sentences: string[]; basis: HandoverAskBasis[]; forwarded_question_id: string };

/** 후임자가 전임자에게 넘긴 질문. */
export interface HandoverAsked {
  question_id: string;
  question: string;
  status: "pending" | "answered";
  asked_at: string;
}

