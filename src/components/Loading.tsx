export default function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-black p-6 text-xl text-neutral-400">
      {label}
    </div>
  );
}
