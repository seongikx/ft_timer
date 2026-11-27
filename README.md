# FT Blind Timer

홀덤 토너먼트의 블라인드 구조와 게임 진행을 관리하고, 공유 URL로 대형 화면에 타이머를 표시하는 웹 애플리케이션입니다.

## 현재 구현 상태

2026-11-27 소스 기준으로 운영 콘솔과 공유 디스플레이의 주요 기능이 구현되어 있습니다. 실제 운영 환경 배포 및 여러 기기에서의 검증 완료를 의미하지는 않습니다.

| 영역          | 구현 내용                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------- |
| 인증·조직     | Supabase 인증, 개발용 인증 모드, 조직 생성·조회 및 멤버십 기반 접근 확인                           |
| 블라인드 구조 | 생성·수정·삭제, 블라인드/휴식 레벨 설정, 전용 관리 화면, 드래그 정렬, 연결된 게임에 구조 변경 반영 |
| 게임 관리     | 구조를 선택해 게임 생성, 목록 조회, 게임별 운영 화면                                               |
| 타이머        | 시작·일시정지·재개, 이전/다음 레벨, 시간 조정, 종료, 만료 레벨 진행 처리                           |
| 운영 지표     | 엔트리·리바이·애드온, 탈락·복귀, 참가자·칩 수치 관리                                               |
| 공유 화면     | 로그인 없이 게임 URL로 조회, 대형 화면용 타이머·블라인드·운영 지표, 배경 이미지 URL 설정           |
| 동기화        | Supabase Broadcast, 개발 모드의 브라우저 탭 간 동기화, 공유 화면의 30초 주기 재조회                |
| 데이터        | PostgreSQL·Drizzle 스키마와 마이그레이션, 게임 이벤트 기록, revision 기반 동시 변경 확인           |

이번 작업에는 블라인드 구조 관리 페이지 분리, 레벨 드래그 정렬, 디스플레이 레이아웃 및 사용자 지정 배경, API의 PUT/DELETE CORS 허용이 포함됩니다.

## 프로젝트 구조

```text
apps/
  web/                    # Next.js 16 · React 19 · Tailwind CSS 4
    src/app/              # 로그인, 대시보드, 구조 관리, 게임 제어, 공유 화면
    src/components/       # 운영 콘솔 및 디스플레이 UI
    src/lib/              # API 클라이언트, 시계 보정, 동기화, Supabase
  api/                    # NestJS 12 · Fastify
    src/common/           # 인증, DB 연결, 입력 검증
    src/modules/          # organizations, blind-structures, games, displays 등
    src/db/               # Drizzle 스키마
    drizzle/              # SQL 마이그레이션
packages/
  contracts/              # 공통 Zod 스키마, 타입 및 테스트
```

pnpm workspace와 Turborepo로 빌드·검증을 실행합니다. 프런트엔드는 TanStack Query로 서버 상태를 관리하고, API와 공통 계약을 공유합니다.

## 로컬 실행

Node.js 22 이상, pnpm **11.19.0**, Docker가 필요합니다. 개발용 기본 설정은 로컬 PostgreSQL과 인증 우회 모드를 사용합니다.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
```

`apps/web/.env.local` 파일을 만들고 다음을 설정합니다.

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_AUTH_MODE=development
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

```sh
docker compose up -d
pnpm --filter api db:migrate
pnpm dev
```

- 웹: http://localhost:3000
- API: http://localhost:4000/v1
- Swagger: http://localhost:4000/docs
- PostgreSQL: `localhost:54322`

대시보드에서 조직을 만든 뒤, 블라인드 구조를 저장하고 게임을 생성합니다. 게임 운영 화면에서 타이머를 시작하고 Display URL을 복사하거나 새 창으로 엽니다.

## 주요 화면

| 경로                        | 용도                        |
| --------------------------- | --------------------------- |
| `/login`                    | 로그인                      |
| `/dashboard`                | 조직 선택 및 게임 목록·생성 |
| `/dashboard/structures`     | 블라인드 구조 관리          |
| `/dashboard/games/[gameId]` | 게임 제어 및 지표 관리      |
| `/display/[gameId]`         | 공개 공유 디스플레이        |
| `/display/demo`             | 디스플레이 데모             |

배경 이미지는 게임 운영 화면에서 HTTP(S) URL을 입력하면 공유 링크의 `background` 파라미터에 포함됩니다. 입력값은 해당 브라우저에 저장됩니다.

## 인증과 실시간 연결

실제 Supabase를 연결하려면 루트 `.env`에 `AUTH_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`를 설정하고 웹 환경에도 `NEXT_PUBLIC_AUTH_MODE=supabase`와 해당 프로젝트의 공개 URL·키를 설정합니다. `CORS_ORIGIN`에는 웹 주소를 지정합니다. 여러 주소는 쉼표로 구분합니다.

서비스 역할 키는 서버에서만 사용하며 `NEXT_PUBLIC_` 변수에 넣지 않습니다. 개발 인증 모드는 인증을 우회하므로 운영 배포에서는 사용하지 않습니다.

Supabase 설정이 예시 값이면 서버 Broadcast는 비활성화됩니다. 개발 모드의 즉시 동기화는 같은 origin의 브라우저 탭 사이에서 동작하며, 서로 다른 기기에서의 즉시 동기화에는 Supabase 연결이 필요합니다. 타이머의 레벨 만료 처리는 운영·디스플레이 클라이언트의 reconcile 요청으로 수행됩니다.

## 검증 및 개발 명령

```sh
pnpm lint
pnpm test
pnpm typecheck
pnpm build
pnpm --filter api db:generate
pnpm --filter api db:studio
```

자동 테스트는 공통 계약과 게임 엔진을 중심으로 구성되어 있습니다. 브라우저 E2E, 실제 Supabase 인증·다중 기기 동기화, 운영 배포는 별도 검증 대상입니다. 하위 앱의 README는 프레임워크 기본 문서이며 프로젝트 실행 안내는 이 문서를 기준으로 합니다.
