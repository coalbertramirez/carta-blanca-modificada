import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

const STATE_FILENAME = 'freecell-state.json';
const BACKUP_FILENAME = 'freecell-state.json.bak';
const TEMP_FILENAME = 'freecell-state.json.tmp';

function getPaths() {
  const dir = app.getPath('userData');
  return {
    dir,
    main: path.join(dir, STATE_FILENAME),
    backup: path.join(dir, BACKUP_FILENAME),
    temp: path.join(dir, TEMP_FILENAME)
  };
}

/**
 * Saves state atomically to disk:
 * 1. Writes JSON to a temporary file and calls fsyncSync so data reaches physical disk.
 * 2. Copies the previous valid main file to .bak (best-effort).
 * 3. Atomically renames .tmp -> main.
 */
export function saveStateAtomic(data: unknown): boolean {
  const { dir, main, backup, temp } = getPaths();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const json = JSON.stringify(data);
    const fd = fs.openSync(temp, 'w', 0o600);
    try {
      fs.writeSync(fd, json, 0, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    if (fs.existsSync(main)) {
      try {
        fs.copyFileSync(main, backup);
      } catch {
        // Best-effort backup; do not block atomic rename
      }
    }

    fs.renameSync(temp, main);
    return true;
  } catch (err) {
    console.error('Error al guardar estado atómico:', err);
    return false;
  }
}

function tryReadJson(filePath: string): unknown | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Loads state from main file, falling back to .bak if main is missing or corrupted.
 */
export function loadStateSafe(): unknown | null {
  const { main, backup } = getPaths();
  const primary = tryReadJson(main);
  if (primary !== null) return primary;
  return tryReadJson(backup);
}
