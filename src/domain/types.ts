// 백엔드 API 계약(seolmyeong-backend의 API.md, app/api/schemas.py)을 그대로 옮긴 타입.
// 서버는 응답의 모든 필드를 늘 보낸다(기본값이 있는 필드도 생략하지 않는다). 그래서 응답 타입에는 "?"를 쓰지 않고,
// 값이 비어 있을 수 있으면 "| null"로 적는다. "?"는 요청(입력) 타입에서 보내지 않아도 되는 필드에만 쓴다.

export type Verdict = "understood" | "partial" | "not_explained";
export type SourceKind = "github" | "pdf" | "file" | "sample";
export type TurnKind = "main" | "follow_up";
export type AiMode = "live" | "demo";
export type DemoScenario = "honest" | "relayed";
export type ExamMode = "pc_side_camera" | "voice_only" | "classroom";
export type ChannelName = "screen" | "webcam" | "side_camera";
export type ChannelState = "connected" | "missing";

/** 기록 방식. `evidence`는 근거 사진 몇 장(기본), `full`은 응시 전체 녹화(교수가 과제에서 켰을 때만). */
export type RecordingMode = "evidence" | "full";
export type RecordingSource = "camera" | "screen";

/**
 * 과제의 녹화 설정(이슈 #10). 과제·학생 `Session`에 같은 모양으로 들어 있다.
 * `screen`은 응시 방식이 `pc_side_camera`일 때만 된다. `retention_days`는 1~180(기본 30).
 * 이 필드가 없는 옛 응답은 어댑터가 `DEFAULT_RECORDING`(`@/domain/recording`)으로 채운다.
 */
export interface RecordingSetting {
  mode: RecordingMode;
  sources: RecordingSource[];
  retention_days: number;
}

export interface SnippetLine {
  number: number;
  text: string;
}

export interface CodeAnchor {
  kind: "code";
  path: string;
  line_start: number;
  line_end: number;
  highlight_line: number;
  label: string;
  snippet_lines: SnippetLine[];
}

export interface DocumentAnchor {
  kind: "document";
  page: number;
  paragraph: number;
  label: string;
  excerpt: string;
}

/** 쪽 위의 상자 하나: 글 문단·표·그래프·슬라이드·손풀이 한 줄. box는 쪽 크기에 대한 0~1 비율 [x0, y0, x1, y1]. */
export type Box = [number, number, number, number];
export type RegionKind = "text" | "table" | "figure" | "handwriting";

export interface RegionAnchor {
  kind: "region";
  page: number;
  block: number;
  region_kind: RegionKind;
  box: Box;
  label: string;
  excerpt: string;
}

export type Anchor = CodeAnchor | DocumentAnchor | RegionAnchor;

export type Lens = "근거" | "과정" | "바꿔 보기" | "연결" | "대안";

export interface Submission {
  title: string;
  source_kind: SourceKind;
  source_label: string;
  material: Material;
}

export type Material = "code" | "document" | "pages";

/** 제출물 본문 전체. 글은 pages, 코드는 질문이 짚은 파일만 files 에 담겨 온다. */
export interface SubmissionBody {
  title: string;
  material: Material;
  pages: Array<{ page: number; paragraphs: Array<{ paragraph: number; text: string }> }>;
  files: Array<{ path: string; first_line: number; lines: string[] }>;
  /** 쪽 그림 제출물(material "pages")일 때만 채워진다. 그 밖에는 빈 배열. */
  sheets: Sheet[];
}

export interface PageBlock {
  block: number;
  kind: RegionKind;
  box: Box;
  label: string;
  text: string;
}

/** 학생이 낸 쪽 한 장: 그림과 그 위의 블록들. width·height는 비율을 잡는 데만 쓴다. */
export interface Sheet {
  page: number;
  width: number;
  height: number;
  image_url: string;
  blocks: PageBlock[];
}

export interface TapChoice {
  id: string;
  label: string;
  text: string;
  /** region 보기일 때만 값이 있다. */
  page: number | null;
  box: Box | null;
}

export interface Rules {
  main_time_limit_sec: number;
  follow_up_time_limit_sec: number;
  max_rerecords_per_question: number;
  min_follow_ups: number;
  max_follow_ups: number;
  tap_time_limit_sec: number;
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  message: string;
  detail: string | null;
  instance: string | null;
  /** 입력 검증 오류(VALIDATION_ERROR)일 때만: 어느 칸이 왜 틀렸는지. loc 예: ["body", "criteria", 0, "title"]. */
  errors?: Array<{ loc: Array<string | number>; msg: string; type: string }>;
}

