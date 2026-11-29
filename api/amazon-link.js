// Déplie un lien court Amazon (amzn.eu/d/…) en adresse complète, pour en lire l'ISBN.
// Ne lit aucune page : suit seulement les redirections (en-tête Location).
const ALLOWED = /^(?:www\.)?(?:amzn\.[a-z]{2,4}|a\.co|amazon\.[a-z.]{2,8})$/i;

export default async function handler(req, res) {
  let url;
  try {
    url = new URL(String(req.query.url || ''));
  } catch {
    return res.status(400).json({ error: 'URL invalide' });
  }
  if (url.protocol !== 'https:' || !ALLOWED.test(url.hostname)) return res.status(400).json({ error: 'Lien non Amazon' });
  let current = url.href;
  for (let i = 0; i < 6; i++) {
    const r = await fetch(current, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' } }).catch(() => null);
    const loc = r && r.headers.get('location');
    if (!loc) break;
    const next = new URL(loc, current);
    if (!ALLOWED.test(next.hostname)) break;
    current = next.href;
    if (/\/(dp|gp\/product)\//.test(next.pathname)) break;
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).json({ url: current });
}
