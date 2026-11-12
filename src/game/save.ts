import { parseSave, SAVE_KEY, LEGACY_BEST_KEY, type SaveData } from "./rules";
let cache: SaveData | null = null;
export function loadSave(): SaveData {
  if (cache) return cache;
  try { cache = parseSave(localStorage.getItem(SAVE_KEY), localStorage.getItem(LEGACY_BEST_KEY)); }
  catch { cache = parseSave(null); }
  return cache;
}
export function updateSave(patch: Partial<SaveData>) {
  const s = { ...loadSave(), ...patch };
  cache = s;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode */ }
  return s;
}