/** 시연 과제에 딸린 과제 안내(과제 만들기 미리 채우기용). */
export interface AssignmentTemplate {
  course: string;
  title: string;
  instructions: string;
  goals: string[];
  criteria: Criterion[];
}

export interface Sample {
  id: string;
  title: string;
  kind: Material;
  description: string;
  major: string | null;
  assignment: AssignmentTemplate | null;
}

/** 포트별로 실제 AI가 붙었는지. "fake"·"rules"는 시연용 대본·규칙이 대신한다는 뜻. */
export interface AiStatus {
  question_generator: "live" | "fake";
  follow_up: "live" | "fake";
  evaluator: "live" | "fake";
  transcriber: "live" | "fake";
  style_detector: "llm" | "rules";
  /** 질문 읽어 주기(음성 합성). "off"면 모든 `speech_url`이 null이다. 예전 서버에는 없다. */
  speech?: "live" | "off";
}

/** 서버의 접근 제어 상태(API.md §0-1). 토큰을 비워 둔 서버는 둘 다 false다. */
export interface HealthAuth {
  /** true면 교수용 API에 `Authorization: Bearer <교수 토큰>`이 필요하다. */
  professor_token_required: boolean;
  /** true면 학생 API에 `X-Session-Token`이 필요하다. */
  session_token_required: boolean;
}

export interface Health {
  status: "ok";
  ai: AiStatus;
  auth: HealthAuth;
  typed_answers_allowed: Record<AiMode, boolean>;
}

// ── 학생용 ──────────────────────────────────────────────

export interface Turn {
  id: string;
  kind: TurnKind;
  prompt: string;
  time_limit_sec: number;
  status: "pending" | "answered";
  attempts_used: number;
  transcript: string | null;
  /** 이 문장을 읽어 주는 소리(MP3)의 주소. 읽어 주기가 꺼져 있거나 검수 대기면 null. 받은 값을 그대로 쓴다. */
  speech_url?: string | null;
  /** 소리 길이. 아직 만들지 않았으면 null — 길이는 소리의 `ended`로 안다. */
  speech_duration_ms?: number | null;
}

/** 학생이 듣는 고정 문장(연습 질문, 꼬리질문 앞 한마디)과 그 소리. `GET /api/speech/lines`. */
export interface SpeechLine {
  id: string;
  text: string;
  speech_url: string | null;
  speech_duration_ms: number | null;
}

export interface TapTask {
  prompt: string;
  time_limit_sec: number;
  choice_kind: "line" | "paragraph" | "region";
  choices: TapChoice[];
  done: boolean;
}

export interface Interjection {
  id: string;
  trigger_terms: string[];
  prompt: string;
}

/**
 * 교수가 응시 전에 질문을 고친 흔적(backend#12). 고칠 때마다 고치기 직전 문장이 쌓인다.
 * 학생 화면의 응시(`GET /api/sessions/{id}`)에서는 늘 빈 배열이고, 미리 보기·질문 손보기 응답·검수 묶음·리포트에만 실린다.
 */
export interface QuestionEdit {
  kind: "prompt" | "regenerate";
  original_prompt: string;
  edited_at: string;
}

export interface Question {
  id: string;
  order: number;
  prompt: string;
  topic: string;
  intent: string;
  anchor: Anchor;
  status: "pending" | "in_progress" | "done";
  turns: Turn[];
  current_turn_id: string | null;
  rerecords_left: number;
  rerecordable_turn_id: string | null;
  tap_task: TapTask;
  interjections: Interjection[];
  goal_index: number | null;
  goal: string | null;
  lens: Lens | null;
  /** 검수 정보: 출제 틀과 맞지 않는 점(빈 배열이면 문제 없음)과 응시가 열렸는지. */
  review: { flags: string[]; approved: boolean };
  /** 질문이 기대는 제출물 원문 인용(서버가 앵커 원문에 그대로 있는지 확인한 것만). */
  evidence: string[];
  /** 교수가 고친 흔적. 학생 화면에서는 늘 빈 배열. */
  edits: QuestionEdit[];
  /** 본 턴의 읽어 주기 주소·길이(턴에도 같은 값이 온다). */
  speech_url?: string | null;
  speech_duration_ms?: number | null;
}

