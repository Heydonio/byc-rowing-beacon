"use client";

/** Big tap-to-tick rows that work through a wet pouch. */
export default function Checklist({
  items,
  checked,
  onToggle,
  tone = "green",
}: {
  items: string[];
  checked: ReadonlySet<string>;
  onToggle: (item: string) => void;
  tone?: "green" | "amber";
}) {
  const on = tone === "green" ? "border-sea-green bg-sea-green/15" : "border-sea-amber bg-sea-amber/15";
  const box = tone === "green" ? "border-sea-green bg-sea-green" : "border-sea-amber bg-sea-amber";
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        const ticked = checked.has(item);
        return (
          <li key={item}>
            <button
              type="button"
              role="checkbox"
              aria-checked={ticked}
              onClick={() => onToggle(item)}
              className={`flex min-h-[72px] w-full items-center gap-4 rounded-2xl border-2 px-4 py-3 text-left text-xl font-bold ${
                ticked ? on : "border-neutral-600 bg-panel"
              }`}
            >
              <span
                aria-hidden
                className={`grid size-10 shrink-0 place-items-center rounded-lg border-2 ${ticked ? box : "border-neutral-500"}`}
              >
                {ticked && (
                  <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="#000" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
              <span>{item}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function toggleIn(set: ReadonlySet<string>, item: string): Set<string> {
  const next = new Set(set);
  if (next.has(item)) next.delete(item);
  else next.add(item);
  return next;
}
