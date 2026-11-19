import type { GraveyardSnapshot } from '../../core/types.js';
import { nextLegacyCrypt } from './nextLegacyCrypt.js';
import { stripeCatacombs } from './stripeCatacombs.js';
import { tailwindGraveyard } from './tailwindGraveyard.js';

export const SHOWCASE_CRYPTS: GraveyardSnapshot[] = [
  nextLegacyCrypt,
  stripeCatacombs,
  tailwindGraveyard,
];

export function getShowcaseCryptById(id: string): GraveyardSnapshot | undefined {
  const normalized = id.trim().toLowerCase();
  return SHOWCASE_CRYPTS.find(
    (c) => c.id.toLowerCase() === normalized || c.repoFullName.toLowerCase() === normalized,
  );
}
