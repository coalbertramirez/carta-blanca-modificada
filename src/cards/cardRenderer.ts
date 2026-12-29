import { Card, DeckStyle } from '../engine/types';

const sharedMods = import.meta.glob('../assets/decks/shared/*.png', { eager: true, import: 'default' }) as Record<string, string>;
const classicMods = import.meta.glob('../assets/decks/classic/*.png', { eager: true, import: 'default' }) as Record<string, string>;
const heartsMods = import.meta.glob('../assets/decks/hearts/*.png', { eager: true, import: 'default' }) as Record<string, string>;
const seasonsMods = import.meta.glob('../assets/decks/seasons/*.png', { eager: true, import: 'default' }) as Record<string, string>;

function toMap(mods: Record<string, string>): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [p, url] of Object.entries(mods)) {
    const id = p.split('/').pop()!.replace('.png', '');
    map[id] = url;
  }
  return map;
}

const SHARED = toMap(sharedMods);
const COURTS: Record<DeckStyle, Record<string, string>> = {
  classic: toMap(classicMods),
  hearts: toMap(heartsMods),
  seasons: toMap(seasonsMods)
};

export function getCardImageUrl(card: Card, deckStyle: DeckStyle): string {
  return card.rank >= 11 ? COURTS[deckStyle]?.[card.id] ?? COURTS.classic[card.id] : SHARED[card.id];
}

export function getCardSVG(card: Card, deckStyle: DeckStyle): string {
  const url = getCardImageUrl(card, deckStyle);
  return `<img class="card-img" src="${url}" alt="${card.id}" draggable="false" />`;
}
