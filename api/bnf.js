// Relais vers le catalogue de la BnF (pas d'accès direct depuis le navigateur : CORS).
// Recherches acceptées : ?isbn=… ou ?title=…&author=…
const clean = (t) => String(t || '').replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

export default async function handler(req, res) {
  let cql;
  const isbn = String(req.query.isbn || '').replace(/[^0-9X]/gi, '');
  if (isbn) {
    if (!/^(97[89])?\d{9}[\dX]$/i.test(isbn)) return res.status(400).send('ISBN invalide');
    cql = `bib.isbn adj "${isbn}"`;
  } else {
    const title = clean(req.query.title);
    const author = clean(req.query.author);
    if (title.length < 2) return res.status(400).send('Titre manquant');
    cql = `bib.title all "${title}"${author ? ` and bib.author all "${author}"` : ''} and bib.doctype any "a"`;
  }
  const url = `https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&query=${encodeURIComponent(cql)}&recordSchema=dublincore&maximumRecords=5`;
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
