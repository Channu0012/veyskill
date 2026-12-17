export default function ExploreLoading() {
  return (
    <div className="min-h-screen bg-[#F9FAFB] p-6 sm:p-10">
      <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-44 rounded-3xl bg-white border border-slate-200" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-72 rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
      </div>
    </div>
  );
}
