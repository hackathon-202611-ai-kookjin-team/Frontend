import { createContext, useContext, type ReactNode } from "react";
import type { ExplainApi } from "./api/ExplainApi";
import { HttpExplainApi } from "./api/HttpExplainApi";
import { WebSpeechTranscriber, type LiveTranscriber } from "./speech/liveSpeech";

/** 조립 루트. 화면은 이 인터페이스만 알고, 구체 구현은 여기서 한 번만 고른다. */
export interface Services {
  api: ExplainApi;
  /** 답하는 동안 말을 글자로 보여 준다(기기 받아쓰기). */
  createTranscriber(): LiveTranscriber;
}

export function createBrowserServices(): Services {
  return {
    api: new HttpExplainApi(import.meta.env.VITE_API_BASE ?? ""),
    createTranscriber: () => new WebSpeechTranscriber(),
  };
}

const Ctx = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <Ctx.Provider value={services}>{children}</Ctx.Provider>;
}

export function useServices(): Services {
  const s = useContext(Ctx);
  if (!s) throw new Error("ServicesProvider 밖에서 useServices를 호출했습니다");
  return s;
}

export function useApi() {
  return useServices().api;
}
