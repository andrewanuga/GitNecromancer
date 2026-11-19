import type { GraveyardSnapshot } from '../../core/types';
import { nextLegacyCrypt } from './nextLegacyCrypt';
import { stripeCatacombs } from './stripeCatacombs';
import { tailwindGraveyard } from './tailwindGraveyard';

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
