/**
 * Barry Yacht Club — rowing beacon settings.
 *
 * This is the only file most people need to edit. Change a name, save,
 * commit, and Vercel redeploys the app in about a minute.
 * The boats and names below are PLACEHOLDERS: replace them with the club's own.
 */

export const CLUB = {
  name: "Barry Yacht Club",
  appName: "BYC Rowing Beacon",
  /** Map centre and weather location (Barry Harbour). */
  harbour: { lat: 51.3917, lng: -3.2715, zoom: 13 },
};

/** Boats shown in the "Select Boat" dropdown. */
export const BOATS: string[] = [
  "Celtic Longboat 1",
  "Celtic Longboat 2",
  "Yawl",
  "Coastal Scull 1",
  "Safety RIB",
];

/** Names shown in the "Cox / Lead Rower" dropdown. Keep "Other / Guest" last. */
export const COXES: string[] = [
  "Sian Davies",
  "Rhys Morgan",
  "Cerys Jones",
  "Gareth Evans",
  "Tom Williams",
  "Other / Guest",
];

/** Crew Aboard pills. */
export const CREW_OPTIONS: number[] = [1, 2, 3, 4, 5];

/** Planned Duration pills. */
export const DURATION_OPTIONS: { label: string; minutes: number }[] = [
  { label: "60 mins", minutes: 60 },
  { label: "90 mins", minutes: 90 },
  { label: "2 hours", minutes: 120 },
  { label: "3 hours", minutes: 180 },
];
export const DEFAULT_DURATION_MINUTES = 120;

/**
 * Wind advisory, judged on gusts in knots.
 * GREEN: under amberFromKt. AMBER: amberFromKt to redAboveKt. RED: over redAboveKt.
 */
export const WIND_LIMITS = { amberFromKt: 15, redAboveKt: 20 };
export const WIND_ADVICE = {
  green: "Gusts under 15 kt",
  amber: "Gusts 15–20 kt — take extra care",
  red: "Gusts over 20 kt",
};

export const BEACON = {
  /** How often a position is sent to shore. */
  pingIntervalSeconds: 60,
  /** Tracking stops on its own after this long, so nobody is tracked driving home. */
  hardCutoffMinutes: 180,
  /** Shore dashboard flags a boat as "no signal" after this many minutes without a ping. */
  stalePingMinutes: 5,
  /** Shore dashboard flags low battery under this percentage. */
  lowBatteryPct: 25,
};

export const EMERGENCY_TEXT =
  "Emergency on Water: Call 999 / Coastguard VHF Ch 16 — Barry Dock RNLI";
