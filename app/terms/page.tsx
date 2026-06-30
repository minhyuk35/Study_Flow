const termItems = [
  {
    title: "1. 서비스 목적",
    body: "Study Flow는 학습 루틴 관리, 복습 기록, AI 보조 설명을 제공하는 집중 학습 서비스입니다.",
  },
  {
    title: "2. 계정과 로그인",
    body: "일부 기능은 로그인 없이 사용할 수 있지만, 복습 저장과 개인 기록 기능은 로그인된 사용자에게만 제공됩니다.",
  },
  {
    title: "3. 사용자 책임",
    body: "사용자는 서비스 내에 불법 정보, 타인의 권리를 침해하는 정보, 시스템을 방해하는 입력을 올려서는 안 됩니다.",
  },
  {
    title: "4. AI 기능 안내",
    body: "AI 답변과 이해도 분석은 학습 보조용이며, 항상 완전하거나 정답임을 보장하지 않습니다. 중요한 판단은 사용자가 직접 확인해야 합니다.",
  },
  {
    title: "5. 서비스 변경",
    body: "운영자는 기능 개선, 점검, 보안 대응을 위해 서비스 일부를 수정하거나 중단할 수 있습니다.",
  },
] as const;

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#081a2b] px-5 py-10 text-white md:px-8">
      <div className="page-shell max-w-4xl">
        <header className="border-b border-white/10 pb-8">
          <p className="text-sm font-semibold tracking-[0.28em] text-white/46">
            TERMS
          </p>
          <h1 className="type-display mt-5">서비스약관</h1>
          <p className="type-body mt-6">
            Study Flow 사용 시 적용되는 기본 이용 조건입니다.
          </p>
        </header>

        <section className="editor-list mt-8">
          {termItems.map((item) => (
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
