// ===== Persistencia local (localStorage con respaldo en memoria) =====
const KEY = 'isi2023.personal.v1';
const BKEY = 'isi2023.backups.v1';
const mem = new Map<string, string>();
let persistent = true;

function get(k: string): string | null {
  try { const v = window.localStorage.getItem(k); return v; } catch { persistent = false; return mem.get(k) ?? null; }
}
function set(k: string, v: string): boolean {
  try { window.localStorage.setItem(k, v); return true; } catch { persistent = false; mem.set(k, v); return false; }
}
function probe() {
  try { window.localStorage.setItem('__t', '1'); window.localStorage.removeItem('__t'); persistent = true; } catch { persistent = false; }
}
probe();

export const isPersistent = () => persistent;
export const loadRaw = (): unknown => { const t = get(KEY); if (!t) return null; try { return JSON.parse(t); } catch { return null; } };
export const saveRaw = (data: unknown) => set(KEY, JSON.stringify(data));
export const clearAll = () => { try { window.localStorage.removeItem(KEY); } catch { mem.delete(KEY); } };

export interface AutoBackup { t: string; reason: string; data: unknown }
export function listBackups(): AutoBackup[] {
  const t = get(BKEY);
  if (!t) return [];
  try { const a = JSON.parse(t); return Array.isArray(a) ? a : []; } catch { return []; }
}
export function pushBackup(reason: string, data: unknown) {
  const arr = [{ t: new Date().toISOString(), reason, data }, ...listBackups()].slice(0, 5);
  if (!set(BKEY, JSON.stringify(arr))) return false;
  return true;
}
