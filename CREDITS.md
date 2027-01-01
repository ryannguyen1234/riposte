# Data sources and licenses

Riposte's word data comes from openly licensed sources. Every definition,
etymology, pronunciation, example and translation row in the database
stores which source it came from (`sources` table), and the app shows these
credits on its About page (`GET /api/credits`).

| Source | What it supplies | License |
| --- | --- | --- |
| [Wiktionary](https://en.wiktionary.org/), via the [kaikki.org](https://kaikki.org/) Wiktextract English export (dump of 2026-10-01) | Definitions, parts of speech, etymologies, IPA, respellings, syllables, example sentences, translations, synonyms | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and [GFDL](https://www.gnu.org/licenses/fdl-1.3.html). Content by Wiktionary contributors. Changes: filtered, trimmed and reformatted for a word list. |
| [Wiktextract](https://github.com/tatuylonen/wiktextract) by Tatu Ylonen | The extraction of Wiktionary into JSON | MIT (code) |
| [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer | Word frequency (Zipf scale), used to drop common words and set difficulty tiers | Data CC BY-SA 4.0; code Apache 2.0. Includes data from SUBTLEX, Google Books Ngrams and OpenSubtitles, among others |
| [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) | Filtering offensive words out of the daily word and games | CC BY 4.0 |
| [Open English WordNet](https://en-word.net/) | Planned: extra definitions and synonyms | CC BY 4.0 (not yet imported) |
| [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict) | Planned: syllable counts | Free to use, no restrictions (not yet imported) |
| [Tatoeba](https://tatoeba.org/) | Planned: more example sentences | CC BY 2.0 FR (not yet imported) |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Planned: pronunciation recordings | Per-file licenses, checked before any recording is stored (none stored yet) |

Because Wiktionary content is CC BY-SA, a database or export built from it
must be shared under the same license, with credit to Wiktionary
contributors. The application code is separate from that data.
