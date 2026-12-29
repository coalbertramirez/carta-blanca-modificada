import { getCardSVG } from '../cards/cardRenderer';
import { GameController } from '../engine/game';
import { getHints } from '../engine/hints';
import { canPlaceOnFoundation, cardsLeft, getValidRunLength, validateMove } from '../engine/rules';
import { Card, Move, MoveLocation } from '../engine/types';
import {
  AUTO_MOVE_DELAY_MS,
  CARD_ASPECT_RATIO,
  CARD_MAX_WIDTH_PX,
  CARD_WIDTH_VH,
  CARD_WIDTH_VW,
  DEAL_ANIMATION_MS,
  DEAL_STAGGER_MS,
  FELT_THEMES,
  HINT_IDLE_MS,
  MOVE_ANIMATION_MS,
  TABLEAU_MIN_OVERLAP_PX,
  TABLEAU_OVERLAP_RATIO,
  VICTORY_DIALOG_DELAY_MS
} from './constants';
import { showNoMoreMovesDialog, showVictoryDialog } from './dialogs';
import { SoundFX } from './sounds';
import { startVictoryCascade } from './victory';

export class BoardUI {
  private ctrl: GameController;
  private tableEl: HTMLElement;
  private statusLeftEl: HTMLElement;
  private statusRightEl: HTMLElement;
  private undoBtn: HTMLButtonElement;

  private selected: MoveLocation | null = null;
  private activeHint: Move | null = null;
  private hintIndex = 0;
  private idleTimer: number | null = null;
  private toastTimer: number | null = null;
  private victoryTimer: number | null = null;
  private dealTimers: number[] = [];
  private stopCascade: (() => void) | null = null;
  private isAutoMoving = false;
  private skipAutoMoveDelay = false;

