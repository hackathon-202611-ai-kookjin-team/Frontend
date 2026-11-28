import { useState, useRef } from "react";
import type { HandoverSentence } from "./types";
import s from "./handover.module.css";

interface Props {
  sentence: HandoverSentence;
  handoverId?: string;
  ownerToken?: string | null;
  /** 편집 가능 여부 (전임자 화면: true, 후임자 화면: false) */
  editable?: boolean;
  onEdit?: (id: string, text: string) => Promise<void>;
  /** 근거 패널을 오른쪽 사이드바에 띄울 때 콜백 (웹 레이아웃) */
  onShowBasis?: (sentence: HandoverSentence) => void;
}

export function SentenceRow({ sentence, handoverId, ownerToken, editable = false, onEdit, onShowBasis }: Props) {
  const [basisOpen, setBasisOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(sentence.text);
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const audioUrl = (answerId: string) =>
    handoverId
      ? `/api/handovers/${handoverId}/answers/${answerId}/audio${ownerToken ? `?token=${ownerToken}` : ""}`
      : null;

  const handleEditStart = () => {
    setEditText(sentence.text);
    setEditing(true);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleEditSave = async () => {
    if (!onEdit) return;
    setSaving(true);
    try {
      await onEdit(sentence.id, editText.trim());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleBasisClick = () => {
    if (onShowBasis) {
      onShowBasis(sentence);
    } else {
      setBasisOpen((v) => !v);
    }
  };

  return (
    <div className={s.sentenceRow}>
      <div className={s.sentenceTop}>
        {editing ? (
          <textarea
            ref={textareaRef}
            className={s.sentenceTextEditing}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />
        ) : (
          <span className={s.sentenceText}>{sentence.text}</span>
        )}

        {!editing && editable && (
          <button className={s.editBtn} onClick={handleEditStart} aria-label="문장 고치기">
            고치기
          </button>
        )}
      </div>

      {/* 뱃지 */}
      <div className={s.badges}>
        {sentence.is_new_today && <span className={s.badge + " " + s.badgeNew}>오늘 추가</span>}
        {sentence.edited && <span className={s.badge + " " + s.badgeEdited}>전임자 수정</span>}
        {sentence.raw && <span className={s.badge + " " + s.badgeRaw}>정리 안 됨</span>}
        {sentence.masked && <span className={s.badge + " " + s.badgeMasked}>개인정보 가림</span>}
        {sentence.pii_check && <span className={s.badge + " " + s.badgeMasked}>이름 확인 필요</span>}
        {sentence.changed_after_approval && <span className={s.badge + " " + s.badgeChanged}>승인 후 바뀜</span>}
      </div>

      {/* 근거 보기 버튼 */}
      {sentence.basis.length > 0 && !onShowBasis && (
        <button className={s.basisToggle} onClick={handleBasisClick} type="button">
          {basisOpen ? "근거 접기" : `근거 보기 (${sentence.basis.length})`}
        </button>
      )}
      {sentence.basis.length > 0 && onShowBasis && (
        <button className={s.basisToggle} onClick={handleBasisClick} type="button">
          근거 보기
        </button>
      )}

      {/* 근거 패널 (인라인, 웹 사이드바 없을 때) */}
      {basisOpen && (
        <div className={s.basisPanel}>
          {sentence.basis.map((b, i) => (
            <div key={b.answer_id + i}>
              <p className={s.basisQuote}>{b.quote}</p>
              <AudioPlayButton url={audioUrl(b.answer_id)} label="전임자 녹음 듣기" />
            </div>
          ))}
        </div>
      )}

      {/* 편집 액션 버튼 */}
      {editing && (
        <div className={s.editActions}>
          <button className={s.editBtn} onClick={() => setEditing(false)} type="button">
            취소
          </button>
          <button
            className={s.editBtn}
            onClick={handleEditSave}
            disabled={saving || editText.trim() === sentence.text}
            type="button"
          >
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      )}
    </div>
  );
}

function AudioPlayButton({ url, label }: { url: string | null; label: string }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  if (!url) {
    return (
      <button className={s.audioBtn} disabled type="button">
        🎵 타자로 쓴 답이에요
      </button>
    );
  }

  const toggle = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(url);
      audioRef.current.onended = () => setPlaying(false);
    }
    if (playing) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
    } else {
      void audioRef.current.play();
      setPlaying(true);
    }
  };

  return (
    <button className={s.audioBtn} onClick={toggle} type="button" aria-label={label}>
      {playing ? "⏹ 멈추기" : "▶ " + label}
    </button>
  );
}
