# 넘겨줘 — 프론트엔드 지침 (AGENTS.md는 CLAUDE.md와 같은 내용이다. 고칠 때는 CLAUDE.md를 고치고 복사한다)

> 원본: [docs/CLAUDE.md](https://github.com/hackathon-202611-ai-kookjin-team/docs/blob/main/CLAUDE.md) — 바꾸려면 원본부터 고치고 두 코드 저장소(Backend·Frontend)의 `CLAUDE.md`·`AGENTS.md`에 같은 날 반영

## 바꾸지 않는 원칙
무엇을 만드는지는 [docs의 기획서](https://github.com/hackathon-202611-ai-kookjin-team/docs/blob/main/design/넘겨줘_기획서.md)가 기준이다.

1. **AI는 질문만 잘한다.** 전임자가 말하지 않은 노하우는 만들지 않는다. 화면 문구: "AI는 질문만 합니다. 노하우는 전임자의 것입니다."
2. **모든 문장은 실제 답과 연결된다.** 인수인계서의 문장마다 근거가 된 답(답 ID·녹음 위치)을 붙인다. 전임자가 고친 문장은 "전임자 수정"으로 표시하고 원래 답과의 연결을 유지한다.
3. **사실 확인은 코드가 한다.** AI는 물을 자리를 찾고 답을 정리만 한다. 문장·질문에 나오는 숫자·부서명·사람·날짜는 근거 답이나 올린 문서에 실제로 있어야 하고, 없으면 버리고 다시 만든다. 검사를 끄거나 우회하지 않는다.
4. **승인은 전임자가 한다.** 인수인계서는 전임자가 확인하고 승인해야 후임자에게 넘어간다. 빈 업무·항목은 숨기지 않고 경고한다.
5. **모르면 넘긴다.** 후임자 질문에 근거 문장이 없으면 답을 지어내지 않고 "전임자에게 물어보기"로 넘긴다.
6. **질문은 문서의 한 곳을 짚는다.** 모든 질문은 문서의 특정 문장을 근거로 갖고, 화면이 그 문장을 짚어 보여 준다(쪽·줄 번호로 말하지 않는다). 업무마다 예외·사람·일정·실수·실무 다섯 유형을 골고루 묻고, 지엽적인 트집은 잡지 않는다.
7. **검사가 아니라 인터뷰.** 말투는 받아서 묻는다("그런 예외도 있었군요, 그때는…"). 꼬리질문은 방금 한 말을 인용해 질문당 최대 2회, 답이 "없어요"면 더 묻지 않는다.
8. **일을 늘리지 않는다.** 원래 써야 하는 인수인계서를 짧게 만드는 서비스다. 기획서 4장의 "오늘" 범위를 먼저 끝낸다. 새 기능·새 화면·새 모드는 **팀장이 승인하면** 넣을 수 있다. 대회 중에는 05:00 코드 멈춤 전까지, 시연 흐름(P0: 시연 모드·다음 날로 넘기기 포함)을 깨지 않는 선에서만.

아래는 이 저장소(프론트엔드)에만 해당하는 규칙이다. API는 [Backend](https://github.com/hackathon-202611-ai-kookjin-team/Backend).

## 구조
- React 19, TypeScript(strict, `noUncheckedIndexedAccess`), Vite, react-router, @tanstack/react-query, vitest. 별칭 `@/` = `src/`.
- `src/app/App.tsx` — 경로 표. `/`는 `/handover`로 보내고, 넘겨줘 경로(`/handover`, `/handover/new`, `/handover/:handoverId`, `…/document`, `…/successor`)와 없는 주소만 있다.
- `src/domain/types.ts` — 백엔드 응답 모양 그대로(Backend의 `API.md` §8이 기준). 화면 전용 계산은 `src/domain/*.ts` 순수 함수 + 테스트(예: `handoverErrors.ts` = 오류 코드 → 화면 문구 한 문장).
- `src/services/api/` — `ExplainApi`(포트, 넘겨줘 `HandoverApi`) + `HttpExplainApi`(어댑터). 화면은 fetch를 직접 쓰지 않는다. 전임자·후임자 토큰은 `handoverToken.ts`가 이 기기에 보관하고 요청마다 `X-Handover-Token`(그림·소리·내려받기 주소는 `?token=`)으로 싣는다. `ExplainApi`·`HttpExplainApi` 이름과 토큰 저장 키(`seolmyeong.handoverToken.*`)는 예전 이름 그대로 둔다(바꾸면 열린 작업과 시연 기기에 보관한 토큰이 깨진다).
- `src/services/media/`(마이크·답 녹음), `src/services/speech/`(기기 받아쓰기) — 포트 + 브라우저 어댑터. 조립은 `ServicesContext.tsx` 한 곳.
- `src/features/handover/` — 넘겨줘 화면. `routes.tsx`가 경로마다 그린다: 첫 화면(`HandoverHomePage`), `setup`(시작 설정), `today`(오늘의 질문), `sheet`(자라는 인수인계서·말로 고치기·승인), `successor`(후임자). 여러 화면이 함께 쓰는 것: `AnchorHighlight`(문서의 짚은 곳), `OwnerNav`, `DemoNextDay`, `HwpxDownloadButton`.
- `src/shared/ui` — 공용 컴포넌트(버튼·입력 칸·윗줄·불러오는 중·오류 화면), 로고·쫑이·아이콘. `src/shared/lib` — 작은 도우미.

## 화면 원칙
- **휴대폰 먼저**: 390px 폭에서 먼저 맞추고 PC(1440)에서도 깨지지 않게 한다.
- **문서의 한 곳을 짚는다**: 질문은 올린 문서의 쪽 그림 위 상자와 인용(`AnchorHighlight`)으로 보여 준다. 서버가 위치(`box`)를 못 찾으면 상자 없이 쪽 그림과 인용만 보여 준다.
- **쫑이**(면접관 캐릭터, `shared/ui/Zzong.tsx`)와 로고(`shared/ui/Logo.tsx`): 상태를 보여 주는 용도.
- **토큰**: 색·글꼴·모양은 `shared/styles/global.css` 한 곳에 모은다(표시 색은 `data-tone`). 새 디자인(글꼴·색 토큰·로고)으로 바꿀 수 있지만, 화면 코드에 색·글꼴 값을 직접 쓰지 않고 토큰을 거친다. 디자인 교체는 한 번에 하나만(두 사람이 따로 바꾸지 않는다).
- 색은 글자·모양과 함께. 키보드 포커스, 움직임 줄이기 설정을 지킨다.
- 빈 화면·불러오는 중·오류는 무엇이 일어났고 무엇을 하면 되는지 한 문장 + 한 가지 행동.

## 작업 규칙
- **커밋**: `<type>: <한국어 제목>` + 빈 줄 + 본문(무엇을·왜, `-` 목록). 타입은 `feat` `fix` `refactor` `docs` `test` `chore` `perf` `style`. 이모지(gitmoji)는 붙이지 않는다. 한 커밋 = 한 가지 변경. AI 도구 흔적(Co-Authored-By, "Generated with" 등)을 남기지 않는다.
- **브랜치**: `feat/<영역>-<내용>`, `fix/...`. main에 직접 푸시하지 않고 PR로 합친다. 검사가 통과하면 **기다리지 말고 본인이 바로 합친다**(작게 자주). 합치기 전에 `git pull --rebase origin main`. 이미 올라간 커밋은 덮어쓰지 않고(강제 푸시 금지) 새 커밋으로 고친다.
- **API 바꾸기는 한 사람이 끝까지**: API·데이터 모양을 바꾸는 사람이 Backend `API.md` → 백엔드 코드 → 프론트 `src/domain/types.ts`까지 **한 번에** 고친다(두 저장소 PR을 서로 링크). 백엔드 응답 필드 이름이 기준. 바꿨으면 팀 채팅에 한 줄 알린다.
- **누구나 어느 저장소든 고친다**: 해커톤 동안 역할은 "주로 맡는 일"이지 경계가 아니다. 프론트·백엔드·문서 어디든 필요한 것은 이슈로 미루지 말고 직접 고친다. 공통 파일(`API.md`·`app/api/schemas*.py`·라우터 등록·`src/domain/types.ts`·`global.css`)도 바꾸는 사람이 고친다. 같은 파일을 여러 명이 고칠 수 있으니 자주 pull하고 작게 합친다. 직접 못 할 때만 그 저장소에 이슈를 남긴다(양식: `.github`의 "다른 영역에 요청"). AI 도구로 작업할 때도 시작 전에 열린 이슈를 먼저 읽는다.
- **범위**: 시킨 일만 한다. 하는 김에 하는 정리·리팩터링은 하지 않는다. 원칙·문구·API 모양·돈이 드는 일·패키지·이 지침과 하네스를 바꾸는 일은 사용자에게 먼저 묻는다.
- **하네스**: 위 규칙 가운데 기계로 막을 수 있는 것은 `.claude/settings.json`의 훅(`.claude/hooks/`)과 깃 훅(`.githooks/`)이 막거나 사용자에게 묻는다. 훅이 막으면 돌아가는 길을 찾지 말고 이유를 사용자에게 말한다. 훅을 고친 뒤에는 `node .claude/hooks/guard.selftest.mjs`.
- **검사**: `pnpm typecheck && pnpm test --run && pnpm build`. 화면을 바꿨으면 PC(1440)와 휴대폰(390) 화면을 직접 본다. 모두 통과해야 올린다.
- 기획서(`design/넘겨줘_기획서.md`)와 역할 분담(`역할_분담.md`)은 [docs](https://github.com/hackathon-202611-ai-kookjin-team/docs)에 있다.
- **문구**: 해요체, 짧게, 사용자가 이해하는 말로("세션" 대신 "응시"). 판정 색은 항상 글자·모양과 함께.
