import kjv from '@/data/kjv.json'
import { createBookIndex } from '@/lib/books'

export interface Verse {
  book: string
  abbrev: string
  chapter: number  // 1-indexed
  verse: number    // 1-indexed
  text: string
}

export interface Book {
  book: string
  abbrev: string
  chapterCount: number
}

export interface SearchOptions {
  /** Maximum number of verses to return. */
  limit?: number
  /** Restrict the search to one book (any accepted name or abbreviation). */
  book?: string
  /** Match whole words only, so "love" does not match "beloved". Default true. */
  wholeWord?: boolean
}

export interface SearchResult {
  /** Total number of matching verses, which may exceed `verses.length`. */
  total: number
  verses: Verse[]
}

/** Thrown for invalid references (unknown book, chapter out of range, ...). */
export class BibleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BibleError'
  }
}

interface RawBook {
  name: string
  abbrev: string
  chapters: string[][]
}

interface IndexedBook {
  name: string
  abbrev: string
  chapters: Verse[][]
}

/**
 * The source data marks words the KJV translators supplied in italics with
 * `{braces}` and embeds marginal notes as `{phrase: note}`. Unwrap the former
 * and drop the latter so tool output is plain scripture text.
 */
function cleanText(raw: string): string {
  let text = raw
  let previous: string
  do {
    previous = text
    // Innermost groups first, so nested markers resolve from the inside out.
    text = text.replace(/\s*\{([^{}]*)\}/g, (match, inner: string) =>
      inner.includes(':') ? '' : match.replace('{', '').replace('}', '')
    )
  } while (text !== previous)
  return text.replace(/[{}]/g, '').replace(/\s{2,}/g, ' ').trim()
}

/** Verses whose source markup is malformed and cannot be cleaned generically. */
const TEXT_OVERRIDES: Record<string, (text: string) => string> = {
  // Source: "...substance. {in yourselves...: or, ... for} yourselves}"
  'Hebrews 10:34': text => text.replace(/\s+yourselves$/, ''),
}

const BOOKS: IndexedBook[] = (kjv as RawBook[]).map(raw => ({
  name: raw.name,
  abbrev: raw.abbrev,
  chapters: raw.chapters.map((chapter, chapterIndex) =>
    chapter.map((rawText, verseIndex) => {
      const ref = `${raw.name} ${chapterIndex + 1}:${verseIndex + 1}`
      const text = cleanText(rawText)
      return {
        book: raw.name,
        abbrev: raw.abbrev,
        chapter: chapterIndex + 1,
        verse: verseIndex + 1,
        text: TEXT_OVERRIDES[ref]?.(text) ?? text,
      }
    })
  ),
}))

const BOOKS_BY_NAME = new Map(BOOKS.map(b => [b.name, b]))
const BOOK_INDEX = createBookIndex(BOOKS)

// Flat, canonical-order verse list with pre-lowercased text for fast search.
const SEARCH_ENTRIES = BOOKS.flatMap(b =>
  b.chapters.flat().map(verse => ({ verse, lower: verse.text.toLowerCase() }))
)

function findBook(input: string): IndexedBook {
  const name = BOOK_INDEX.resolve(input)
  if (!name) {
    throw new BibleError(
      `Unknown book "${input}". Use list_books to see valid names and abbreviations.`
    )
  }
  return BOOKS_BY_NAME.get(name)!
}

function findChapter(book: string, chapter: number): { book: IndexedBook; verses: Verse[] } {
  const found = findBook(book)
  const verses = found.chapters[chapter - 1]
  if (!verses) {
    throw new BibleError(
      `${found.name} has ${found.chapters.length} chapters; chapter ${chapter} does not exist.`
    )
  }
  return { book: found, verses }
}

/** Get every verse in a chapter. */
export function getChapter(book: string, chapter: number): Verse[] {
  return findChapter(book, chapter).verses
}

/**
 * Get a verse range within one chapter. `verseEnd` defaults to `verseStart`
 * (a single verse) and is clamped to the end of the chapter.
 */
export function getPassage(
  book: string,
  chapter: number,
  verseStart: number,
  verseEnd: number = verseStart
): Verse[] {
  if (verseEnd < verseStart) {
    throw new BibleError(`Invalid range: verse ${verseEnd} comes before verse ${verseStart}.`)
  }
  const { book: found, verses } = findChapter(book, chapter)
  if (verseStart > verses.length) {
    throw new BibleError(
      `${found.name} ${chapter} has ${verses.length} verses; verse ${verseStart} does not exist.`
    )
  }
  return verses.slice(verseStart - 1, verseEnd)
}

/**
 * Get a verse with up to `context` verses on each side. The window is limited
 * to the verse's own chapter.
 */
export function getContext(book: string, chapter: number, verse: number, context: number): Verse[] {
  // Validates the book, chapter and verse before widening the window.
  getPassage(book, chapter, verse)
  return getPassage(book, chapter, Math.max(1, verse - context), verse + context)
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Search verse text for a word or phrase, in canonical (Genesis → Revelation) order. */
export function searchVerses(query: string, options: SearchOptions = {}): SearchResult {
  const { limit = 20, book, wholeWord = true } = options

  const needle = query.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!needle) throw new BibleError('Search query must not be empty.')

  const bookName = book === undefined ? undefined : findBook(book).name
  const matcher = wholeWord
    ? new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, 'u')
    : null

  const verses: Verse[] = []
  let total = 0
  for (const { verse, lower } of SEARCH_ENTRIES) {
    if (bookName && verse.book !== bookName) continue
    if (matcher ? !matcher.test(lower) : !lower.includes(needle)) continue
    total++
    if (verses.length < limit) verses.push(verse)
  }
  return { total, verses }
}

/** List every book with its abbreviation and chapter count. */
export function getBooks(): Book[] {
  return BOOKS.map(b => ({
    book: b.name,
    abbrev: b.abbrev,
    chapterCount: b.chapters.length,
  }))
}

/** Format verses as `[n] text` lines. */
export function formatVerses(verses: Verse[]): string {
  return verses.map(v => `[${v.verse}] ${v.text}`).join('\n')
}

/** Format a reference for a contiguous run of verses, e.g. "Romans 8:1–4". */
export function formatReference(verses: Verse[]): string {
  const first = verses[0]
  const last = verses[verses.length - 1]
  const range = first.verse === last.verse ? `${first.verse}` : `${first.verse}–${last.verse}`
  return `${first.book} ${first.chapter}:${range}`
}
