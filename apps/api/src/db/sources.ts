/**
 * The open data sources Riposte uses, with the license each one was checked
 * against on its own page on 2026-12-31. The Credits page and every word's
 * source line are built from these rows.
 */
export const SOURCES = [
  {
    name: 'Wiktionary',
    url: 'https://en.wiktionary.org/',
    license: 'CC BY-SA 4.0 (also GFDL)',
    license_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attribution:
      'Definitions, etymologies, pronunciations and examples from Wiktionary contributors, via the Wiktextract export on kaikki.org.',
  },
  {
    name: 'Open English WordNet',
    url: 'https://github.com/globalwordnet/english-wordnet',
    license: 'CC BY 4.0',
    license_url: 'https://creativecommons.org/licenses/by/4.0/',
    attribution: 'Definitions, synonyms and example sentences from Open English WordNet.',
  },
  {
    name: 'wordfreq',
    url: 'https://github.com/rspeer/wordfreq',
    license: 'Data CC BY-SA 4.0; code Apache 2.0',
    license_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attribution:
      'Word frequencies from wordfreq by Robyn Speer, which includes data from SUBTLEX (freely available), the Google Books Ngram Viewer and OpenSubtitles.',
  },
  {
    name: 'CMU Pronouncing Dictionary',
    url: 'https://github.com/cmusphinx/cmudict',
    license: 'Unrestricted use',
    license_url: 'https://github.com/cmusphinx/cmudict',
    attribution: 'Syllable cross-checks from the CMU Pronouncing Dictionary.',
  },
  {
    name: 'Tatoeba',
    url: 'https://tatoeba.org/',
    license: 'CC BY 2.0 FR',
    license_url: 'https://creativecommons.org/licenses/by/2.0/fr/',
    attribution: 'Extra example sentences from Tatoeba contributors.',
  },
  {
    name: 'Wikimedia Commons',
    url: 'https://commons.wikimedia.org/',
    license: 'Set per file',
    license_url: 'https://commons.wikimedia.org/wiki/Commons:Licensing',
    attribution: 'Pronunciation recordings from Wikimedia Commons; each file keeps its own license and author.',
  },
  {
    name: 'LDNOOBW word list',
    url: 'https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words',
    license: 'CC BY 4.0',
    license_url: 'https://creativecommons.org/licenses/by/4.0/',
    attribution: 'Offensive-word filter list from the LDNOOBW project.',
  },
] as const;
