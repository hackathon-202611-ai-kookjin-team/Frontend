/** 말 받아쓰기 포트. 화면은 이 인터페이스만 알고, 브라우저 API는 어댑터에만 있다. */

/** 말하는 대로 글자로 바꿔 준다. onText에는 start() 이후 지금까지의 말 전체가 온다. */
export interface LiveTranscriber {
  readonly supported: boolean;
  start(onText: (text: string) => void): void;
  stop(): void;
}

type Result = ArrayLike<{ transcript: string }> & { isFinal: boolean };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};

function recognitionCtor(): (new () => Recognition) | null {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => Recognition) | null;
}

/** 브라우저 음성 인식(크롬). 키가 필요 없고 지연이 짧다. 정확도는 서버 받아쓰기보다 낮다. */
export class WebSpeechTranscriber implements LiveTranscriber {
  private rec: Recognition | null = null;
  private running = false;
  readonly supported = recognitionCtor() !== null;

  start(onText: (text: string) => void) {
    this.stop();
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    let settled = ""; // 다시 켜지기 전까지 확정된 말
    const rec = new Ctor();
    rec.lang = "ko-KR";
    rec.continuous = true;
    rec.interimResults = true;
    let current = "";
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i]?.[0]?.transcript ?? "";
      current = text;
      onText(`${settled} ${text}`.trim());
    };
    // 크롬은 몇 초 조용하면 스스로 끝난다. 멈추라고 하기 전까지 이어 붙여 다시 켠다.
    rec.onend = () => {
      if (!this.running || this.rec !== rec) return;
      settled = `${settled} ${current}`.trim();
      current = "";
      try {
        rec.start();
      } catch {
        /* 이미 켜져 있으면 무시 */
      }
    };
    rec.onerror = () => undefined;
    this.rec = rec;
    this.running = true;
    try {
      rec.start();
    } catch {
      this.running = false;
    }
  }

  stop() {
    this.running = false;
    const rec = this.rec;
    this.rec = null;
    if (!rec) return;
    rec.onresult = null;
    try {
      rec.stop();
    } catch {
      /* 무시 */
    }
  }
}
