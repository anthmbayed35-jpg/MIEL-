import "server-only";
import { getEngine } from "./db";
import { isMotionLevel, type MotionLevel } from "./motion-level";

/** The record the admin saves (Settings > Animations): `{ level }`. Read per request, so a change is live at once. Default: full. */
export function getMotionSetting(): { level: MotionLevel; version: number } {
  const row = getEngine().sqlite.prepare("SELECT value, version FROM settings WHERE key = 'animations'").get() as { value: string; version: number } | undefined;
  let level: MotionLevel = "full";
  try {
    const v = row ? (JSON.parse(row.value) as { level?: unknown }) : null;
    if (isMotionLevel(v?.level)) level = v.level;
  } catch {
    // an unreadable record falls back to the default
  }
  return { level, version: row?.version ?? 0 };
}

/** The level for a page render; never breaks the page (no database = full). */
export function motionLevel(): MotionLevel {
  try {
    return getMotionSetting().level;
  } catch {
    return "full";
  }
}
