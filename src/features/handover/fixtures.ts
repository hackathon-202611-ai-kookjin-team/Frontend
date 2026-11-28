import type { HandoverDocument } from "./types";

export const FAKE_DOCUMENT: HandoverDocument = {
  handover_id: "hX3k9Qa2",
  today: "2026-11-28",
  progress: 13,
  approved_at: null,
  approval_notes: { gaps: 4, raw_sentences: 0, pii_check_sentences: 0, audio_pii_notice: true },
  tasks: [
    {
      task_id: "t1",
      name: "위반건축물 민원 접수·이관",
      progress: 40,
      sections: {
        procedure: [],
        exceptions: [
          {
            id: "s31",
            text: "도로를 점용한 위반건축물 민원은 건축과가 아니라 건설과로 이관한다.",
            basis: [{ answer_id: "a19", question_id: "q7", turn_id: "q7-t1", quote: "도로를 점용한 경우는 건설과로 넘겨요", start_ms: 2100, end_ms: 5400 }],
            edited: false, original_text: null,
            raw: false, masked: false, pii_check: false,
            changed_after_approval: false,
            added_on: "2026-11-28", is_new_today: true,
          },
          {
            id: "s32",
            text: "건축 허가 없이 증축한 경우 현장 확인 후 이행강제금 부과 절차를 먼저 안내한다.",
            basis: [{ answer_id: "a20", question_id: "q8", turn_id: "q8-t1", quote: "현장 확인 먼저 하고 이행강제금 얘기를 해요", start_ms: 1200, end_ms: 4800 }],
            edited: true, original_text: "현장 확인 후 이행강제금을 부과한다.",
            raw: false, masked: false, pii_check: false,
            changed_after_approval: false,
            added_on: "2026-11-27", is_new_today: false,
          },
          {
            id: "s33",
            text: "010-****-**** 번호로 신고된 민원은 담당자를 먼저 확인해야 한다.",
            basis: [{ answer_id: "a21", question_id: "q9", turn_id: "q9-t1", quote: "그 번호로 오면 담당자 확인부터요", start_ms: 500, end_ms: 3000 }],
            edited: false, original_text: null,
            raw: false, masked: true, pii_check: false,
            changed_after_approval: false,
            added_on: "2026-11-27", is_new_today: false,
          },
        ],
        people: [
          {
            id: "s41",
            text: "이관 여부가 애매한 민원은 건설과 도로관리팀과 먼저 협의한다.",
            basis: [{ answer_id: "a22", question_id: "q10", turn_id: "q10-t1", quote: "건설과 도로관리팀이랑 먼저 얘기해요", start_ms: 800, end_ms: 3200 }],
            edited: false, original_text: null,
            raw: true, masked: false, pii_check: false,
            changed_after_approval: false,
            added_on: "2026-11-27", is_new_today: false,
          },
        ],
        schedule: [],
        mistakes: [],
      },
      gaps: ["procedure", "schedule", "mistakes"],
    },
    {
      task_id: "t2",
      name: "이행강제금 부과",
      progress: 0,
      sections: { procedure: [], exceptions: [], people: [], schedule: [], mistakes: [] },
      gaps: ["procedure", "exceptions", "people", "schedule", "mistakes"],
    },
  ],
};
