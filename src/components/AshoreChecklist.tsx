"use client";

import { useState } from "react";
import { ASHORE_CHECKS, PROBLEM_OPTIONS } from "@/config/clubData";
import Checklist, { toggleIn } from "./Checklist";

/** End-of-session checks plus a no-typing problem report. Shown after BACK ASHORE. */
export default function AshoreChecklist({ onSave }: { onSave: (checks: string[], problems: string[]) => void }) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [answer, setAnswer] = useState<"none" | "some" | null>(null);
  const [problems, setProblems] = useState<Set<string>>(() => new Set());

  const allTicked = ASHORE_CHECKS.every((c) => ticked.has(c));
  const ready = allTicked && (answer === "none" || (answer === "some" && problems.size > 0));
  const left = ASHORE_CHECKS.length - ticked.size;

  const choice = (on: boolean) =>
    `min-h-[72px] rounded-2xl border-2 text-xl font-black ${on ? "border-white bg-white text-black" : "border-neutral-600 bg-panel"}`;

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-3xl font-black">End-of-session checks</h2>
        <p className="text-lg text-neutral-400">
          {left > 0 ? `${left} left to tick` : "All ticked"} · shore cover sees what you record
        </p>
      </div>

      <Checklist items={ASHORE_CHECKS} checked={ticked} onToggle={(i) => setTicked((s) => toggleIn(s, i))} />

      <p className="mt-2 text-xl font-bold">Any damage, problems or incidents?</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={answer === "none"}
          onClick={() => {
            setAnswer("none");
            setProblems(new Set());
          }}
          className={choice(answer === "none")}
        >
          No problems
        </button>
        <button type="button" aria-pressed={answer === "some"} onClick={() => setAnswer("some")} className={choice(answer === "some")}>
          Report one
        </button>
      </div>

      {answer === "some" && (
        <>
          <p className="text-lg text-neutral-300">Tap everything that applies:</p>
          <Checklist
            items={PROBLEM_OPTIONS}
            checked={problems}
            onToggle={(i) => setProblems((s) => toggleIn(s, i))}
            tone="amber"
          />
        </>
      )}

      <button
        type="button"
        disabled={!ready}
        onClick={() => onSave(ASHORE_CHECKS.filter((c) => ticked.has(c)), PROBLEM_OPTIONS.filter((p) => problems.has(p)))}
        className="min-h-[88px] w-full rounded-2xl bg-sea-green text-2xl font-black text-black disabled:bg-neutral-800 disabled:text-neutral-500"
      >
        SAVE CHECKS
      </button>
      {!ready && (
        <p className="-mt-2 text-center text-base text-neutral-400">
          {!allTicked ? "Tick every item" : answer === null ? "Answer the problems question" : "Pick at least one problem"} to save
        </p>
      )}
    </section>
  );
}
