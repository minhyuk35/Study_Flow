<div align="center">

# Study Flow

**스페이스드 리피티션 + AI 퀴즈 + 앰비언트 플레이어가 결합된 학습 관리 웹 앱**

학습 세션을 기록하고, AI가 생성한 문제로 복습하며, 자동 간격 반복 스케줄로 장기 기억을 강화합니다.

[![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![NeonDB](https://img.shields.io/badge/NeonDB-00E699?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech/)
[![NextAuth](https://img.shields.io/badge/NextAuth.js-000000?style=for-the-badge&logo=auth0&logoColor=white)](https://next-auth.js.org/)
[![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-000000?style=for-the-badge&logo=shadcnui&logoColor=white)](https://ui.shadcn.com/)

🔗 **[study-ten-azure.vercel.app](https://study-ten-azure.vercel.app/)**

</div>

---

## 개요

학습 흐름 전체를 하나의 사이클로 관리하는 앱입니다. 공부할 주제를 입력하고 세션을 시작하면, 세션 종료 후 AI가 학습 내용 기반의 퀴즈를 생성합니다. 이후 스페이스드 리피티션 알고리즘이 최적 복습 날짜를 자동 계산해 망각 곡선에 맞춰 복습 알림을 줍니다. 학습 중에는 앰비언트 테마(숲, 비, 카페, 밤, 오로라)로 집중 환경을 설정할 수 있습니다.

---

## 주요 기능

### ⏱️ 학습 세션 (Study Session)

학습 주제를 등록하고 타이머 기반 세션을 진행합니다. 세션은 `idle → study → break → review → completed` 상태로 전환되며, 각 단계가 DB에 기록됩니다. Redux + Zustand로 세션 상태를 관리해 페이지 이동 중에도 타이머가 유지됩니다.

### 🧠 AI 퀴즈 (AI Q&A Sidebar)

세션에서 학습한 주제를 바탕으로 AI가 문제를 자동 생성합니다. 생성된 문제는 사이드바에서 바로 풀어볼 수 있으며, 정오답 여부가 복습 우선순위에 반영됩니다. 동일 주제의 반복 요청은 캐시(`aiCache`)를 통해 처리해 API 비용을 절감합니다.

### 🔁 스페이스드 리피티션 (Review Schedules)

에빙하우스 망각 곡선 기반의 간격 반복 스케줄러. 학습 주제마다 복습 단계(`stageIndex`)가 증가하며, 단계에 따라 다음 복습 날짜(`dueAt`)가 자동 계산됩니다. 오늘 복습해야 할 항목은 메인 화면 팝업과 `/reviews` 페이지에서 확인할 수 있습니다.

### 🎵 앰비언트 플레이어

학습 집중을 위한 배경 환경 설정 기능.

| 테마 | 사운드 옵션 |
|------|-------------|
| 🌲 Forest | 빗소리, Lo-fi, 파도, 카페 |
| 🌧️ Rain | 빗소리, Lo-fi, 파도, 카페 |
| ☕ Cafe | 빗소리, Lo-fi, 파도, 카페 |
| 🌙 Night | 빗소리, Lo-fi, 파도, 카페 |
| 🌌 Aurora | 빗소리, Lo-fi, 파도, 카페 |

YouTube 플레이어(`HiddenYouTubePlayer`)를 화면 밖에 숨겨 백그라운드 오디오를 재생합니다.

### 📖 용어 사전 (Glossary)

학습 중 등록한 주요 용어를 모아보는 페이지. 복습 시 빠르게 개념을 확인할 수 있습니다.

---

## 아키텍처

```
Study_Flow/
├── app/
│   ├── page.tsx              # 메인 (오늘의 복습 팝업 · 세션 시작)
│   ├── reviews/              # 복습 목록 페이지
│   ├── profile/              # 유저 프로필 · 학습 통계
│   ├── glossary/             # 용어 사전
│   └── api/auth/             # NextAuth 핸들러
├── components/
│   ├── StudySessionRuntime.tsx   # 세션 타이머 · 상태 전환
│   ├── AiQaSidebar.tsx           # AI 퀴즈 사이드바
│   ├── AmbientPlayer.tsx         # 앰비언트 테마 · 사운드 설정
│   ├── HiddenYouTubePlayer.tsx   # 백그라운드 YouTube 오디오
│   ├── ReviewArchiveList.tsx     # 복습 기록 목록
│   └── TodayReviewTodoPopup.tsx  # 오늘 복습 알림 팝업
├── server/
│   ├── db/
│   │   ├── schema.ts         # Drizzle 스키마 정의
│   │   └── index.ts          # NeonDB 연결
│   └── actions/              # Server Actions
├── store/
│   └── studyStore.ts         # Zustand 세션 상태 스토어
└── providers/                # Redux · NextAuth 프로바이더
```

---

## 데이터베이스 스키마

```
users             유저 (OAuth 정보 · 타임존)
studySessions     학습 세션 (상태: idle/study/break/review/completed/cancelled)
topics            세션 내 학습 주제
reviews           복습 기록 · 정오답
aiQuestions       AI 생성 문제 · 캐시
aiCache           AI 응답 캐시 (주제별 중복 요청 방지)
reviewSchedules   스페이스드 리피티션 스케줄 (stageIndex · dueAt)
```

---

## 기술 스택

| 분류 | 기술 |
|------|------|
| 프레임워크 | Next.js (App Router) |
| 언어 | TypeScript |
| ORM | Drizzle ORM |
| 데이터베이스 | NeonDB (PostgreSQL Serverless) |
| 인증 | NextAuth.js |
| 상태 관리 | Redux Toolkit · Zustand |
| UI 컴포넌트 | shadcn/ui · Radix UI |
| 유효성 검사 | Zod |
| 스타일 | Tailwind CSS |
| 아이콘 | Lucide React |
| 배포 | Vercel |
