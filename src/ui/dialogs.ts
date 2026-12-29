import { GameController } from '../engine/game';
import { MAX_DEAL, MIN_DEAL, UNSOLVABLE_DEALS } from '../engine/rng';
import { DeckStyle, FeltTheme } from '../engine/types';
import { FELT_THEMES } from './constants';

function createModal(
  title: string,
  bodyHTML: string,
  buttons: Array<{ label: string; primary?: boolean; onClick: (close: () => void) => void }>,
  onDismiss?: () => void
): () => void {
  const existing = document.querySelector('.modal-backdrop');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const win = document.createElement('div');
  win.className = 'modal-window';

  const titlebar = document.createElement('div');
  titlebar.className = 'modal-titlebar';
  titlebar.innerHTML = `<span>${title}</span>`;

  const closeX = document.createElement('button');
  closeX.className = 'modal-close-x';
  closeX.textContent = '×';
  titlebar.appendChild(closeX);

  const body = document.createElement('div');
  body.className = 'modal-body';
  body.innerHTML = bodyHTML;

  const footer = document.createElement('div');
  footer.className = 'modal-footer';

  const close = () => {
    backdrop.remove();
  };

  closeX.addEventListener('click', () => {
    close();
    onDismiss?.();
  });

  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.className = `win-btn${b.primary ? ' primary' : ''}`;
    btn.textContent = b.label;
    btn.addEventListener('click', () => b.onClick(close));
    footer.appendChild(btn);
  }

  win.appendChild(titlebar);
  win.appendChild(body);
  win.appendChild(footer);
  backdrop.appendChild(win);
  document.body.appendChild(backdrop);

  return close;
}

/**
 * Grandma-safe "No More Moves" dialog:
 * NEVER offers "New Game" (which would cause an accidental loss).
 * Only offers "Undo last move" and "Restart this deal (no loss)".
 */
export function showNoMoreMovesDialog(
  canUndo: boolean,
  onUndo: () => void,
  onRestartDeal: () => void
): void {
  const buttons: Array<{ label: string; primary?: boolean; onClick: (close: () => void) => void }> = [];
  if (canUndo) {
    buttons.push({
      label: 'Deshacer último movimiento',
      primary: true,
      onClick: (close) => {
        close();
        onUndo();
      }
    });
  }
  buttons.push({
    label: 'Reiniciar este reparto',
    primary: !canUndo,
    onClick: (close) => {
      close();
      onRestartDeal();
    }
  });

  createModal(
    'Sin más movimientos',
    `<p style="margin:0 0 8px;">No quedan movimientos válidos disponibles en este punto.</p>
     <p style="margin:0;color:#444;">Puedes rehacer tu última jugada o reiniciar este mismo reparto.</p>`,
    buttons
  );
}

export function showNewGameConfirmDialog(
  onRestartSame: () => void,
  onNewDealWithLoss: () => void
): void {
  createModal(
    'Partida en curso',
    `<p style="margin:0 0 8px;">Tienes una partida abierta sin terminar.</p>
     <p style="margin:0;color:#444;">Si cambias a un reparto diferente ahora, contará como derrota y reiniciará tu racha. Si prefieres mantener tu racha al <strong>100%</strong>, puedes reiniciar este mismo reparto.</p>`,
    [
      {
        label: 'Seguir jugando',
        primary: true,
        onClick: (close) => close()
      },
      {
        label: 'Reiniciar este reparto',
        onClick: (close) => {
          close();
          onRestartSame();
        }
      },
      {
        label: 'Cambiar de reparto (cuenta derrota)',
        onClick: (close) => {
          close();
          onNewDealWithLoss();
        }
      }
    ]
  );
}

