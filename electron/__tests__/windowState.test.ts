import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_HEIGHT,
  DEFAULT_WIDTH,
  MIN_HEIGHT,
  MIN_WIDTH,
  WINDOW_STATE_FILENAME,
  loadWindowState,
  sanitizeWindowState,
  saveWindowState
} from '../windowState';

const PRIMARY_DISPLAY = [{ x: 0, y: 0, width: 1920, height: 1080 }];
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'freecell-window-state-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('windowState', () => {
  it('returns default state when file is missing or corrupted', () => {
    const dir = makeTempDir();
    expect(loadWindowState(dir, PRIMARY_DISPLAY)).toEqual({
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      isMaximized: false,
      isFullScreen: false
    });

    fs.writeFileSync(path.join(dir, WINDOW_STATE_FILENAME), '{not-valid-json', 'utf8');
    expect(loadWindowState(dir, PRIMARY_DISPLAY)).toEqual({
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      isMaximized: false,
      isFullScreen: false
    });
  });

  it('round-trips custom size, position, maximized, and fullscreen states', () => {
    const dir = makeTempDir();

    saveWindowState(dir, {
      width: 1400,
      height: 920,
      x: 120,
      y: 80,
      isMaximized: true,
      isFullScreen: false
    });
    expect(loadWindowState(dir, PRIMARY_DISPLAY)).toEqual({
      width: 1400,
      height: 920,
      x: 120,
      y: 80,
      isMaximized: true,
      isFullScreen: false
    });

    saveWindowState(dir, {
      width: 1280,
      height: 840,
      x: 40,
      y: 40,
      isMaximized: false,
      isFullScreen: true
    });
    expect(loadWindowState(dir, PRIMARY_DISPLAY)).toEqual({
      width: 1280,
      height: 840,
      x: 40,
      y: 40,
      isMaximized: false,
      isFullScreen: true
    });
  });

  it('drops off-screen coordinates and clamps oversized dimensions while keeping isMaximized', () => {
    const sanitized = sanitizeWindowState(
      {
        width: 2600,
        height: 1600,
        x: 3000,
        y: 200,
        isMaximized: true,
        isFullScreen: false
      },
      PRIMARY_DISPLAY
    );

    expect(sanitized).toEqual({
      width: 1920,
      height: 1080,
      isMaximized: true,
      isFullScreen: false
    });
  });

  it('enforces minimum width and height on undersized saved values', () => {
    const sanitized = sanitizeWindowState(
      {
        width: 400,
        height: 300,
        x: 50,
        y: 50,
        isMaximized: false,
        isFullScreen: false
      },
      PRIMARY_DISPLAY
    );

    expect(sanitized).toEqual({
      width: MIN_WIDTH,
      height: MIN_HEIGHT,
      x: 50,
      y: 50,
      isMaximized: false,
      isFullScreen: false
    });
  });
});
