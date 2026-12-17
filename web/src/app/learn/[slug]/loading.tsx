export default function StudioLoading() {
  return (
    <div className="min-h-screen bg-white p-4 sm:p-6">
      <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
        <div className="lg:col-span-3 h-96 rounded-xl bg-slate-50 border border-slate-200" />
        <div className="lg:col-span-6 aspect-video rounded-2xl bg-slate-100" />
        <div className="lg:col-span-3 h-96 rounded-xl bg-slate-50 border border-slate-200" />
      </div>
    </div>
  );
}
