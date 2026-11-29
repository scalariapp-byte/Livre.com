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

import { parseBnf } from '@/lib/bookApi';

describe('catalogue BnF', () => {
  it('lit une notice Dublin Core', () => {
    const xml = `<?xml version="1.0"?><srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/"><srw:records><srw:record><srw:recordData>
      <oai_dc:dc xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>La vérité sur l'affaire Harry Quebert : roman / Joël Dicker</dc:title>
        <dc:creator>Dicker, Joël (1985-....). Auteur du texte</dc:creator>
        <dc:publisher>Éditions de Fallois (Paris)</dc:publisher>
        <dc:date>2012</dc:date>
        <dc:format>1 vol. (670 p.) ; 23 cm</dc:format>
        <dc:language>fre</dc:language>
        <dc:subject>Roman policier</dc:subject>
      </oai_dc:dc></srw:recordData></srw:record></srw:records></srw:searchRetrieveResponse>`;
    const [b] = parseBnf(xml, '9782877068161');
    expect(b.title).toBe("La vérité sur l'affaire Harry Quebert");
    expect(b.authors).toEqual(['Joël Dicker']);
    expect(b.pageCount).toBe(670);
    expect(b.publisher).toBe('Éditions de Fallois');
    expect(b.publishedYear).toBe('2012');
    expect(b.genre).toBeTruthy();
  });
});

import { cleanSummary, titleOverlap } from '@/lib/summary';

describe('résumé', () => {
  it('nettoie le HTML et coupe les textes trop longs', () => {
    expect(cleanSummary('<p>Un jeune écrivain enquête sur la disparition d&#39;une adolescente dans le New Hampshire.</p>')).toBe("Un jeune écrivain enquête sur la disparition d'une adolescente dans le New Hampshire.");
    expect(cleanSummary('Trop court')).toBeUndefined();
    const long = ('Phrase de test assez longue pour remplir. ').repeat(80);
    expect(cleanSummary(long)!.length).toBeLessThanOrEqual(1503);
  });
  it('compare les titres', () => {
    expect(titleOverlap('La Vérité sur l’affaire Harry Quebert', "La vérité sur l'affaire Harry Quebert (roman)")).toBe(1);
    expect(titleOverlap('Dune', 'Le Hobbit')).toBe(0);
  });
});

describe('résumé BnF', () => {
  it('lit le résumé de l’éditeur dans la notice', () => {
    const xml = `<r xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:oai_dc="http://www.openarchives.org/OAI/2.0/oai_dc/"><oai_dc:dc>
      <dc:title>Le livre des Baltimore / Joël Dicker</dc:title>
      <dc:description>Bibliogr. p. 470</dc:description>
      <dc:description>Jusqu'au jour du Drame, il y avait deux familles Goldman. Les Goldman-de-Baltimore et les Goldman-de-Montclair. Marcus raconte.</dc:description>
      <dc:identifier>ISBN 978-2-87706-947-1</dc:identifier></oai_dc:dc></r>`;
    const [b] = parseBnf(xml, '');
    expect(b.description).toMatch(/^Jusqu'au jour du Drame/);
    expect(b.isbn).toBe('9782877069471');
  });
});
