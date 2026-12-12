export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-950 p-6 text-slate-300" role="status">
      <div className="mx-auto max-w-7xl space-y-4">
        <p>Carregando tabelas de preços…</p>
        {[0, 1, 2].map(i => <div key={i} className="h-20 rounded-3xl bg-slate-900 motion-safe:animate-pulse" />)}
      </div>
    </div>
  )
}