export interface ChannelInfo {
  status: ChannelState;
  required: boolean;
  last_seen_at: string | null;
}

export interface Channels {
  screen: ChannelInfo;
  webcam: ChannelInfo;
  side_camera: ChannelInfo;
  screen_surface: "monitor" | "window" | "browser" | null;
  last_seen_at: string | null;
}

/**
 * 응시 상태. `generating`·`generation_failed`는 비동기 접수(`?async=1`, 이슈 #5) 뒤 질문을 만드는 동안·실패한 뒤의 상태로,
 * 아직 질문이 없다(`questions: []`).
 */
export type SessionStatus = "generating" | "generation_failed" | "awaiting_review" | "in_progress" | "completed";

/** 비동기 질문 생성이 실패한 이유. `status`가 4xx면 파일 문제(다시 올려야 함), 5xx면 서버 쪽 문제(다시 시도). */
export interface GenerationError {
  status: number;
  code: string;
  message: string;
}

export interface Session {
  id: string;
  /** 과제(QR)로 들어온 응시면 그 과제. 빠른 시연 응시는 null. */
  assignment_id: string | null;
  student_name: string;
  status: SessionStatus;
  /** 교수의 미리 보기 응시. */
  preview: boolean;
  mode: AiMode;
  exam_mode: ExamMode;
  scenario: DemoScenario | null;
  created_at: string;
  submission: Submission;
  rules: Rules;
  channels: Channels;
  typed_answers_allowed: boolean;
  progress: { done: number; total: number };
  current_question_id: string | null;
  current_turn_id: string | null;
  can_complete: boolean;
  questions: Question[];
  /** 이 응시가 따르는 과제의 녹화 설정. */
  recording: RecordingSetting;
  /** 학생이 녹화에 동의한 시각. 아직이면 null. */
  recording_consent_at: string | null;
  /** `generation_failed`일 때 실패 이유. 그 밖에는 null이거나 없다. */
  generation_error?: GenerationError | null;
  /** 서버가 비동기 접수 때 주는 응시 토큰. 아직 쓰지 않는다(설계 쪽지 1703 "빼는 것"). */
  session_token?: string | null;
}

export interface TurnAnswerResult {
  question_id: string;
  turn_id: string;
  transcript: string;
  attempt: number;
  rerecords_left: number;
  next_turn: Turn | null;
  question_done: boolean;
  next_question_id: string | null;
}

/** 답변 한 번에 함께 보내는 관찰값. 모든 ms는 클라이언트 epoch(Date.now()) 기준이다. */
export interface AnswerTelemetry {
  shown_at_ms: number;
  record_started_ms: number;
  speech_onset_ms: number | null;
  speech_segments: Array<[number, number]>;
  visibility_events: Array<{ type: "hidden" | "visible"; at_ms: number }>;
  interjections_shown: Array<{ id: string; at_ms: number }>;
}

export interface AnswerPayload {
  audio: Blob | null;
  transcript?: string;
  /** 녹음과 함께 보내는 브라우저 받아쓰기(서버에 음성 인식이 없을 때 쓴다). */
  deviceTranscript?: string;
  durationSec: number;
  telemetry: AnswerTelemetry;
}

export interface Pairing {
  pair_token: string;
  pair_url: string;
  expires_at: string;
}

export interface PairResult {
  device_id: string;
  upload_token: string;
  session_id: string;
  frame_interval_ms: number;
}

// ── 교수용 ──────────────────────────────────────────────

export interface VerdictCounts {
  understood: number;
  partial: number;
  not_explained: number;
}

export interface Signal {
  code: string;
  label_ko: string;
  detail_ko: string;
  weight: number;
  turn_id: string | null;
  /** 근거 시각(클라이언트 epoch ms). 증거 구간·타임라인 이동용. */
  at_ms: number | null;
}

export interface Timeline {
  shown_at_ms: number | null;
  record_started_ms: number | null;
  speech_onset_ms: number | null;
  speech_segments: Array<[number, number]>;
  end_ms: number | null;
  visibility_events: Array<Record<string, number | string>>;
  interjections_shown: Array<{ id: string; at_ms: number }>;
}

