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

import { findAmazonLink, isbn10to13, parseAmazonUrl } from '@/lib/amazon';

describe('liens Amazon', () => {
  it('convertit ISBN-10 en ISBN-13', () => {
    expect(isbn10to13('2877068161')).toBe('9782877068161');
    expect(isbn10to13('207036822X')).toBe('9782070368228');
  });
  it('lit ISBN et titre d’une fiche Amazon', () => {
    const r = parseAmazonUrl('https://www.amazon.fr/V%C3%A9rit%C3%A9-sur-laffaire-Harry-Quebert/dp/2877068161/ref=sr_1_1?k=x');
    expect(r.isbn).toBe('9782877068161');
    expect(r.title).toBe('Vérité sur laffaire Harry Quebert');
    expect(parseAmazonUrl('https://www.amazon.fr/dp/B0CXYZ1234').isbn).toBeUndefined();
  });
  it('trouve le lien dans un texte partagé', () => {
    expect(findAmazonLink('Regarde ce livre : https://amzn.eu/d/abc123 !')).toBe('https://amzn.eu/d/abc123');
    expect(findAmazonLink('Harry Quebert')).toBeUndefined();
  });
});
