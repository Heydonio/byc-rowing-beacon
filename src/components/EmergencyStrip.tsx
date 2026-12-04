import { EMERGENCY_TEXT } from "@/config/clubData";

export default function EmergencyStrip() {
  return (
    <div
      role="note"
      className="shrink-0 border-t-2 border-sea-red bg-[#1a0000] px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center text-sm font-bold text-white sm:text-base"
    >
      {EMERGENCY_TEXT}
    </div>
  );
}
