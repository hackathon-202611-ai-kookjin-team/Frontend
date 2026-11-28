import type { AudioRecorder, Recording } from "./ports";

const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return AUDIO_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

/** 마이크를 연다(답하기·말로 고치기). */
export async function openMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
}

/** 녹음 한 번 = MediaRecorder 하나 + 자기만의 버퍼. 이전 녹음의 조각이 섞이지 않는다. */
export class MediaRecorderAudioRecorder implements AudioRecorder {
  private current: { rec: MediaRecorder; chunks: Blob[]; startedAt: number } | null = null;

  constructor(private readonly stream: MediaStream) {}

  get isRecording() {
    return this.current?.rec.state === "recording";
  }

  start() {
    this.abort(); // 끝나지 않은 녹음이 있으면 버린다
    const mimeType = pickAudioMimeType();
    const rec = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    this.current = { rec, chunks, startedAt: performance.now() };
    rec.start(250);
  }

  stop(): Promise<Recording> {
    const cur = this.current;
    this.current = null;
    if (!cur || cur.rec.state === "inactive") return Promise.resolve({ blob: new Blob([]), durationSec: 0 });
    return new Promise((resolve) => {
      cur.rec.onstop = () => {
        const durationSec = (performance.now() - cur.startedAt) / 1000;
        resolve({ blob: new Blob(cur.chunks, { type: cur.rec.mimeType || "audio/webm" }), durationSec });
      };
      cur.rec.stop();
    });
  }

  abort() {
    const cur = this.current;
    this.current = null;
    if (cur && cur.rec.state !== "inactive") {
      cur.rec.ondataavailable = null;
      cur.rec.stop();
    }
  }
}