  constructor(
    ctrl: GameController,
    tableEl: HTMLElement,
    statusLeftEl: HTMLElement,
    statusRightEl: HTMLElement,
    undoBtn: HTMLButtonElement
  ) {
    this.ctrl = ctrl;
    this.tableEl = tableEl;
    this.statusLeftEl = statusLeftEl;
    this.statusRightEl = statusRightEl;
    this.undoBtn = undoBtn;

    let resizeTimer: number | null = null;
    window.addEventListener('resize', () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => this.render(), 80);
    });

    this.tableEl.addEventListener('pointerdown', () => {
      if (this.isAutoMoving) {
        this.skipAutoMoveDelay = true;
      } else if (this.ctrl.won && !this.stopCascade && !document.querySelector('.modal-backdrop')) {
        this.showVictoryDialogIfWon();
      }
    });

    this.tableEl.addEventListener('click', (e) => {
      if (!this.selected) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.card, .slot, .tableau-col')) {
        this.selected = null;
        this.render();
      }
    });
  }

  public render(): void {
    for (const t of this.dealTimers) window.clearTimeout(t);
    this.dealTimers = [];
    this.applyTheme();
    this.tableEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'top-row';

    const fcGroup = document.createElement('div');
    fcGroup.className = 'pile-group';
    for (let i = 0; i < 4; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot freecell-slot';
      slot.dataset.zone = 'freecell';
      slot.dataset.index = String(i);
      const card = this.ctrl.board.freeCells[i];
      if (card) {
        slot.appendChild(this.createCardEl(card, { zone: 'freecell', index: i }, 0));
      } else if (this.activeHint?.to.zone === 'freecell' && this.activeHint.to.index === i) {
        slot.classList.add('hint-glow');
      }
      slot.addEventListener('click', (e) => {
        if (e.target === slot) this.handleSlotClick({ zone: 'freecell', index: i });
      });
      fcGroup.appendChild(slot);
    }

    const foundGroup = document.createElement('div');
    foundGroup.className = 'pile-group';
    const symbols = ['♣', '♦', '♥', '♠'];
    for (let i = 0; i < 4; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot foundation-slot';
      slot.dataset.zone = 'foundation';
      slot.dataset.index = String(i);
      slot.dataset.symbol = symbols[i];
      const pile = this.ctrl.board.foundations[i];
      if (pile.length > 0) {
        if (pile.length >= 2) {
          const underCard = pile[pile.length - 2];
          const underEl = this.createCardEl(underCard, { zone: 'foundation', index: i }, 0);
          underEl.style.pointerEvents = 'none';
          slot.appendChild(underEl);
        }
        const topCard = pile[pile.length - 1];
        slot.appendChild(this.createCardEl(topCard, { zone: 'foundation', index: i }, 0));
      } else if (this.activeHint?.to.zone === 'foundation' && this.activeHint.to.index === i) {
        slot.classList.add('hint-glow');
      }
      slot.addEventListener('click', (e) => {
        if (e.target === slot) this.handleSlotClick({ zone: 'foundation', index: i });
      });
      foundGroup.appendChild(slot);
    }

    topRow.appendChild(fcGroup);
    topRow.appendChild(foundGroup);
    this.tableEl.appendChild(topRow);

    const tableauRow = document.createElement('div');
    tableauRow.className = 'tableau-row';
    const cardW = Math.min(
      window.innerWidth * CARD_WIDTH_VW,
      window.innerHeight * CARD_WIDTH_VH,
      CARD_MAX_WIDTH_PX
    );
    const cardH = cardW * CARD_ASPECT_RATIO;
    const baseOverlap = Math.round(cardH * TABLEAU_OVERLAP_RATIO);
    const availableH = Math.max(cardH + 40, this.tableEl.clientHeight - cardH - 56);

    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const colEl = document.createElement('div');
      colEl.className = 'tableau-col';
      colEl.dataset.zone = 'tableau';
      colEl.dataset.index = String(colIdx);

      const col = this.ctrl.board.tableau[colIdx];
      let overlapPx = baseOverlap;
      if (col.length > 1 && (col.length - 1) * overlapPx + cardH > availableH) {
        overlapPx = Math.max(TABLEAU_MIN_OVERLAP_PX, Math.floor((availableH - cardH) / (col.length - 1)));
      }

      if (col.length === 0 && this.activeHint?.to.zone === 'tableau' && this.activeHint.to.index === colIdx) {
        const emptyHint = document.createElement('div');
        emptyHint.className = 'slot hint-glow';
        emptyHint.style.pointerEvents = 'none';
        colEl.appendChild(emptyHint);
      }

      const hintFromStart =
        this.activeHint?.from.zone === 'tableau' && this.activeHint.from.index === colIdx
          ? (this.activeHint.from.cardIndex ?? col.length - 1)
          : -1;
      const hintToIdx =
        this.activeHint?.to.zone === 'tableau' && this.activeHint.to.index === colIdx && col.length > 0
          ? col.length - 1
          : -1;

      col.forEach((card, cardIdx) => {
        if (cardIdx === hintFromStart) {
          const glow = document.createElement('div');
          glow.className = 'hint-stack-glow';
          glow.style.top = `${cardIdx * overlapPx}px`;
          glow.style.height = `${(col.length - 1 - cardIdx) * overlapPx + cardH}px`;
          colEl.appendChild(glow);
        }
        if (cardIdx === hintToIdx) {
          const glow = document.createElement('div');
          glow.className = 'hint-stack-glow';
          glow.style.top = `${cardIdx * overlapPx}px`;
          glow.style.height = `${cardH}px`;
          colEl.appendChild(glow);
        }
        const el = this.createCardEl(card, { zone: 'tableau', index: colIdx, cardIndex: cardIdx }, cardIdx * overlapPx);
        colEl.appendChild(el);
      });

      colEl.addEventListener('click', (e) => {
        if (e.target === colEl) this.handleSlotClick({ zone: 'tableau', index: colIdx });
      });

      tableauRow.appendChild(colEl);
    }
    this.tableEl.appendChild(tableauRow);

    this.updateStatus();
    this.resetIdleTimer();
  }

  private applyTheme(): void {
    const theme = FELT_THEMES[this.ctrl.options.feltTheme] ?? FELT_THEMES['classic-green'];
    document.documentElement.style.setProperty('--felt-bg', theme.bg);
  }

  private updateStatus(): void {
    this.statusLeftEl.textContent = `Juego #${this.ctrl.dealNumber}`;
    this.statusRightEl.textContent = `Cartas restantes: ${cardsLeft(this.ctrl.board)}`;
    this.undoBtn.disabled = !this.ctrl.canUndo();
  }

  private createCardEl(card: Card, loc: MoveLocation, topPx: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'card';
    el.dataset.cardId = card.id;
    if (loc.zone === 'tableau') {
      el.style.top = `${topPx}px`;
    }
    el.innerHTML = getCardSVG(card, this.ctrl.options.deckStyle);

    if (
      this.selected &&
      this.selected.zone === loc.zone &&
      this.selected.index === loc.index &&
      (loc.zone !== 'tableau' || (this.selected.cardIndex ?? -1) <= (loc.cardIndex ?? -1))
    ) {
      el.classList.add('selected');
    }

    if (loc.zone !== 'tableau' && this.activeHint && this.isHintMatch(loc)) {
      el.classList.add('hint-glow');
    }

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handleCardClick(loc);
    });

    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      void this.handleSmartMove(loc);
    });

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void this.handleSmartMove(loc);
    });

    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || loc.zone === 'foundation' || this.isAutoMoving) return;
      this.startDrag(e, loc, el);
    });

    return el;
  }

  private isHintMatch(loc: MoveLocation): boolean {
    if (!this.activeHint) return false;
    const { from, to } = this.activeHint;
    if (from.zone === loc.zone && from.index === loc.index) {
      if (loc.zone !== 'tableau' || (loc.cardIndex ?? -1) >= (from.cardIndex ?? -1)) return true;
    }
    if (to.zone === loc.zone && to.index === loc.index) {
      if (loc.zone !== 'tableau') return true;
      const col = this.ctrl.board.tableau[loc.index];
      if (col.length > 0 && loc.cardIndex === col.length - 1) return true;
    }
    return false;
  }

  private async handleCardClick(loc: MoveLocation): Promise<void> {
    if (this.isAutoMoving || this.ctrl.won) return;
    this.clearHint();

    if (!this.selected) {
      if (loc.zone === 'foundation') return;
      if (loc.zone === 'tableau') {
        const col = this.ctrl.board.tableau[loc.index];
        const runLen = getValidRunLength(col);
        const minIdx = col.length - runLen;
        if ((loc.cardIndex ?? col.length - 1) < minIdx) {
          SoundFX.invalid(this.ctrl.options.playSounds);
          this.showInvalidMoveToast('Solo puedes mover cartas que formen una secuencia descendente alternando colores.');
          return;
        }
      }
      this.selected = loc;
      this.render();
      return;
    }

    if (this.selected.zone === loc.zone && this.selected.index === loc.index && this.selected.cardIndex === loc.cardIndex) {
      this.selected = null;
      this.render();
      return;
    }

    const from = this.selected;
    this.selected = null;
    await this.tryMove(from, { zone: loc.zone, index: loc.index });
  }

  private async handleSlotClick(to: MoveLocation): Promise<void> {
    if (!this.selected || this.isAutoMoving || this.ctrl.won) return;
    this.clearHint();
    const from = this.selected;
    this.selected = null;
    await this.tryMove(from, to);
  }

  private async handleSmartMove(loc: MoveLocation): Promise<void> {
    if (this.isAutoMoving || this.ctrl.won || loc.zone === 'foundation') return;
    this.clearHint();
    this.selected = null;

    let card: Card | null = null;
    let isTopCard = true;
    if (loc.zone === 'freecell') {
      card = this.ctrl.board.freeCells[loc.index];
    } else if (loc.zone === 'tableau') {
      const col = this.ctrl.board.tableau[loc.index];
      const idx = loc.cardIndex ?? col.length - 1;
      if (col.length === 0 || idx < 0 || idx >= col.length) return;
      isTopCard = idx === col.length - 1;
      card = col[idx];
    }
    if (!card) return;

    // 1. Priority: Foundation (if single top card)
    if (isTopCard) {
      for (let f = 0; f < 4; f++) {
        if (canPlaceOnFoundation(card, this.ctrl.board.foundations[f])) {
          await this.tryMove(loc, { zone: 'foundation', index: f });
          return;
        }
      }
    }

    // 2. Priority: Empty freecell (if single top card from tableau)
    if (loc.zone === 'tableau' && isTopCard) {
      const emptyFc = this.ctrl.board.freeCells.findIndex((c) => c === null);
      if (emptyFc !== -1) {
        await this.tryMove(loc, { zone: 'freecell', index: emptyFc });
        return;
      }
    }

    // 3. Priority: Non-empty tableau column
    for (let c = 0; c < 8; c++) {
      if (loc.zone === 'tableau' && loc.index === c) continue;
      if (this.ctrl.board.tableau[c].length === 0) continue;
      const res = validateMove(this.ctrl.board, loc, { zone: 'tableau', index: c });
      if (res.valid) {
        await this.tryMove(loc, { zone: 'tableau', index: c });
        return;
      }
    }

    // 4. Priority: Empty tableau column (productive moves only)
    for (let c = 0; c < 8; c++) {
      if (this.ctrl.board.tableau[c].length > 0) continue;
      if (loc.zone === 'tableau' && (loc.cardIndex ?? 0) === 0) continue;
      const res = validateMove(this.ctrl.board, loc, { zone: 'tableau', index: c });
      if (res.valid) {
        await this.tryMove(loc, { zone: 'tableau', index: c });
        return;
      }
    }

    SoundFX.invalid(this.ctrl.options.playSounds);
    this.showInvalidMoveToast('No hay ningún movimiento válido disponible para esa carta.');
  }

  private startDrag(e: PointerEvent, loc: MoveLocation, sourceEl: HTMLElement): void {
    const validation = validateMove(
      this.ctrl.board,
      loc,
      loc.zone === 'tableau' ? { zone: 'tableau', index: loc.index } : loc
    );
    // Validate that the clicked card/sub-stack is movable (e.g. valid run)
    if (loc.zone === 'tableau') {
      const col = this.ctrl.board.tableau[loc.index];
      const runLen = getValidRunLength(col);
      if ((loc.cardIndex ?? col.length - 1) < col.length - runLen) return;
    } else if (!validation.valid && loc.zone === 'freecell' && !this.ctrl.board.freeCells[loc.index]) {
      return;
    }

    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    let dragContainer: HTMLElement | null = null;
    const rect = sourceEl.getBoundingClientRect();
    const offsetX = startX - rect.left;
    const offsetY = startY - rect.top;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) > 6) {
        dragging = true;
        this.selected = null;
        this.clearHint();
        dragContainer = document.createElement('div');
        dragContainer.className = 'dragging-stack';
        dragContainer.style.width = `${rect.width}px`;

        if (loc.zone === 'freecell') {
          const card = this.ctrl.board.freeCells[loc.index]!;
          const clone = this.createCardEl(card, loc, 0);
          dragContainer.appendChild(clone);
          sourceEl.style.visibility = 'hidden';
        } else if (loc.zone === 'tableau') {
          const col = this.ctrl.board.tableau[loc.index];
          const startIdx = loc.cardIndex ?? col.length - 1;
          const overlapPx = col.length > 1 ? Math.max(TABLEAU_MIN_OVERLAP_PX, Math.round(rect.height * TABLEAU_OVERLAP_RATIO)) : 0;
          const colEl = sourceEl.parentElement!;
          const cardEls = colEl.querySelectorAll<HTMLElement>('.card');
          for (let i = startIdx; i < col.length; i++) {
            const clone = this.createCardEl(col[i], loc, (i - startIdx) * overlapPx);
            dragContainer.appendChild(clone);
            const orig = cardEls[i];
            if (orig) orig.style.visibility = 'hidden';
          }
        }
        document.body.appendChild(dragContainer);
      }

      if (dragging && dragContainer) {
        dragContainer.style.left = `${ev.clientX - offsetX}px`;
        dragContainer.style.top = `${ev.clientY - offsetY}px`;
      }
    };

    const onUp = async () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);

      if (!dragging || !dragContainer) return;
      const dragRect = (dragContainer.firstElementChild ?? dragContainer).getBoundingClientRect();
      const target = this.findBestDropTarget(dragRect, loc);

      if (target) {
        dragContainer.remove();
        await this.tryMove(loc, target, false);
        return;
      }

      if (this.ctrl.options.showAnimations) {
        const container = dragContainer;
        container.style.transition = `left ${MOVE_ANIMATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1), top ${MOVE_ANIMATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
        container.style.left = `${rect.left}px`;
        container.style.top = `${rect.top}px`;
        window.setTimeout(() => {
          container.remove();
          this.render();
        }, MOVE_ANIMATION_MS + 20);
      } else {
        dragContainer.remove();
        this.render();
      }
    };

    const onCancel = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      dragContainer?.remove();
      if (dragging) this.render();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  }

  private findBestDropTarget(dragRect: DOMRect, loc: MoveLocation): MoveLocation | null {
    let bestTarget: MoveLocation | null = null;
    let bestArea = 0;

    const zones = this.tableEl.querySelectorAll<HTMLElement>('[data-zone]');
    zones.forEach((zoneEl) => {
      const zone = zoneEl.dataset.zone as MoveLocation['zone'];
      const index = Number.parseInt(zoneEl.dataset.index ?? '0', 10);
      if (zone === loc.zone && index === loc.index) return;

      const candidate: MoveLocation = { zone, index };
      if (!validateMove(this.ctrl.board, loc, candidate).valid) return;

      const r = zoneEl.getBoundingClientRect();
      const overlapX = Math.max(0, Math.min(dragRect.right, r.right) - Math.max(dragRect.left, r.left));
      const overlapY = Math.max(0, Math.min(dragRect.bottom, r.bottom) - Math.max(dragRect.top, r.top));
      const area = overlapX * overlapY;
      if (area > bestArea) {
        bestArea = area;
        bestTarget = candidate;
      }
    });

    return bestTarget;
  }

  private async tryMove(from: MoveLocation, to: MoveLocation, animate = true): Promise<void> {
    const validation = validateMove(this.ctrl.board, from, to);
    if (!validation.valid) {
      SoundFX.invalid(this.ctrl.options.playSounds);
      if (validation.reason) {
        this.showInvalidMoveToast(validation.reason);
      }
      this.render();
      return;
    }

    const prevRects = animate && this.ctrl.options.showAnimations ? this.captureCardRects() : null;
    const ok = await this.ctrl.makeMove(from, to);
    if (!ok) {
      SoundFX.invalid(this.ctrl.options.playSounds);
      this.render();
      return;
    }
    this.hideInvalidMoveToast();

    if (to.zone === 'foundation') {
      SoundFX.cardToFoundation(this.ctrl.options.playSounds);
    } else {
      SoundFX.cardMove(this.ctrl.options.playSounds);
    }

    if (prevRects) {
      this.renderWithAnimation(prevRects);
    } else {
      this.render();
    }
    await this.runSafeAutoMoves();

    if (this.ctrl.won) {
      this.handleWin();
      return;
    }

    if (this.ctrl.isDeadlocked()) {
      showNoMoreMovesDialog(
        this.ctrl.canUndo(),
        () => void this.undo(),
        () => void this.restartDeal()
      );
    }
  }

  private async runSafeAutoMoves(): Promise<void> {
    this.isAutoMoving = true;
    this.skipAutoMoveDelay = false;
    try {
      while (!this.ctrl.won) {
        const prevRects =
          this.ctrl.options.showAnimations && !this.skipAutoMoveDelay ? this.captureCardRects() : null;
        const moved = this.ctrl.stepSafeAutoMove();
        if (!moved) break;
        SoundFX.cardToFoundation(this.ctrl.options.playSounds);
        if (prevRects) {
          this.renderWithAnimation(prevRects);
        } else {
          this.render();
        }
        if (!this.skipAutoMoveDelay) {
          const delay = this.ctrl.options.showAnimations ? AUTO_MOVE_DELAY_MS : 25;
          await new Promise((r) => setTimeout(r, delay));
        }
      }
      await this.ctrl.persist();
    } finally {
      this.isAutoMoving = false;
      this.skipAutoMoveDelay = false;
    }
  }

  public async undo(): Promise<void> {
    if (this.isAutoMoving) return;
    this.clearHint();
    this.selected = null;
    const prevRects = this.ctrl.options.showAnimations ? this.captureCardRects() : null;
    const ok = await this.ctrl.undo();
    if (ok) {
      SoundFX.undo(this.ctrl.options.playSounds);
      if (prevRects) {
        this.renderWithAnimation(prevRects);
      } else {
        this.render();
      }
    }
  }

  public async restartDeal(): Promise<void> {
    this.stopVictory();
    this.clearHint();
    this.selected = null;
    await this.ctrl.restartCurrentDeal();
    this.renderWithDealAnimation();
  }

  public showHint(auto = false): void {
    if (this.ctrl.won || this.isAutoMoving) return;
    const hints = getHints(this.ctrl.board);
    if (hints.length === 0) {
      if (!auto) {
        showNoMoreMovesDialog(
          this.ctrl.canUndo(),
          () => void this.undo(),
          () => void this.restartDeal()
        );
      }
      return;
    }
    if (auto) {
      this.hintIndex = 0;
    } else {
      this.hintIndex = this.activeHint ? (this.hintIndex + 1) % hints.length : 0;
    }
    this.activeHint = hints[this.hintIndex];
    this.render();
  }

  public async executeActiveHint(): Promise<void> {
    if (!this.activeHint) return;
    const { from, to } = this.activeHint;
    this.clearHint();
    await this.tryMove(from, to);
  }

  public clearHint(): void {
    this.activeHint = null;
    this.hintIndex = 0;
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (!this.ctrl.options.showIdleHints || this.ctrl.won) return;
    this.idleTimer = window.setTimeout(() => {
      if (!this.activeHint && !this.ctrl.won) {
        this.showHint(true);
      }
    }, HINT_IDLE_MS);
  }

  private handleWin(): void {
    SoundFX.win(this.ctrl.options.playSounds);
    this.stopVictory();

    const openVictoryModal = () => {
      if (this.victoryTimer !== null) {
        window.clearTimeout(this.victoryTimer);
        this.victoryTimer = null;
      }
      if (document.querySelector('.modal-backdrop')) return;
      this.showVictoryDialogIfWon();
    };

    if (!this.ctrl.options.showAnimations) {
      openVictoryModal();
      return;
    }

    const foundationRects = Array.from(
      this.tableEl.querySelectorAll<HTMLElement>('.foundation-slot')
    ).map((el) => el.getBoundingClientRect());

    this.stopCascade = startVictoryCascade({
      deckStyle: this.ctrl.options.deckStyle,
      foundations: this.ctrl.board.foundations,
      foundationRects,
      onSkip: () => {
        this.stopCascade = null;
        openVictoryModal();
      }
    });
    this.victoryTimer = window.setTimeout(() => {
      this.victoryTimer = null;
      openVictoryModal();
    }, VICTORY_DIALOG_DELAY_MS);
  }

  public showVictoryDialogIfWon(): void {
    if (!this.ctrl.won) return;
    showVictoryDialog(
      this.ctrl.dealNumber,
      this.ctrl.stats.currentStreak,
      async () => {
        this.stopVictory();
        await this.ctrl.startNewDeal();
        this.renderWithDealAnimation();
      },
      () => {
        this.stopVictory();
      }
    );
  }

  public stopVictory(): void {
    if (this.victoryTimer !== null) {
      window.clearTimeout(this.victoryTimer);
      this.victoryTimer = null;
    }
    if (this.stopCascade) {
      this.stopCascade();
      this.stopCascade = null;
    }
  }

  private showInvalidMoveToast(reason: string): void {
    this.hideInvalidMoveToast();
    const toast = document.createElement('div');
    toast.className = 'invalid-toast';
    toast.innerHTML = `
      <button class="invalid-toast-close" type="button" aria-label="Cerrar">×</button>
      <div class="invalid-toast-title">Movimiento inválido</div>
      <p class="invalid-toast-body">${reason}</p>
    `;
    toast.querySelector('.invalid-toast-close')?.addEventListener('click', () => this.hideInvalidMoveToast());
    document.body.appendChild(toast);
    this.toastTimer = window.setTimeout(() => this.hideInvalidMoveToast(), 4500);
  }

  private hideInvalidMoveToast(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    document.querySelector('.invalid-toast')?.remove();
  }

  public renderWithDealAnimation(): void {
    this.render();
    if (!this.ctrl.options.showAnimations) return;

    const deckEl = document.createElement('div');
    deckEl.className = 'deal-deck';
    this.tableEl.appendChild(deckEl);

    const deckRect = deckEl.getBoundingClientRect();
    const originX = deckRect.left + deckRect.width / 2;
    const originY = deckRect.top + deckRect.height / 2;

    let maxDelay = 0;
    const cols = this.tableEl.querySelectorAll<HTMLElement>('.tableau-col');
    cols.forEach((colEl, colIdx) => {
      const cards = colEl.querySelectorAll<HTMLElement>('.card');
      cards.forEach((el, cardIdx) => {
        const dest = el.getBoundingClientRect();
        const dx = originX - (dest.left + dest.width / 2);
        const dy = originY - (dest.top + dest.height / 2);
        const dealOrder = cardIdx * 8 + colIdx;
        const delay = dealOrder * DEAL_STAGGER_MS;
        if (delay > maxDelay) maxDelay = delay;

        el.style.zIndex = String(600 + dealOrder);
        el.style.transition = 'none';
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        el.style.opacity = '0';

        const startTimer = window.setTimeout(() => {
          el.style.opacity = '1';
          el.style.transition = `transform ${DEAL_ANIMATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
          el.style.transform = 'translate3d(0, 0, 0)';
        }, delay);

        const endTimer = window.setTimeout(() => {
          el.style.transition = '';
          el.style.transform = '';
          el.style.zIndex = '';
          el.style.opacity = '';
        }, delay + DEAL_ANIMATION_MS + 30);

        this.dealTimers.push(startTimer, endTimer);
      });
    });

    const deckTimer = window.setTimeout(() => {
      deckEl.remove();
    }, maxDelay);
    this.dealTimers.push(deckTimer);
  }

  private captureCardRects(): Map<string, DOMRect> {
    const map = new Map<string, DOMRect>();
    this.tableEl.querySelectorAll<HTMLElement>('.card[data-card-id]').forEach((el) => {
      const id = el.dataset.cardId;
      if (id) map.set(id, el.getBoundingClientRect());
    });
    return map;
  }

  private renderWithAnimation(prevRects: Map<string, DOMRect>): void {
    this.render();
    if (!this.ctrl.options.showAnimations) return;

    const cards = this.tableEl.querySelectorAll<HTMLElement>('.card[data-card-id]');
    cards.forEach((el, domIdx) => {
      const id = el.dataset.cardId;
      if (!id) return;
      const prev = prevRects.get(id);
      if (!prev) return;
      const next = el.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.hypot(dx, dy) <= 2) return;

      const sx = prev.width / next.width;
      const sy = prev.height / next.height;
      el.style.zIndex = String(500 + domIdx);
      el.style.transformOrigin = 'top left';
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
      void el.offsetWidth;

      el.style.transition = `transform ${MOVE_ANIMATION_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
      el.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';

      window.setTimeout(() => {
        el.style.transition = '';
        el.style.transform = '';
        el.style.transformOrigin = '';
        el.style.zIndex = '';
      }, MOVE_ANIMATION_MS + 30);
    });
  }
}
