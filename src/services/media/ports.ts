/** 화면 코드가 의존하는 미디어 포트들. 실제 브라우저 API는 어댑터에만 있다(DIP). */

export interface Recording {
  blob: Blob;
  durationSec: number;
}

/** 이미 허락받은 마이크 스트림으로 한 턴을 녹음한다. */
export interface AudioRecorder {
  start(): void;
  stop(): Promise<Recording>;
  /** 결과 없이 버린다(화면을 벗어났거나 개발 모드에서 효과가 다시 실행될 때). */
  abort(): void;
  readonly isRecording: boolean;
}
