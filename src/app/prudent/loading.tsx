export default function Loading() {
  return (
    <div role="status" className="grid animate-pulse gap-6">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-56 rounded bg-secondary" /><div className="h-28 rounded-lg bg-secondary" /><div className="h-64 rounded-lg bg-secondary" />
    </div>
  );
}
