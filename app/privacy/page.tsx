const privacyItems = [
  {
    title: "1. 수집하는 정보",
    body: "Study Flow는 로그인, 학습 기록 저장, 복습 일정 제공을 위해 이름, 이메일, 프로필 이미지, 복습 작성 내용과 AI 질문 기록을 처리할 수 있습니다.",
  },
  {
    title: "2. 이용 목적",
    body: "수집된 정보는 로그인 유지, 개인화된 학습 기록 제공, 복습 스케줄링, AI 질문 기록 관리, 서비스 운영 안정화에 사용됩니다.",
  },
  {
    title: "3. 보관 및 삭제",
    body: "사용자 정보와 학습 기록은 서비스 운영에 필요한 범위에서 보관되며, 삭제 요청이나 계정 이용 종료 시 관련 법령에 따라 정리됩니다.",
  },
  {
    title: "4. 제3자 제공",
    body: "인증을 위해 Google OAuth를 사용하며, AI 응답 생성을 위해 설정된 외부 AI API를 사용할 수 있습니다. 그 외 정보는 법적 의무가 없는 한 임의로 판매하거나 공유하지 않습니다.",
  },
  {
    title: "5. 문의",
    body: "개인정보 처리와 관련한 문의가 있으면 서비스 운영자에게 연락해 주세요. 배포 초기에는 이 페이지와 연결된 공식 연락 수단을 추가하는 것이 좋습니다.",
  },
] as const;

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#081a2b] px-5 py-10 text-white md:px-8">
      <div className="page-shell max-w-4xl">
        <header className="border-b border-white/10 pb-8">
          <p className="text-sm font-semibold tracking-[0.28em] text-white/46">
            PRIVACY
          </p>
          <h1 className="type-display mt-5">개인정보처리방침</h1>
          <p className="type-body mt-6">
            Google OAuth와 학습 기록 기능을 사용하는 Study Flow의 기본 개인정보 처리 기준입니다.
          </p>
        </header>

        <section className="editor-list mt-8">
          {privacyItems.map((item) => (
            <article key={item.title} className="py-6">
              <h2 className="type-title">{item.title}</h2>
              <p className="type-body mt-4">{item.body}</p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
