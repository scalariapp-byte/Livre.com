import type { Accent, ReadingStatus } from '@/types';

export const STATUS_META: Record<ReadingStatus, { label: string; short: string; tone: string }> = {
  reading: { label: 'En cours', short: 'En cours', tone: 'accent' },
  toread: { label: 'À lire', short: 'À lire', tone: 'blue' },
  wishlist: { label: 'Liste de souhaits', short: 'Souhait', tone: 'violet' },
  finished: { label: 'Terminé', short: 'Lu', tone: 'green' },
  abandoned: { label: 'Abandonné', short: 'Abandonné', tone: 'neutral' },
};

export const STATUS_ORDER: ReadingStatus[] = ['reading', 'toread', 'wishlist', 'finished', 'abandoned'];

export const GENRES = [
  'Roman',
  'Contemporain',
  'Classique',
  'Roman historique',
  'Feel-good',
  'Science-fiction',
  'Dystopie',
  'Fantasy',
  'Romantasy',
  'Fantastique',
  'Policier',
  'Thriller',
  'Romance',
  'New romance',
  'Dark romance',
  'Young adult',
  'Aventure',
  'Humour',
  'Nouvelles',
  'Horreur',
  'Biographie',
  'Témoignage',
  'Histoire',
  'Société',
  'Essai',
  'Philosophie',
  'Psychologie',
  'Développement personnel',
  'Spiritualité',
  'Santé & bien-être',
  'Business',
  'Sciences',
  'Poésie',
  'Théâtre',
  'BD & Manga',
  'Jeunesse',
  'Voyage',
  'Cuisine',
  'Sport',
  'Art',
  'Autre',
];

