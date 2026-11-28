# 넘겨줘 — 프론트엔드 (Frontend)

자리를 옮기는 공무원에게 AI가 발령일까지 매일 몇 개씩 업무 문서를 짚어 묻고, 말로 답한 노하우를 후임자용 인수인계서로 만드는 서비스 **넘겨줘**의 전임자·후임자 화면입니다. 휴대폰 화면을 먼저 생각하고 만듭니다.

- 공통 지침·기획서·SPEC: [docs](https://github.com/hackathon-202611-ai-kookjin-team/docs)
- API 서버: [Backend](https://github.com/hackathon-202611-ai-kookjin-team/Backend) (API 계약은 그쪽 `API.md` §8이 기준)
- 작업 규칙: [`CLAUDE.md`](./CLAUDE.md)

## 실행

두 저장소를 같은 폴더에 나란히 받고, 백엔드를 먼저 띄웁니다.

```bash
git clone https://github.com/hackathon-202611-ai-kookjin-team/Backend.git
git clone https://github.com/hackathon-202611-ai-kookjin-team/Frontend.git

cd Backend
cp .env.example .env
uv sync
uv run uvicorn app.main:app --port 8000 --reload --reload-dir app
```

```bash
cd Frontend
corepack enable pnpm   # 처음 한 번. package.json의 packageManager(pnpm@10.18.3)를 그대로 쓴다
pnpm install
pnpm dev --port 5173
```

http://localhost:5173 을 열면 넘겨줘 첫 화면(`/handover`)으로 갑니다. "시연 시작하기"를 누르면 시연용 인수인계가 만들어집니다. `/api`는 `http://127.0.0.1:8000`으로 프록시합니다.

공유 백엔드에 붙으려면 `.env.local`에 `VITE_PROXY_TARGET=https://kimjunseong04.tail6f4863.ts.net`을 적고 `pnpm dev`를 다시 켜요(테일스케일에 연결돼 있어야 해요). 예시는 `.env.example`에 있어요.

휴대폰으로 열 때는 마이크가 보안 출처(https 또는 localhost)에서만 켜지므로 https 주소(예: Tailscale `*.ts.net`, `cloudflared tunnel --url http://localhost:5173`)로 엽니다.

## 화면(경로)

| 경로 | 누가 | 화면 |
| --- | --- | --- |
| `/` | | `/handover`로 보낸다 |
| `/handover` | | 첫 화면(시연 시작·이전 시연) |
| `/handover/new` | 전임자 | 시작 설정(문서 올리기·업무 확인·하루 질문 수) |
| `/handover/:handoverId` | 전임자 | 오늘의 질문(문서를 짚어 묻고 말로 답하기) |
| `/handover/:handoverId/document` | 전임자 | 자라는 인수인계서(직접·말로 고치기, 승인, 한글 내려받기) |
| `/handover/:handoverId/successor?token=…` | 후임자 | 받은 링크로 인수인계서 보기·묻기 |

전임자·후임자 토큰은 인수인계를 만든 응답과 후임자 링크에서 받아 이 기기에 보관합니다(`src/services/api/handoverToken.ts`).

## 검사

```bash
pnpm typecheck && pnpm test --run && pnpm build
```

화면을 바꿨으면 휴대폰(390)과 PC(1440) 폭에서 직접 봅니다.

## 구조

```
src/
  main.tsx, app/        진입점, 경로 표(App.tsx), 없는 주소·화면 오류(NotFound.tsx)
  domain/               API 계약 타입(types.ts), 넘겨줘 오류 문구(handoverErrors.ts)
  services/             포트(인터페이스)와 어댑터 — 화면은 포트만 안다
    api/                ExplainApi(포트) / HttpExplainApi(fetch 어댑터) / handoverToken(토큰 보관)
    media/              마이크 열기·답 녹음(AudioRecorder 포트와 브라우저 어댑터)
    speech/             기기 받아쓰기(LiveTranscriber 포트와 Web Speech 어댑터)
    ServicesContext.tsx 조립 루트(의존성 주입)
  features/handover/    넘겨줘 화면: 첫 화면, setup(시작 설정), today(오늘의 질문),
                        sheet(인수인계서·말로 고치기), successor(후임자), 문서 짚기·한글 내려받기 등
  shared/ui             버튼·입력 칸·윗줄·상태 화면, 로고·쫑이, 아이콘
  shared/lib            cx(클래스 합치기)
  shared/styles         global.css 디자인 토큰
```

**원칙**

- 화면은 `useApi()`·`useServices()`로 받은 포트에만 의존하고 fetch·브라우저 API를 직접 부르지 않는다. 새 서버·입력 장치는 어댑터만 추가하고 `ServicesContext`에서 바꿔 끼운다.
- 테스트는 같은 포트를 만족하는 가짜 구현을 `ServicesProvider`로 넣어 화면을 그린다.
