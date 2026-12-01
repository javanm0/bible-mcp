/**
 * Book-name resolution: maps the many ways people (and models) write a book
 * name — "Gen", "1 Cor", "II Kings", "Song of Songs", "Psalm" — to the
 * canonical book names used in `data/kjv.json`.
 */

/**
 * Accepted aliases per canonical book, in normalized form (lowercase, no
 * spaces or punctuation). Full names and the abbreviations from the data file
 * are accepted in addition to these; an alias here wins over a data-file one.
 */
const ALIASES: Record<string, string[]> = {
  Genesis: ['gen', 'ge', 'gn'],
  Exodus: ['exod', 'exo', 'ex'],
  Leviticus: ['lev', 'le', 'lv'],
  Numbers: ['num', 'nu', 'nm', 'nb'],
  Deuteronomy: ['deut', 'de', 'dt'],
  Joshua: ['josh', 'jos', 'jsh'],
  Judges: ['judg', 'jdg', 'jg', 'jdgs'],
  Ruth: ['rut', 'ru', 'rth'],
  '1 Samuel': ['1sam', '1sa', '1sm', '1s'],
  '2 Samuel': ['2sam', '2sa', '2sm', '2s'],
  '1 Kings': ['1kgs', '1ki', '1k'],
  '2 Kings': ['2kgs', '2ki', '2k'],
  '1 Chronicles': ['1chron', '1chr', '1ch'],
  '2 Chronicles': ['2chron', '2chr', '2ch'],
  Ezra: ['ezr'],
  Nehemiah: ['neh', 'ne'],
  Esther: ['esth', 'est', 'et'],
  Job: ['jb'],
  Psalms: ['psalm', 'pss', 'psa', 'ps', 'psm', 'pslm'],
  Proverbs: ['prov', 'pro', 'prv', 'pr'],
  Ecclesiastes: ['eccles', 'eccl', 'ecc', 'ec', 'qoheleth'],
  'Song of Solomon': ['songofsongs', 'song', 'sos', 'ss', 'sng', 'canticles', 'cant'],
  Isaiah: ['isa', 'is'],
  Jeremiah: ['jer', 'je', 'jr'],
  Lamentations: ['lam', 'la', 'lm'],
  Ezekiel: ['ezek', 'eze', 'ezk'],
  Daniel: ['dan', 'da', 'dn'],
  Hosea: ['hos', 'ho'],
  Joel: ['joe', 'jl'],
  Amos: ['amo', 'am'],
  Obadiah: ['obad', 'oba', 'ob'],
  Jonah: ['jon', 'jnh'],
  Micah: ['mic', 'mc'],
  Nahum: ['nah', 'na'],
  Habakkuk: ['hab', 'hk'],
  Zephaniah: ['zeph', 'zep', 'zp'],
  Haggai: ['hag', 'hg'],
  Zechariah: ['zech', 'zec', 'zc'],
  Malachi: ['mal', 'ml'],
  Matthew: ['matt', 'mat', 'mt'],
  Mark: ['mrk', 'mar', 'mk', 'mr'],
  Luke: ['luk', 'lk'],
  John: ['joh', 'jhn', 'jn'],
  Acts: ['act', 'ac'],
  Romans: ['rom', 'ro', 'rm'],
  '1 Corinthians': ['1cor', '1co'],
  '2 Corinthians': ['2cor', '2co'],
  Galatians: ['gal', 'ga'],
  Ephesians: ['ephes', 'eph'],
  Philippians: ['phil', 'php', 'pp'],
  Colossians: ['col', 'cl'],
  '1 Thessalonians': ['1thess', '1thes', '1th', '1ts'],
  '2 Thessalonians': ['2thess', '2thes', '2th', '2ts'],
  '1 Timothy': ['1tim', '1ti', '1tm'],
  '2 Timothy': ['2tim', '2ti', '2tm'],
  Titus: ['tit', 'ti'],
  Philemon: ['philem', 'phm', 'pm'],
  Hebrews: ['heb', 'hb'],
  James: ['jas', 'jm'],
  '1 Peter': ['1pet', '1pe', '1pt'],
  '2 Peter': ['2pet', '2pe', '2pt'],
  '1 John': ['1jn', '1joh', '1jo'],
  '2 John': ['2jn', '2joh', '2jo'],
  '3 John': ['3jn', '3joh', '3jo'],
  Jude: ['jde', 'jd'],
  Revelation: ['revelations', 'rev', 'rv', 're', 'apocalypse'],
}

/** Minimum length for matching a book by an unambiguous name prefix ("levit"). */
const MIN_PREFIX_LENGTH = 3

const ORDINAL_PREFIXES: Record<string, string> = {
  i: '1', '1st': '1', first: '1',
  ii: '2', '2nd': '2', second: '2',
  iii: '3', '3rd': '3', third: '3',
}

/** Lowercase and strip spaces and punctuation: "1 Cor." -> "1cor". */
export function normalizeBookName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/^\s*the\s+(?:book|books)\s+of\s+/, '')
    .replace(/^\s*(iii|ii|i|1st|2nd|3rd|first|second|third)(?=[\s.]|$)/, (_, p: string) => ORDINAL_PREFIXES[p])
  return cleaned.replace(/[^a-z0-9]/g, '')
}

export interface BookIndex {
  /** Resolve user input to a canonical book name, or null if unknown or ambiguous. */
  resolve(input: string): string | null
}

/**
 * Build a resolver for the given books. Throws if two different books claim
 * the same alias, so a bad alias table fails at startup rather than silently
 * returning the wrong book.
 */
export function createBookIndex(books: Array<{ name: string; abbrev: string }>): BookIndex {
  const byKey = new Map<string, string>()

  const register = (key: string, name: string) => {
    const existing = byKey.get(key)
    if (existing && existing !== name) {
      throw new Error(`Book alias "${key}" is claimed by both "${existing}" and "${name}"`)
    }
    byKey.set(key, name)
  }

  for (const { name } of books) {
    register(normalizeBookName(name), name)
    for (const alias of ALIASES[name] ?? []) register(alias, name)
  }

  // The data file's abbreviations are a lower priority than our own aliases:
  // it uses "jn" for Jonah, but "Jn" conventionally means John.
  for (const { name, abbrev } of books) {
    const key = normalizeBookName(abbrev)
    if (!byKey.has(key)) byKey.set(key, name)
  }

  const fullNames = books.map(b => ({ key: normalizeBookName(b.name), name: b.name }))

  return {
    resolve(input) {
      const key = normalizeBookName(input)
      if (!key) return null

      const exact = byKey.get(key)
      if (exact) return exact

      if (key.length < MIN_PREFIX_LENGTH) return null
      const matches = fullNames.filter(b => b.key.startsWith(key))
      return matches.length === 1 ? matches[0].name : null
    },
  }
}
