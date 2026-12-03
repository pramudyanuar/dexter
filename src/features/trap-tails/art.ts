import original from './atlas.json';
import extras from './party-atlas.json';
import roster from './roster-atlas.json';
import traps from './trap-atlas.json';

export const seatsArt = [
  { name: 'Miso', color: '#59b9a5', prefix: '', face: 'head', mark: '1' },
  {
    name: 'Pip',
    color: '#ecab65',
    prefix: 'fox-',
    face: 'fox-head',
    mark: '2',
  },
  {
    name: 'Nori',
    color: '#a5c7ee',
    prefix: 'nori-',
    face: 'nori-head',
    mark: '3',
  },
  {
    name: 'Koko',
    color: '#e9b5d6',
    prefix: 'koko-',
    face: 'koko-head',
    mark: '4',
  },
  {
    name: 'Juniper',
    color: '#d4cf7f',
    prefix: 'nori-',
    face: 'nori-head',
    mark: '5',
    tint: '#dbd38a',
  },
  {
    name: 'Sorrel',
    color: '#f19a9f',
    prefix: '',
    face: 'head',
    mark: '6',
    tint: '#f9aeb2',
  },
] as const;

export const wardrobe = [
  { label: 'Original', color: null },
  { label: 'Mint badge', color: '#6df1cc' },
  { label: 'Peach badge', color: '#ff9979' },
  { label: 'Lilac badge', color: '#d3a2ff' },
] as const;

export const artSheets = [
  { ...original, file: '/games/trap-tails/cutouts.webp' },
  { ...extras, file: '/games/trap-tails/party-cutouts.webp' },
  { ...roster, file: '/games/trap-tails/roster-cutouts.webp' },
  { ...traps, file: '/games/trap-tails/trap-cutouts.webp' },
] as const;

export function spriteFrame(name: string) {
  const index = artSheets.findIndex((sheet) =>
    Object.hasOwn(sheet.frames, name),
  );
  const sheet = artSheets[index];
  const [x, y, w, h] = (sheet.frames as Record<string, number[]>)[name];
  return { index, x, y, w, h, size: sheet.size, file: sheet.file };
}
