/**
 * 말로 고치기 패널 (이슈 #17).
 * SheetPage가 선택된 문장 목록과 함께 렌더링한다.
 * 선택 → 녹음 → 전/후 비교 → 반영/다시 말하기/취소
 */
import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApi, useServices } from "@/services/ServicesContext";
import { ApiError } from "@/services/api/ExplainApi";
import { handoverErrorMessage } from "@/domain/handoverErrors";
import { openMicrophone, MediaRecorderAudioRecorder } from "@/services/media/browserMedia";
import type { HandoverSentence, HandoverVoiceEditProposal } from "@/domain/types";
import s from "./voiceEdit.module.css";

type PanelState =
  | { kind: "idle" }
  | { kind: "recording"; stream: MediaStream; recorder: MediaRecorderAudioRecorder }
  | { kind: "proposing" }
  | { kind: "proposal"; proposal: HandoverVoiceEditProposal }
  | { kind: "applying" }
  | { kind: "done"; updatedIds: string[] }
  | { kind: "error"; msg: string; retryable: boolean };

interface Props {
  handoverId: string;
  selectedSentences: HandoverSentence[];
  onApplied: (updatedIds: string[]) => void;
  onCancel: () => void;
  disabled?: boolean;
}

export function VoiceEditPanel({ handoverId, selectedSentences, onApplied, onCancel, disabled }: Props) {
  const api = useApi();
  const services = useServices();
  const qc = useQueryClient();
  const [state, setState] = useState<PanelState>({ kind: "idle" });
  const [deviceText, setDeviceText] = useState("");
  const transcriberRef = useRef<ReturnType<typeof services.createTranscriber> | null>(null);
  const proposalRef = useRef<HandoverVoiceEditProposal | null>(null);

  const sentenceIds = selectedSentences.map((s) => s.id);

  const startRecording = async () => {
    setDeviceText("");
    try {
      const stream = await openMicrophone();
      const recorder = new MediaRecorderAudioRecorder(stream);
      recorder.start();
      setState({ kind: "recording", stream, recorder });
      const t = services.createTranscriber();
      if (t.supported) {
        transcriberRef.current = t;
        t.start((text) => setDeviceText(text));
      }
    } catch (e) {
      setState({ kind: "error", msg: handoverErrorMessage(e), retryable: true });
    }
  };

  const stopAndPropose = async () => {
    if (state.kind !== "recording") return;
    transcriberRef.current?.stop();
    transcriberRef.current = null;
    const { blob, durationSec } = await state.recorder.stop();
    state.stream.getTracks().forEach((t) => t.stop());
    setState({ kind: "proposing" });
    try {
      const proposal = await api.proposeHandoverVoiceEdit(handoverId, sentenceIds, {
        audio: blob,
        duration_sec: durationSec,
        device_transcript: deviceText || undefined,
      });
      proposalRef.current = proposal;
      setState({ kind: "proposal", proposal });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : null;
      let msg = handoverErrorMessage(e);
      let retryable = false;
      if (code === "TRANSCRIPTION_FAILED" || code === "EMPTY_ANSWER") {
        retryable = true;
      } else if (code === "PROPOSAL_STALE" || code === "PROPOSAL_NOT_FOUND") {
        msg = handoverErrorMessage(e);
      } else if (code === "MOVED_READ_ONLY") {
        msg = handoverErrorMessage(e);
      }
      setState({ kind: "error", msg, retryable });
    }
  };

  const applyProposal = useCallback(async () => {
    const proposal = proposalRef.current;
    if (!proposal) return;
    setState({ kind: "applying" });
    try {
      const result = await api.applyHandoverVoiceEdit(handoverId, proposal.proposal_id);
      await qc.invalidateQueries({ queryKey: ["handover", handoverId, "sheet"] });
      const updatedIds = result.sentences.map((s) => s.id);
      setState({ kind: "done", updatedIds });
      onApplied(updatedIds);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : null;
      let msg = handoverErrorMessage(e);
      if (code === "PROPOSAL_STALE" || code === "PROPOSAL_NOT_FOUND") msg = handoverErrorMessage(e);
      else if (code === "MOVED_READ_ONLY") msg = handoverErrorMessage(e);
      setState({ kind: "error", msg, retryable: false });
    }
  }, [api, handoverId, qc, onApplied]);

  const discardAndCancel = useCallback(async () => {
    const proposal = proposalRef.current;
    if (proposal) {
      try { await api.discardHandoverVoiceEdit(handoverId, proposal.proposal_id); }
      catch { /* 404 등은 무시 */ }
      proposalRef.current = null;
    }
    if (state.kind === "recording") {
      transcriberRef.current?.stop();
      state.recorder.abort();
      state.stream.getTracks().forEach((t) => t.stop());
    }
    onCancel();
  }, [api, handoverId, state, onCancel]);

  const retryRecording = async () => {
    proposalRef.current = null;
    await startRecording();
  };

  if (disabled) return null;

  /* ── idle ── */
  if (state.kind === "idle") {
    return (
      <div className={s.inlineBar}>
        <span className={s.selInfo}>문장 {selectedSentences.length}개 선택됨</span>
        <div className={s.barActions}>
          <button className={s.btnRecord} type="button" onClick={() => void startRecording()}>
            🎤 말로 고치기
          </button>
          <button className={s.btnCancel} type="button" onClick={() => void discardAndCancel()}>취소</button>
        </div>
      </div>
    );
  }

  /* ── recording ── */
  if (state.kind === "recording") {
    return (
      <div className={s.inlineBar}>
        <span className={s.recordingDot} aria-hidden />
        <span className={s.selInfo}>녹음 중… 말이 끝나면 멈추기를 눌러 주세요.</span>
        <button className={s.btnStop} type="button" onClick={() => void stopAndPropose()}>멈추기</button>
      </div>
    );
  }

  /* ── proposing ── */
  if (state.kind === "proposing") {
    return (
      <div className={s.inlineBar}>
        <span className={s.selInfo}>고치는 중…</span>
      </div>
    );
  }

  /* ── applying ── */
  if (state.kind === "applying") {
    return (
      <div className={s.inlineBar}>
        <span className={s.selInfo}>반영 중…</span>
      </div>
    );
  }

  /* ── error ── */
  if (state.kind === "error") {
    return (
      <div className={s.panel}>
        <p className={s.errorMsg}>{state.msg}</p>
        <div className={s.panelActions}>
          {state.retryable && (
            <button className={s.btnRecord} type="button" onClick={() => void retryRecording()}>다시 말하기</button>
          )}
          <button className={s.btnCancel} type="button" onClick={() => void discardAndCancel()}>취소</button>
        </div>
      </div>
    );
  }

  /* ── proposal ── */
  if (state.kind === "proposal") {
    const { proposal } = state;
    const isFallback = proposal.fallback &&
      proposal.before.length === proposal.after.length &&
      proposal.before.every((b, i) => b.text === proposal.after[i]?.text);
    const isDelete = proposal.after.length === 0;

    if (isFallback) {
      return (
        <div className={s.panel}>
          <p className={s.instruction}>{proposal.instruction}</p>
          <p className={s.fallbackMsg}>AI가 고치지 못했어요. 다시 말하거나 직접 고쳐 주세요.</p>
          <div className={s.panelActions}>
            <button className={s.btnRecord} type="button" onClick={() => void retryRecording()}>다시 말하기</button>
            <button className={s.btnCancel} type="button" onClick={() => void discardAndCancel()}>취소</button>
          </div>
        </div>
      );
    }

    return (
      <div className={s.panel}>
        {proposal.instruction && (
          <p className={s.instruction}>"{proposal.instruction}"</p>
        )}
        <div className={s.compareBlock}>
          <div className={s.compareSection}>
            <span className={s.compareLabel}>고치기 전</span>
            {proposal.before.map((draft) => (
              <p key={draft.id} className={s.beforeText}>{draft.text}</p>
            ))}
          </div>
          <div className={s.compareSection}>
            <span className={s.compareLabel}>고친 뒤</span>
            {isDelete ? (
              <p className={s.deleteNote}>선택한 문장을 지워요</p>
            ) : (
              proposal.after.map((draft, i) => (
                <p key={i} className={s.afterText}>{draft.text}</p>
              ))
            )}
          </div>
        </div>
        <div className={s.panelActions}>
          <button className={s.btnApply} type="button" onClick={() => void applyProposal()}>반영</button>
          <button className={s.btnRetry} type="button" onClick={() => void retryRecording()}>다시 말하기</button>
          <button className={s.btnCancel} type="button" onClick={() => void discardAndCancel()}>취소</button>
        </div>
      </div>
    );
  }

  return null;
}
