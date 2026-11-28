// 넘겨줘 토큰(API.md §8-1)을 이 기기에 보관한다. 로그인이 없어서 인수인계를 만든 응답에만 토큰 두 개가 실리고,
// 화면이 받아서 인수인계 id·역할별로 보관한다. 요청은 `X-Handover-Token` 헤더, `<img>`·`<audio>`는 `?token=`으로 싣는다.
// 브라우저 저장소를 쓸 수 없는 환경(사생활 보호 창 등)에서도 이 탭이 열려 있는 동안은 메모리에 두고 쓴다.

export type HandoverRole = "owner" | "successor";

const PREFIX = "seolmyeong.handoverToken";
const memory = new Map<string, string>();

const keyOf = (id: string, role: HandoverRole) => `${PREFIX}.${role}.${id}`;

/** 토큰 하나를 보관한다. 빈 값은 무시한다. */
export function saveHandoverToken(id: string, role: HandoverRole, token: string): void {
  const value = token.trim();
  if (!id || !value) return;
  const key = keyOf(id, role);
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // 메모리에 둔 값으로 이어 간다.
  }
}

/** 인수인계를 만든 응답(`POST /api/handovers`, 시연 시드)의 토큰을 보관한다. null인 토큰은 건너뛴다. */
export function saveHandoverTokens(h: { id: string; owner_token: string | null; successor_token: string | null }): void {
  if (h.owner_token) saveHandoverToken(h.id, "owner", h.owner_token);
  if (h.successor_token) saveHandoverToken(h.id, "successor", h.successor_token);
}

/** 보관한 토큰. 없으면 null. */
export function loadHandoverToken(id: string, role: HandoverRole): string | null {
  const key = keyOf(id, role);
  try {
    const value = localStorage.getItem(key)?.trim();
    if (value) return value;
  } catch {
    // 아래 메모리 값을 본다.
  }
  return memory.get(key) ?? null;
}

/** 요청 헤더에 `X-Handover-Token`을 싣는다. 다른 헤더는 그대로 둔다. 토큰이 없으면 요청을 그대로 둔다. */
export function withHandoverToken(init: RequestInit, token: string | null): RequestInit {
  if (!token) return init;
  const headers = new Headers(init.headers);
  headers.set("X-Handover-Token", token);
  return { ...init, headers };
}

/** 헤더를 실을 수 없는 주소(`<img>`·`<audio>`의 `src`)에 `?token=`을 붙인다. 이미 있는 쿼리(`?v=`·`?w=`)와 `#` 뒤는 지킨다. */
export function withHandoverTokenQuery(url: string, token: string | null): string {
  if (!token || /[?&]token=/.test(url)) return url;
  const [base, hash = ""] = url.split("#", 2) as [string, string?];
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}token=${encodeURIComponent(token)}${hash ? `#${hash}` : ""}`;
}

/** 테스트 전용: 메모리에 둔 토큰을 비운다. */
export function clearHandoverTokenMemory(): void {
  memory.clear();
}