export interface ReportAttempt {
  number: number;
  transcript: string;
  duration_sec: number;
  channel: "voice" | "typed";
  recorded_at: string;
  audio_url: string | null;
  /** "질문을 이미 본 뒤 다시 녹음", "기기 받아쓰기 사용" 같은 표시(둘 다면 " · "로 이어 온다). */
  label: string | null;
  /** 전사본이 어디서 왔나: 서버 음성 인식 · 브라우저 받아쓰기(서버 인식이 없거나 실패) · 타이핑. */
  transcript_source?: "server" | "device" | "typed";
  is_counted: boolean;
  timeline: Timeline;
}

export interface ReportTurn {
  id: string;
  kind: TurnKind;
  prompt: string;
  /** 왜 이어서 물었는지(꼬리질문만). */
  reason: string | null;
  time_limit_sec: number;
  attempts: ReportAttempt[];
}

export interface ReportTap {
  prompt: string;
  time_limit_sec: number;
  choice_kind: "line" | "paragraph" | "region";
  choices: TapChoice[];
  correct: string[];
  done: boolean;
  selected: string[] | null;
  elapsed_ms: number | null;
  is_correct: boolean | null;
  timed_out: boolean | null;
}

export interface ReportItem {
  question_id: string;
  order: number;
  question: string;
  topic: string;
  intent: string;
  anchor: Anchor;
  verdict: Verdict;
  verdict_label_ko: string;
  professor_verdict: Verdict | null;
  professor_verdict_label_ko: string | null;
  summary: string;
  evidence_quotes: string[];
  concepts_explained: string[];
  concepts_missing: string[];
  main_coverage: number;
  follow_up_coverage: number | null;
  transcript: string;
  answer_audio_url: string | null;
  answer_duration_sec: number;
  turns: ReportTurn[];
  tap: ReportTap;
  interjections: Interjection[];
  signals: Signal[];
  goal_index: number | null;
  goal: string | null;
  lens: Lens | null;
  criterion: { index: number; title: string; levels: CriterionLevels } | null;
  /** 질문이 기대는 제출물 원문 인용. */
  evidence: string[];
  /** 질문을 만들 때 붙은 검수 표시("근거 확인 필요"·"지엽적일 수 있음" 등). */
  review_flags: string[];
  /** 평가 요약의 표시("요약 근거 확인 필요"). */
  summary_flags: string[];
  /** 교수가 응시 전에 이 질문을 고친 흔적. */
  edits: QuestionEdit[];
  /** 판단 근거 자세히(백엔드 #27). 예전 서버·리포트에는 없다 → `basisOf`가 대체를 만든다. */
  basis?: import("./basis").Basis | null;
  /** 같은 수준 안의 조정(백엔드 #23). */
  professor_adjust?: import("./basis").Adjust | null;
  /** 학생에게 보낼 한마디(백엔드 #23). */
  professor_comment?: string | null;
}

export interface Integrity {
  needs_check: boolean;
  label: string | null;
  reasons: string[];
}

export interface FaceCheck {
  status: "scheduled" | "done";
  note: string;
  updated_at: string;
}

export interface Report {
  session_id: string;
  /** 과제(QR)로 들어온 응시면 그 과제. 빠른 시연 응시는 null. */
  assignment_id: string | null;
  student_name: string;
  submission: Submission;
  created_at: string;
  completed_at: string;
  overall: VerdictCounts;
  reviewed_count: number;
  integrity: Integrity;
  face_check: FaceCheck | null;
  /** 응시 방식. 카메라가 없는 방식(voice_only·classroom)에는 사진 근거가 없다. */
  exam_mode: ExamMode;
  /** 어느 답변 시간에도 속하지 않는 관찰. */
  session_signals: Signal[];
  items: ReportItem[];
  disclaimer: string;
  /** 볼 수 있는 응시 영상이 있는지(이슈 #11). true일 때만 재생기를 연다. */
  recordings_available: boolean;
}

// ── 전체 녹화(이슈 #10·#11) ──
export type RecordingStatus = "recording" | "processing" | "ready" | "failed";
export type RecordingMarkerKind = "question" | "follow_up" | "tap" | "signal" | "complete";

