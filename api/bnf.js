// Relais vers le catalogue de la BnF (pas d'accès direct depuis le navigateur : CORS).
// Ne transmet que des recherches par ISBN.
export default async function handler(req, res) {
  const isbn = String(req.query.isbn || '').replace(/[^0-9X]/gi, '');
  if (!/^(97[89])?\d{9}[\dX]$/i.test(isbn)) return res.status(400).send('ISBN invalide');
  const query = encodeURIComponent(`bib.isbn adj "${isbn}"`);
  const url = `https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&query=${query}&recordSchema=dublincore&maximumRecords=3`;
  try {
    const r = await fetch(url, { headers: { Accept: 'application/xml' } });
    const body = await r.text();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.status(r.ok ? 200 : 502).send(body);
  } catch {
    res.status(502).send('BnF injoignable');
  }
}