/** Correspondance des catégories renvoyées par les API (anglais) vers nos genres. */
const GENRE_MAP: [RegExp, string][] = [
  // Genres précis d'abord (ils contiennent souvent un mot plus général : « dark romance », « young adult »…)
  [/dark romance/i, 'Dark romance'],
  [/romantasy|romantic fantasy|fantasy romance/i, 'Romantasy'],
  [/new romance|new adult|contemporary romance|romance contemporaine/i, 'New romance'],
  [/young adult|\bya\b|adolescents?/i, 'Young adult'],
  [/dystop/i, 'Dystopie'],
  [/historical fiction|roman historique|fiction historique|historical romance/i, 'Roman historique'],
  [/feel[- ]good|uplifting/i, 'Feel-good'],
  // « Romans, nouvelles » (classement de bibliothèque) désigne la fiction en général : exclu.
  [/short stories|recueil de nouvelles|^nouvelles$/i, 'Nouvelles'],
  [/paranormal|surnaturel|supernatural|ghost|vampires?|loups?-garous?|werewol/i, 'Fantastique'],
  [/science[- ]fiction|sci-fi|space opera|cyberpunk/i, 'Science-fiction'],
  [/romance|love stor|\blove\b|roman d'amour|amour|romantic|chick lit/i, 'Romance'],
  [/fantasy|fantasie|magic|sword and sorcery|dragons?\b|fées?\b/i, 'Fantasy'],
  [/fantastique/i, 'Fantastique'],
  [/mystery|detective|crime|policier|enquête|polar|noir\b/i, 'Policier'],
  [/thriller|suspense|espionnage/i, 'Thriller'],
  [/horror|horreur|épouvante/i, 'Horreur'],
  [/comics|graphic novel|manga|bandes? dessinées?|\bbd\b/i, 'BD & Manga'],
  [/juvenile|children|young adult|jeunesse|enfants?\b/i, 'Jeunesse'],
  [/humou?r|comédie|comic novel|satire/i, 'Humour'],
  [/action (&|and) adventure|adventure|aventures?\b/i, 'Aventure'],
  [/biograph|autobiograph|memoir|mémoires/i, 'Biographie'],
  [/true story|témoignage|récit de vie|personal narrative/i, 'Témoignage'],
  [/religion|spiritualit|méditation|ésotér|bouddhis|christian/i, 'Spiritualité'],
  [/health|santé|fitness|nutrition|diet|régime|bien-être|wellness/i, 'Santé & bien-être'],
  [/sports?\b|football|running|cyclisme/i, 'Sport'],
  [/social science|sociolog|société|political|politique|current affairs|actualité/i, 'Société'],
  [/\bhistory\b|\bhistoire\b|historique/i, 'Histoire'],
  [/philosoph/i, 'Philosophie'],
  [/psycholog/i, 'Psychologie'],
  [/self-help|personal development|développement personnel/i, 'Développement personnel'],
  [/business|economics|management|finance|économie/i, 'Business'],
  [/\bsciences?\b|mathemat|physics|biology|nature|technology|computers/i, 'Sciences'],
  [/poetry|poésie|poèmes/i, 'Poésie'],
  [/drama|théâtre/i, 'Théâtre'],
  [/travel|voyage/i, 'Voyage'],
  [/cooking|cuisine|recettes/i, 'Cuisine'],
  [/\b(art|arts|music|musique|photography|photographie|design)\b/i, 'Art'],
  [/classic|classique/i, 'Classique'],
  [/essay|essai/i, 'Essai'],
  [/contemporary|contemporain/i, 'Contemporain'],
  [/fiction|roman|novel|literary|littérature/i, 'Roman'],
];

/** Genres trop généraux : on cherche d'abord mieux avant de les retenir. */
export const GENERIC_GENRES = new Set(['Roman', 'Classique']);

/** Devine un genre d'après un texte libre (résumé, collection), en dernier recours. */
const TEXT_HINTS: [RegExp, string][] = [
  [/dark romance|mafia|captive|obsession malsaine/i, 'Dark romance'],
  [/romantasy/i, 'Romantasy'],
  [/new romance|new adult/i, 'New romance'],
  [/feel[- ]good|plein d'humour et de tendresse|réconfortant/i, 'Feel-good'],
  [/dystopie|dystopique/i, 'Dystopie'],
  [/romance|histoire d'amour|tomber amoureu|coup de foudre|faux fiancé|fausse fiancée|mariage arrangé|milliardaire/i, 'Romance'],
  [/enquête|enquêteur|inspecteur|commissaire|meurtre|assassinat|détective|polar|cadavre/i, 'Policier'],
  [/thriller|suspense|psychopathe|tueur en série|haletant/i, 'Thriller'],
  [/dragon|sorcier|sorcière|magie|royaume|elfe|\bfées?\b|prophétie/i, 'Fantasy'],
  [/vaisseau|planète|galaxie|extraterrestre|robot|intelligence artificielle|dystopie/i, 'Science-fiction'],
  [/horreur|épouvante|fantôme|démon|hanté/i, 'Horreur'],
  // Indices plus faibles, seulement si rien d'autre n'a été trouvé
  [/\bamour\b|amoureu|fiancé|séduction|passion/i, 'Romance'],
];

export function guessGenreFromText(...texts: (string | undefined)[]): string | undefined {
  const t = texts.filter(Boolean).join(' ');
  if (!t) return undefined;
  for (const [re, g] of TEXT_HINTS) if (re.test(t)) return g;
  return undefined;
}

/**
 * Genre le plus précis possible à partir de toutes les informations disponibles :
 * 1) un genre précis dans les catégories / sujets, 2) des indices dans l'éditeur,
 * la collection, le titre ou le résumé, 3) en dernier recours un genre général (« Roman »).
 */
export function detectGenre(src: { categories?: string[]; subjects?: string[]; description?: string; title?: string; subtitle?: string; publisher?: string; series?: string }): string | undefined {
  const cats = [...(src.categories ?? []), ...(src.subjects ?? []).slice(0, 50)];
  // Règle la plus précise d'abord, quelle que soit la catégorie qui la contient
  // (« Dark romance » dans les sujets l'emporte sur « Romance » dans les catégories).
  for (const [re, g] of GENRE_MAP) {
    if (GENERIC_GENRES.has(g)) continue;
    if (cats.some((c) => re.test(c))) return g;
  }
  const hint = guessGenreFromText(src.publisher, src.series, src.title, src.subtitle, src.description);
  if (hint) return hint;
  return mapGenre(cats);
}

export function mapGenre(categories?: string[] | string): string | undefined {
  const list = Array.isArray(categories) ? categories : categories ? [categories] : [];
  for (const cat of list) {
    for (const [re, g] of GENRE_MAP) if (re.test(cat)) return g;
  }
  return undefined;
}

export const ACCENTS: Record<Accent, { label: string; rgb: string; rgbDark: string; contrast: string }> = {
  terracotta: { label: 'Terracotta', rgb: '201 92 58', rgbDark: '232 128 94', contrast: '255 255 255' },
  ink: { label: 'Encre', rgb: '67 72 196', rgbDark: '139 146 255', contrast: '255 255 255' },
  sage: { label: 'Sauge', rgb: '61 125 98', rgbDark: '112 190 152', contrast: '255 255 255' },
  plum: { label: 'Prune', rgb: '140 64 128', rgbDark: '214 132 200', contrast: '255 255 255' },
  ocean: { label: 'Océan', rgb: '22 115 160', rgbDark: '96 186 230', contrast: '255 255 255' },
  amber: { label: 'Ambre', rgb: '176 116 18', rgbDark: '236 178 72', contrast: '255 255 255' },
};

/** Palette catégorielle pour les graphiques (validée pour fond clair et sombre). */
export const CHART_COLORS = ['#C95C3A', '#4348C4', '#3D7D62', '#B07412', '#8C4080', '#1673A0', '#7A6F66'];