export function showStatisticsDialog(ctrl: GameController, onRefresh: () => void): void {
  const { stats } = ctrl;
  const pct = ctrl.getWinPercentage();

  const html = `
    <div class="stats-grid">
      <span>Partidas jugadas:</span><strong>${stats.gamesPlayed}</strong>
      <span>Partidas ganadas:</span><strong>${stats.gamesWon}</strong>
      <span>Porcentaje de victorias:</span><strong>${pct}%</strong>
      <div class="stats-divider"></div>
      <span>Racha ganadora más larga:</span><strong>${stats.longestWinStreak}</strong>
      <span>Racha perdedora más larga:</span><strong>${stats.longestLoseStreak}</strong>
      <span>Racha actual:</span><strong>${stats.currentStreak}</strong>
    </div>
    ${
      !ctrl.streakImported
        ? `<div style="margin-top:10px;padding:10px;background:#e6f0fa;border:1px solid #99c2e8;border-radius:3px;">
             <div style="font-size:0.85em;margin-bottom:8px;">¿Vienes de otro computador? Puedes importar tu racha anterior <strong>una sola vez</strong>:</div>
             <div style="display:flex;gap:10px;align-items:center;">
               <input id="importStreakInput" type="number" min="0" max="999999" placeholder="Ej. 1713" style="width:160px;" />
               <button id="importStreakBtn" class="win-btn primary" type="button">Importar racha</button>
             </div>
           </div>`
        : ''
    }
  `;

  createModal('Estadísticas de Carta Blanca', html, [
    {
      label: 'Reiniciar',
      onClick: (close) => {
        close();
        createModal(
          'Reiniciar estadísticas',
          '<p style="margin:0;">¿Seguro que deseas poner todas las estadísticas en 0?</p>',
          [
            { label: 'Cancelar', primary: true, onClick: (c) => c() },
            {
              label: 'Sí, reiniciar',
              onClick: async (c) => {
                await ctrl.resetStats();
                c();
                onRefresh();
              }
            }
          ]
        );
      }
    },
    {
      label: 'Cerrar',
      primary: true,
      onClick: (close) => close()
    }
  ]);

  if (!ctrl.streakImported) {
    const btn = document.getElementById('importStreakBtn');
    const input = document.getElementById('importStreakInput') as HTMLInputElement | null;
    btn?.addEventListener('click', async () => {
      const val = Number.parseInt(input?.value ?? '', 10);
      if (!Number.isInteger(val) || val < 0) return;
      const ok = await ctrl.importStreakOnce(val);
      if (ok) {
        onRefresh();
        showStatisticsDialog(ctrl, onRefresh);
      }
    });
  }
}

export function showOptionsDialog(ctrl: GameController, onApply: () => void): void {
  const { options } = ctrl;
  const html = `
    <label class="option-row"><input type="checkbox" id="optAnim" ${options.showAnimations ? 'checked' : ''} /> Mostrar animaciones</label>
    <label class="option-row"><input type="checkbox" id="optSound" ${options.playSounds ? 'checked' : ''} /> Reproducir sonidos</label>
    <label class="option-row"><input type="checkbox" id="optHints" ${options.showIdleHints ? 'checked' : ''} /> Mostrar pistas automáticas (brillo tenue)</label>
  `;

  createModal('Opciones', html, [
    { label: 'Cancelar', onClick: (close) => close() },
    {
      label: 'Aceptar',
      primary: true,
      onClick: async (close) => {
        const showAnimations = (document.getElementById('optAnim') as HTMLInputElement).checked;
        const playSounds = (document.getElementById('optSound') as HTMLInputElement).checked;
        const showIdleHints = (document.getElementById('optHints') as HTMLInputElement).checked;
        await ctrl.updateOptions({ showAnimations, playSounds, showIdleHints });
        close();
        onApply();
      }
    }
  ]);
}

export function showAppearanceDialog(ctrl: GameController, onApply: () => void): void {
  const { deckStyle, feltTheme } = ctrl.options;
  const html = `
    <div style="margin-bottom:12px;">
      <div style="font-weight:600;margin-bottom:6px;">Diseño de cartas:</div>
      <label class="option-row"><input type="radio" name="deckStyle" value="classic" ${deckStyle === 'classic' ? 'checked' : ''} /> Clásico (por defecto)</label>
      <label class="option-row"><input type="radio" name="deckStyle" value="hearts" ${deckStyle === 'hearts' ? 'checked' : ''} /> Corazones (Hearts)</label>
      <label class="option-row"><input type="radio" name="deckStyle" value="seasons" ${deckStyle === 'seasons' ? 'checked' : ''} /> Estaciones (Seasons)</label>
    </div>
    <div>
      <div style="font-weight:600;margin-bottom:6px;">Tapete de la mesa:</div>
      ${(Object.keys(FELT_THEMES) as FeltTheme[])
        .map(
          (key) =>
            `<label class="option-row"><input type="radio" name="feltTheme" value="${key}" ${feltTheme === key ? 'checked' : ''} /> ${FELT_THEMES[key].label}</label>`
        )
        .join('')}
    </div>
  `;

  createModal('Cambiar apariencia', html, [
    { label: 'Cancelar', onClick: (close) => close() },
    {
      label: 'Aceptar',
      primary: true,
      onClick: async (close) => {
        const selectedDeck = (document.querySelector('input[name="deckStyle"]:checked') as HTMLInputElement)?.value as DeckStyle;
        const selectedFelt = (document.querySelector('input[name="feltTheme"]:checked') as HTMLInputElement)?.value as FeltTheme;
        await ctrl.updateOptions({ deckStyle: selectedDeck, feltTheme: selectedFelt });
        close();
        onApply();
      }
    }
  ]);
}

