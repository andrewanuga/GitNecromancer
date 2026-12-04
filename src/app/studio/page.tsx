import type { Metadata } from 'next';
import { GitNecromancerStudio } from '@/ui/GitNecromancerStudio';

export const metadata: Metadata = {
  title: 'Graveyard Studio — GitNecromancer',
  description:
    'Interactive codebase graveyard explorer and Kiro MCP dead-code resurrection console.',
};

export default function StudioPage() {
  return <GitNecromancerStudio />;
}
