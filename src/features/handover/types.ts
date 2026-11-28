export interface HandoverBasis {
  answer_id: string;
  question_id: string;
  turn_id: string;
  quote: string;
  start_ms: number | null;
  end_ms: number | null;
}

export interface HandoverSentence {
  id: string;
  text: string;
  basis: HandoverBasis[];
  edited: boolean;
  original_text: string | null;
  raw: boolean;
  masked: boolean;
  pii_check: boolean;
  changed_after_approval: boolean;
  added_on: string;
  is_new_today: boolean;
}

export type SectionKey = "procedure" | "exceptions" | "people" | "schedule" | "mistakes";

export const SECTION_LABEL: Record<SectionKey, string> = {
  procedure: "절차",
  exceptions: "예외와 판단 기준",
  people: "협의할 사람",
  schedule: "연간 일정",
  mistakes: "자주 하는 실수",
};

export interface HandoverTaskSections {
  procedure: HandoverSentence[];
  exceptions: HandoverSentence[];
  people: HandoverSentence[];
  schedule: HandoverSentence[];
  mistakes: HandoverSentence[];
}

export interface HandoverTask {
  task_id: string;
  name: string;
  progress: number;
  sections: HandoverTaskSections;
  gaps: SectionKey[];
}

export interface ApprovalNotes {
  gaps: number;
  raw_sentences: number;
  pii_check_sentences: number;
  audio_pii_notice: boolean;
}

export interface HandoverDocument {
  handover_id: string;
  today: string;
  progress: number;
  approved_at: string | null;
  approval_notes: ApprovalNotes;
  tasks: HandoverTask[];
}
