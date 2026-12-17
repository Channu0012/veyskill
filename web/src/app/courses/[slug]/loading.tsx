export default function CourseLoading() {
  return (
    <div className="min-h-screen bg-white p-6 sm:p-10">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
        <div className="lg:col-span-8 space-y-4">
          <div className="h-8 w-48 rounded-full bg-slate-100" />
          <div className="h-14 w-3/4 rounded-xl bg-slate-100" />
          <div className="h-24 rounded-2xl bg-slate-50 border border-slate-200" />
        </div>
        <div className="lg:col-span-4 h-80 rounded-2xl bg-slate-50 border border-slate-200" />
      </div>
    </div>
  );
}
