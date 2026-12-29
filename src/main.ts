import './styles/main.css';
import { GameController, StorageAdapter } from './engine/game';
import { PersistedState } from './engine/types';
import { BoardUI } from './ui/board';
import {
  showAppearanceDialog,
  showHelpDialog,
  showNewGameConfirmDialog,
  showOptionsDialog,
  showSelectGameDialog,
  showStatisticsDialog
} from './ui/dialogs';

declare global {
  interface Window {
    freecellAPI?: {
      isDesktop: boolean;
      loadState: () => Promise<PersistedState | null>;
      saveState: (data: PersistedState) => Promise<boolean>;
      quitApp: () => Promise<void>;
    };
  }
}

const LOCAL_STORAGE_KEY = 'carta_blanca_freecell_state_v1';

const storageAdapter: StorageAdapter = {
  async load(): Promise<PersistedState | null> {
    if (window.freecellAPI) {
      return window.freecellAPI.loadState();
    }
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PersistedState) : null;
    } catch {
      return null;
    }
  },
  async save(state: PersistedState): Promise<boolean> {
    if (window.freecellAPI) {
      return window.freecellAPI.saveState(state);
    }
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }
};

async function bootstrap(): Promise<void> {
  const saved = await storageAdapter.load();
  const ctrl = new GameController(storageAdapter, saved);
  // Save immediately on startup so even a fresh 0-move deal is persisted against power loss
  await ctrl.persist();

  const tableEl = document.getElementById('table-area')!;
  const statusLeftEl = document.getElementById('status-left')!;
  const statusRightEl = document.getElementById('status-right')!;
  const undoBtn = document.getElementById('action-undo') as HTMLButtonElement;

  const boardUI = new BoardUI(ctrl, tableEl, statusLeftEl, statusRightEl, undoBtn);
  boardUI.render();
  boardUI.showVictoryDialogIfWon();

  // Menu dropdown toggle logic
  const menuItems = Array.from(document.querySelectorAll('.menu-item'));
  const closeMenus = () => menuItems.forEach((m) => m.classList.remove('open'));

  menuItems.forEach((item) => {
    const trigger = item.querySelector('.menu-trigger');
    trigger?.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasOpen = item.classList.contains('open');
      closeMenus();
      if (!wasOpen) item.classList.add('open');
    });
  });
  document.addEventListener('click', closeMenus);

  const handleNewGame = async () => {
    closeMenus();
    if (!ctrl.won && ctrl.undoStack.length > 0) {
      showNewGameConfirmDialog(
        () => void boardUI.restartDeal(),
        async () => {
          boardUI.stopVictory();
          await ctrl.startNewDeal(undefined, true);
          boardUI.renderWithDealAnimation();
        }
      );
      return;
    }
    boardUI.stopVictory();
    await ctrl.startNewDeal();
    boardUI.renderWithDealAnimation();
  };

  const handleSelectGame = () => {
    closeMenus();
    showSelectGameDialog(async (dealNum) => {
      boardUI.stopVictory();
      await ctrl.startNewDeal(dealNum, false);
      boardUI.renderWithDealAnimation();
    });
  };

  document.getElementById('action-new')?.addEventListener('click', () => void handleNewGame());
  document.getElementById('action-restart')?.addEventListener('click', () => {
    closeMenus();
    void boardUI.restartDeal();
  });
  document.getElementById('action-select')?.addEventListener('click', handleSelectGame);
  undoBtn.addEventListener('click', () => {
    closeMenus();
    void boardUI.undo();
  });
  document.getElementById('action-hint')?.addEventListener('click', () => {
    closeMenus();
    boardUI.showHint(false);
  });
  document.getElementById('action-stats')?.addEventListener('click', () => {
    closeMenus();
    showStatisticsDialog(ctrl, () => boardUI.render());
  });
  document.getElementById('action-options')?.addEventListener('click', () => {
    closeMenus();
    showOptionsDialog(ctrl, () => boardUI.render());
  });
  document.getElementById('action-appearance')?.addEventListener('click', () => {
    closeMenus();
    showAppearanceDialog(ctrl, () => boardUI.render());
  });
  document.getElementById('action-exit')?.addEventListener('click', () => {
    closeMenus();
    if (window.freecellAPI) {
      void window.freecellAPI.quitApp();
    } else {
      window.close();
    }
  });
  document.getElementById('action-help')?.addEventListener('click', () => {
    closeMenus();
    showHelpDialog();
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      void boardUI.undo();
    } else if (e.key.toLowerCase() === 'h') {
      e.preventDefault();
      boardUI.showHint(false);
    } else if (e.key === 'Enter') {
      void boardUI.executeActiveHint();
    } else if (e.key === 'F2') {
      e.preventDefault();
      void handleNewGame();
    } else if (e.key === 'F3') {
      e.preventDefault();
      handleSelectGame();
    } else if (e.key === 'F4') {
      e.preventDefault();
      showStatisticsDialog(ctrl, () => boardUI.render());
    } else if (e.key === 'F5') {
      e.preventDefault();
      showOptionsDialog(ctrl, () => boardUI.render());
    } else if (e.key === 'F7') {
      e.preventDefault();
      showAppearanceDialog(ctrl, () => boardUI.render());
    } else if (e.key === 'Escape') {
      closeMenus();
      const backdrop = document.querySelector('.modal-backdrop');
      if (backdrop) {
        backdrop.remove();
        boardUI.stopVictory();
      }
    }
  });
}

void bootstrap();
