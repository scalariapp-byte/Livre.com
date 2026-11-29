import { describe, expect, it } from 'vitest';
import { cleanLine, scoreMatch, tokens } from '@/lib/coverOcr';

describe('reconnaissance de couverture', () => {
  it('nettoie les lignes lues', () => {
    expect(cleanLine('  La Vérité sur | l’affaire  ')).toBe('La Vérité sur l’affaire');
    expect(cleanLine('~~ 12 // ..')).toBe('');
  });
  it('retrouve le bon livre parmi les résultats', () => {
    const words = tokens('JOËL DICKER\nLA VÉRITÉ SUR\nL’AFFAIRE HARRY QUEBERT\nroman');
    const good = scoreMatch({ title: 'La Vérité sur l’affaire Harry Quebert', authors: ['Joël Dicker'] }, words);
    const bad = scoreMatch({ title: 'Le Livre des Baltimore', authors: ['Joël Dicker'] }, words);
    expect(good).toBeGreaterThanOrEqual(1);
    expect(bad).toBeLessThan(0.5);
  });
});
