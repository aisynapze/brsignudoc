export default function AuthLoading() {
  return (
    <section
      aria-busy="true"
      aria-label="Carregando página de autenticação"
      className="panel w-full max-w-[440px] p-5 sm:p-9"
    >
      <div className="space-y-3">
        <div className="h-3 w-24 motion-safe:animate-pulse rounded-full bg-(--surface)" />
        <div className="h-8 w-48 motion-safe:animate-pulse rounded-full bg-(--surface)" />
      </div>
      <div className="mt-8 space-y-5">
        <div className="h-[4.5rem] motion-safe:animate-pulse rounded-2xl bg-(--surface)" />
        <div className="h-[4.5rem] motion-safe:animate-pulse rounded-2xl bg-(--surface)" />
        <div className="h-12 motion-safe:animate-pulse rounded-[0.875rem] bg-(--surface)" />
      </div>
    </section>
  );
}
