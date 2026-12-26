# Carta Blanca (FreeCell) — Edición Especial

Versión ligera de escritorio de **Carta Blanca (FreeCell)** inspirada en Windows 7, 100% en español, diseñada para evitar pérdidas accidentales de racha.

## Mejoras incluidas
- **Guardado automático continuo:** guarda la partida en disco al iniciar cada reparto y tras cada jugada para retomar siempre donde quedaste.
- **Diálogo "Sin más movimientos" seguro:** no muestra botón de "Nuevo juego"; solo permite **Deshacer último movimiento** o **Reiniciar este reparto (sin derrota)**.
- **Importación única de racha:** en **Estadísticas (`F4`)** permite ingresar la racha anterior (ej. `1713`) una sola vez y luego queda bloqueado.
- **Repartos siempre resolubles:** excluye automáticamente los 8 repartos imposibles conocidos de Windows 7 al iniciar partidas aleatorias.
- **Mazo "Estaciones" (Windows 7) + "Clásico":** seleccionables en **Cambiar apariencia (`F7`)**.

## Cómo probar en Mac
```bash
npm install
npm run dev
```

## Cómo compilar instalador
- **Para Mac (`.dmg`):**
  ```bash
  npm run build:mac
  ```
- **Para Windows (`.exe` instalador y portable):**
  - En una PC con Windows: `npm run build:win`
  - O desde GitHub Actions usando el flujo `.github/workflows/build-windows.yml`.