/** 녹화 영상 하나. `status`가 `ready`일 때 재생한다. `url`은 `assetUrl`을 거쳐 쓴다. */
export interface RecordingItem {
  source: RecordingSource;
  status: RecordingStatus;
  mime: string;
  duration_ms: number | null;
  size_bytes: number;
  started_at: string;
  url: string;
}

/** 영상 위의 지점. `source_offset_ms[source]`가 그 영상에서의 위치(밀리초)다. `signal`은 `label`에 신호 문구, `detail`에 설명. */
export interface RecordingMarker {
  at_ms: number;
  source_offset_ms: Partial<Record<RecordingSource, number>>;
  kind: RecordingMarkerKind;
  question_id: string | null;
  turn_id: string | null;
  label: string;
  detail: string | null;
}

export interface SessionRecordings {
  session_id: string;
  mode: RecordingMode;
  consent_at: string | null;
  retention_until: string | null;
  items: RecordingItem[];
  markers: RecordingMarker[];
}

/** `POST …/recordings/consent`의 응답. */
export interface RecordingConsent {
  recording_consent_at: string;
}

/** 조각 하나를 받은 뒤의 응답. 다음에는 `next_seq`를 보낸다. */
export interface RecordingChunkResult {
  source: RecordingSource;
  next_seq: number;
  received_bytes: number;
}

/** `POST …/recordings/{source}/finish`의 응답. */
export interface RecordingFinishResult {
  source: RecordingSource;
  status: Extract<RecordingStatus, "processing" | "ready">;
}

export interface SessionListQuestion {
  id: string;
  order: number;
  topic: string;
  anchor_label: string;
  ai_verdict: Verdict | null;
  professor_verdict: Verdict | null;
  goal_index: number | null;
  lens: Lens | null;
}

/** 작은 종이 그림용 윤곽. 본문 글자 없이 덩어리 길이와 질문이 짚은 자리만 있다. */
export interface SheetThumb {
  page: number;
  aspect: number;
  thumb_url: string;
}

export interface PaperOutline {
  material: Material;
  /** 쪽 그림 제출물: 쪽마다 썸네일. 그 밖에는 빈 배열. */
  sheets: SheetThumb[];
  /** 글: 쪽마다 문단의 글자 수. 코드: 파일마다 줄의 길이. */
  pages: number[][];
  /** 코드만: 줄의 들여쓰기 칸 수. */
  indents: number[][];
  marks: Array<{ question_id: string; page: number; start: number; span: number; box: Box | null }>;
}

export interface SessionListItem {
  id: string;
  assignment_id: string | null;
  student_name: string;
  title: string;
  source_kind: SourceKind;
  status: SessionStatus;
  mode: AiMode;
  exam_mode: ExamMode;
  created_at: string;
  completed_at: string | null;
  progress: { done: number; total: number };
  verdict_counts: VerdictCounts | null;
  reviewed_count: number;
  needs_check: boolean | null;
  face_check_status: "scheduled" | "done" | null;
  questions: SessionListQuestion[];
  paper: PaperOutline;
}

export interface JudgmentResult {
  question_id: string;
  professor_verdict: Verdict | null;
  professor_verdict_label_ko: string | null;
  reviewed_count: number;
}

export interface EvidenceFrame {
  id: string;
  at_ms: number;
  url: string;
}

export interface EvidenceWindow {
  start_ms: number;
  end_ms: number;
  reason_codes: string[];
  reason_labels_ko: string[];
  frames: { screen: EvidenceFrame[]; webcam: EvidenceFrame[]; side: EvidenceFrame[] };
}

export type StartSource =
  | { kind: "sample"; sample_id: string }
  | { kind: "github"; url: string }
  | { kind: "pdf"; file: File };

export interface StartSessionInput {
  student_name: string;
  source: StartSource;
  mode: AiMode;
  scenario?: DemoScenario | null;
  exam_mode: ExamMode;
}

// ── 과제(반 전체) ──────────────────────────────────────

export interface AssignmentStats {
  students: number;
  completed: number;
  reviewed: number;
  needs_check: number;
  awaiting_review: number;
}

// ── 루브릭과 출제 틀(교수가 정한다) ─────────────────────

export interface CriterionLevels {
  understood: string;
  partial: string;
  not_explained: string;
}

export type BlueprintFocus = "any" | "table" | "figure" | "text" | "handwriting" | "code";

