import fs from 'node:fs';
import path from 'node:path';
import type { BrowserWindow, Rectangle } from 'electron';

export const DEFAULT_WIDTH = 1180;
export const DEFAULT_HEIGHT = 800;
export const MIN_WIDTH = 900;
export const MIN_HEIGHT = 640;
export const WINDOW_STATE_FILENAME = 'window-state.json';

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  isMaximized: boolean;
  isFullScreen: boolean;
}

function getDefaultState(): WindowState {
  return {
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    isMaximized: false,
    isFullScreen: false
  };
}

/**
 * Checks whether a window rectangle has enough visible overlap with at least one display workArea.
 */
export function isRectVisible(rect: Rectangle, workAreas: Rectangle[]): boolean {
  if (workAreas.length === 0) return true;
  const minOverlapX = Math.min(100, rect.width);
  const minOverlapY = Math.min(100, rect.height);

  return workAreas.some((area) => {
    const overlapX = Math.min(rect.x + rect.width, area.x + area.width) - Math.max(rect.x, area.x);
    const overlapY = Math.min(rect.y + rect.height, area.y + area.height) - Math.max(rect.y, area.y);
    return overlapX >= minOverlapX && overlapY >= minOverlapY;
  });
}

/**
 * Validates and normalizes raw parsed window state against minimum bounds and available displays.
 */
export function sanitizeWindowState(raw: unknown, workAreas: Rectangle[]): WindowState {
  const defaults = getDefaultState();
  if (typeof raw !== 'object' || raw === null) {
    return defaults;
  }

  const record = raw as Record<string, unknown>;
  const width =
    typeof record.width === 'number' && Number.isFinite(record.width)
      ? Math.max(MIN_WIDTH, Math.round(record.width))
      : DEFAULT_WIDTH;
  const height =
    typeof record.height === 'number' && Number.isFinite(record.height)
      ? Math.max(MIN_HEIGHT, Math.round(record.height))
      : DEFAULT_HEIGHT;
  const isMaximized = typeof record.isMaximized === 'boolean' ? record.isMaximized : false;
  const isFullScreen = typeof record.isFullScreen === 'boolean' ? record.isFullScreen : false;

  const hasCoords =
    typeof record.x === 'number' &&
    Number.isFinite(record.x) &&
    typeof record.y === 'number' &&
    Number.isFinite(record.y);

  if (hasCoords) {
    const x = Math.round(record.x as number);
    const y = Math.round(record.y as number);
    if (isRectVisible({ x, y, width, height }, workAreas)) {
      return { width, height, x, y, isMaximized, isFullScreen };
    }
  }

  const primary = workAreas[0];
  const clampedWidth = primary ? Math.max(MIN_WIDTH, Math.min(width, primary.width)) : width;
  const clampedHeight = primary ? Math.max(MIN_HEIGHT, Math.min(height, primary.height)) : height;

  return {
    width: clampedWidth,
    height: clampedHeight,
    isMaximized,
    isFullScreen
  };
}

/**
 * Loads saved window state from disk, falling back to defaults if missing or invalid.
 */
export function loadWindowState(userDataDir: string, workAreas: Rectangle[]): WindowState {
  const filePath = path.join(userDataDir, WINDOW_STATE_FILENAME);
  try {
    if (!fs.existsSync(filePath)) {
      return getDefaultState();
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) {
      return getDefaultState();
    }
    const parsed: unknown = JSON.parse(raw);
    return sanitizeWindowState(parsed, workAreas);
  } catch {
    return getDefaultState();
  }
}

/**
 * Atomically persists window state to disk.
 */
export function saveWindowState(userDataDir: string, state: WindowState): void {
  const filePath = path.join(userDataDir, WINDOW_STATE_FILENAME);
  const tempPath = `${filePath}.tmp`;
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(tempPath, JSON.stringify(state), 'utf8');
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    console.error('Error al guardar el estado de la ventana:', err);
  }
}

/**
 * Subscribes to BrowserWindow events to persist normal bounds and maximized/fullscreen state.
 */
export function trackWindowState(
  win: BrowserWindow,
  userDataDir: string,
  initialState: WindowState
): void {
  let lastNormalBounds: Rectangle = {
    x: initialState.x ?? 0,
    y: initialState.y ?? 0,
    width: initialState.width,
    height: initialState.height
  };
  let hasPosition = initialState.x !== undefined && initialState.y !== undefined;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  const captureNormalBounds = () => {
    if (win.isDestroyed() || win.isMaximized() || win.isMinimized() || win.isFullScreen()) {
      return;
    }
    lastNormalBounds = win.getBounds();
    hasPosition = true;
  };

  const buildCurrentState = (): WindowState => {
    const isFullScreen = !win.isDestroyed() && win.isFullScreen();
    const isMaximized = !isFullScreen && !win.isDestroyed() && win.isMaximized();
    return {
      width: lastNormalBounds.width,
      height: lastNormalBounds.height,
      ...(hasPosition ? { x: lastNormalBounds.x, y: lastNormalBounds.y } : {}),
      isMaximized,
      isFullScreen
    };
  };

  const scheduleSave = () => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      saveWindowState(userDataDir, buildCurrentState());
    }, 300);
  };

  const flushSave = () => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    captureNormalBounds();
    saveWindowState(userDataDir, buildCurrentState());
  };

  win.on('resize', () => {
    captureNormalBounds();
    scheduleSave();
  });

  win.on('move', () => {
    captureNormalBounds();
    scheduleSave();
  });

  win.on('maximize', flushSave);
  win.on('unmaximize', flushSave);
  win.on('enter-full-screen', flushSave);
  win.on('leave-full-screen', flushSave);
  win.on('close', flushSave);
}