export function showSelectGameDialog(onSelect: (dealNumber: number) => void): void {
  const html = `
    <p style="margin:0 0 8px;">Escribe un número de juego entre <strong>${MIN_DEAL}</strong> y <strong>${MAX_DEAL.toLocaleString('es-ES')}</strong>:</p>
    <input id="dealNumberInput" type="number" min="${MIN_DEAL}" max="${MAX_DEAL}" value="1" style="width:100%;" />
    <div id="dealWarning" style="margin-top:8px;font-size:0.85em;color:#b71c1c;display:none;">
      Aviso: este número corresponde a uno de los 8 repartos conocidos sin solución posible.
    </div>
  `;

  createModal('Seleccionar juego', html, [
    { label: 'Cancelar', onClick: (close) => close() },
    {
      label: 'Aceptar',
      primary: true,
      onClick: (close) => {
        const input = document.getElementById('dealNumberInput') as HTMLInputElement;
        const val = Number.parseInt(input.value, 10);
        if (Number.isInteger(val) && val >= MIN_DEAL && val <= MAX_DEAL) {
          close();
          onSelect(val);
        }
      }
    }
  ]);

  const input = document.getElementById('dealNumberInput') as HTMLInputElement | null;
  const warn = document.getElementById('dealWarning');
  input?.addEventListener('input', () => {
    const val = Number.parseInt(input.value, 10);
    if (warn) {
      warn.style.display = UNSOLVABLE_DEALS.has(val) ? 'block' : 'none';
    }
  });
}

export function showVictoryDialog(
  dealNumber: number,
  streak: number,
  onPlayAgain: () => void,
  onDismiss?: () => void
): void {
  createModal(
    '¡Felicidades!',
    `<p style="margin:0 0 8px;font-size:1.1em;"><strong>¡Ganaste la partida #${dealNumber}!</strong></p>
     <p style="margin:0;color:#333;">Racha actual: <strong>${streak}</strong> victorias seguidas (100%).</p>`,
    [
      {
        label: 'Jugar otra partida',
        primary: true,
        onClick: (close) => {
          close();
          onPlayAgain();
        }
      }
    ],
    onDismiss
  );
}

export function showHelpDialog(): void {
  createModal(
    'Ayuda de Carta Blanca',
    `<p style="margin:0 0 8px;"><strong>Objetivo:</strong> Ordenar las 52 cartas en las 4 bases superiores (del As al Rey, por pinta).</p>
     <ul style="margin:0 0 8px;padding-left:18px;">
       <li>En las columnas inferiores, apila cartas en orden descendente alternando rojo y negro.</li>
       <li>Las 4 celdas libres (arriba a la izquierda) guardan temporalmente una carta cada una.</li>
       <li>Doble clic o clic derecho en una carta la envía automáticamente a su base o a una celda libre disponible.</li>
     </ul>
     <p style="margin:0 0 6px;"><strong>Atajos:</strong></p>
     <ul style="margin:0;padding-left:22px;">
       <li><code>Ctrl+Z</code>: Deshacer jugada</li>
       <li><code>H</code>: Mostrar pista (presiona varias veces para rotar)</li>
       <li><code>Enter</code>: Ejecutar la pista activa</li>
       <li><code>F2</code>: Nuevo juego</li>
       <li><code>F3</code>: Seleccionar juego</li>
       <li><code>F4</code>: Estadísticas</li>
       <li><code>F5</code>: Opciones</li>
       <li><code>F7</code>: Cambiar apariencia</li>
     </ul>`,
    [{ label: 'Cerrar', primary: true, onClick: (close) => close() }]
  );
}