export interface Blueprint {
  /** 무엇을 물을지(교수 문장) */
  ask: string;
  lens: Lens | null;
  focus: BlueprintFocus;
  avoid: string;
  /** 있으면 모든 학생에게 이 문장 그대로. AI는 짚을 곳만 고른다. */
  fixed_question: string | null;
}

export interface Criterion {
  index?: number;
  title: string;
  levels: CriterionLevels;
  blueprint: Blueprint;
  /** 배점(1~100 정수, 백엔드 #23). 요청에서는 선택: 모든 기준에 없으면 서버가 100을 고르게 나눈다. 예전 서버 응답에는 없다. */
  weight?: number;
}

export type ReviewMode = "auto" | "review";

export interface ReviewItem {
  session_id: string;
  student_name: string;
  question_id: string;
  prompt: string;
  anchor: Anchor;
  lens: Lens | null;
  flags: string[];
  approved: boolean;
  evidence: string[];
  /** 교수가 이 질문을 고친 흔적. */
  edits: QuestionEdit[];
}

export interface ReviewGroup {
  criterion: number;
  title: string;
  ask: string;
  items: ReviewItem[];
}

export interface ReviewQueue {
  assignment_id: string;
  waiting: number;
  groups: ReviewGroup[];
}

export interface Assignment {
  id: string;
  course: string;
  title: string;
  instructions: string;
  goals: string[];
  exam_mode: ExamMode;
  mode: AiMode;
  created_at: string;
  sample_id: string | null;
  join_path: string;
  accepts: string[];
  stats: AssignmentStats;
  criteria: Criterion[];
  review_mode: ReviewMode;
  recording: RecordingSetting;
  /** 학생에게 결과 보내기 설정(백엔드 #25). 아직 주지 않는 서버면 없다. */
  results?: import("./results").AssignmentResults;
}

/**
 * 학생 참여 화면(`/a/{id}`)이 읽는 과제(`GET /api/assignments/{id}/public`, 교수 토큰 없이 열림).
 * 루브릭 기준·수준 문장·출제 틀·통계는 싣지 않는다. 질문 수는 `question_count`(= 루브릭 기준 수).
 * `recording`은 녹화 필드를 아직 주지 않는 서버면 어댑터가 기본값(근거 사진만)으로 채운다.
 */
export interface AssignmentPublic {
  id: string;
  course: string;
  title: string;
  instructions: string;
  exam_mode: ExamMode;
  mode: AiMode;
  accepts: string[];
  join_path: string;
  review_mode: ReviewMode;
  sample_id: string | null;
  question_count: number;
  recording: RecordingSetting;
}

export interface CreateAssignmentInput {
  course: string;
  title: string;
  instructions: string;
  goals?: string[];
  criteria?: Criterion[];
  review_mode?: ReviewMode;
  exam_mode: ExamMode;
  mode?: AiMode;
  /** 보내지 않으면 서버가 근거 사진만(`evidence`)으로 둔다. */
  recording?: RecordingSetting;
}

export type JoinSource = { kind: "file"; file: File } | { kind: "sample"; sample_id: string } | { kind: "github"; url: string };

export interface JoinInput {
  student_name: string;
  source: JoinSource;
  scenario?: DemoScenario | null;
}

export interface MapEntry {
  session_id: string;
  student_name: string;
  question_id: string;
  verdict: Verdict | "pending";
  by_professor: boolean;
  label: string;
  region_kind: RegionKind | null;
  page: number | null;
  box: Box | null;
}

export interface MapGoal {
  index: number;
  text: string;
  asked: number;
  counts: VerdictCounts & { pending: number };
  entries: MapEntry[];
}

export interface MapStudent {
  session_id: string;
  student_name: string;
  status: SessionStatus;
  needs_check: boolean;
  sheets: SheetThumb[];
  /** page는 코드 과제처럼 쪽이 없으면 null. */
  marks: Array<{ question_id: string; goal_index: number | null; page: number | null; box: Box | null; tone: Verdict | "pending" }>;
}

export interface ClassMap {
  assignment_id: string;
  goals: MapGoal[];
  students: MapStudent[];
}

// ── 교수 프로필 ────────────────────────────────────────

/** 교수 첫 화면 머리띠. 정하기 전에는 모두 빈 문자열이다. */
export interface ProfessorProfile {
  school: string;
  department: string;
  professor_name: string;
  semester: string;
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

