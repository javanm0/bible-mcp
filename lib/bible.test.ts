import { describe, expect, it } from 'vitest'
import {
  BibleError,
  formatReference,
  formatVerses,
  getBooks,
  getChapter,
  getContext,
  getPassage,
  searchVerses,
} from '@/lib/bible'

describe('data', () => {
  it('contains 66 books and 31,100 verses', () => {
    const books = getBooks()
    expect(books).toHaveLength(66)
    const verses = books.reduce(
      (sum, b) => sum + Array.from({ length: b.chapterCount }, (_, i) => getChapter(b.book, i + 1).length)
        .reduce((a, n) => a + n, 0),
      0
    )
    expect(verses).toBe(31100)
  })

  it('contains no leftover markup braces', () => {
    for (const b of getBooks()) {
      for (let c = 1; c <= b.chapterCount; c++) {
        for (const v of getChapter(b.book, c)) {
          expect(v.text, `${b.book} ${c}:${v.verse}`).not.toMatch(/[{}]/)
        }
      }
    }
  })
})

describe('text cleaning', () => {
  it('unwraps italicized words and drops marginal notes', () => {
    expect(getPassage('Genesis', 1, 4)[0].text).toBe(
      'And God saw the light, that it was good: and God divided the light from the darkness.'
    )
  })

  it('handles nested markup', () => {
    expect(getPassage('Micah', 7, 12)[0].text).toBe(
      'In that day also he shall come even to thee from Assyria, and from the fortified cities, ' +
      'and from the fortress even to the river, and from sea to sea, and from mountain to mountain.'
    )
  })

  it('keeps epistle subscriptions without stray braces', () => {
    expect(getPassage('Romans', 16, 27)[0].text).toMatch(/«Written to the Romans .* Cenchrea\.»$/)
  })

  it('repairs the malformed Hebrews 10:34 markup', () => {
    expect(getPassage('Hebrews', 10, 34)[0].text).toMatch(/an enduring substance\.$/)
  })
})

describe('getPassage', () => {
  it('returns a single verse by default', () => {
    const verses = getPassage('John', 3, 16)
    expect(verses).toHaveLength(1)
    expect(verses[0].text).toMatch(/^For God so loved the world/)
  })

  it('returns an inclusive range', () => {
    expect(getPassage('Romans', 8, 1, 4).map(v => v.verse)).toEqual([1, 2, 3, 4])
  })

  it('accepts abbreviations and aliases', () => {
    expect(getPassage('Jn', 3, 16)).toEqual(getPassage('John', 3, 16))
  })

  it('clamps the end of a range to the chapter', () => {
    expect(getPassage('Psalms', 117, 1, 99)).toHaveLength(2)
  })

  it('rejects an inverted range', () => {
    expect(() => getPassage('John', 3, 16, 10)).toThrow(/comes before/)
  })

  it('rejects a start verse past the end of the chapter', () => {
    expect(() => getPassage('Psalms', 117, 3)).toThrow(/has 2 verses/)
  })
})

describe('getChapter', () => {
  it('returns every verse in order', () => {
    const verses = getChapter('Genesis', 1)
    expect(verses).toHaveLength(31)
    expect(verses.map(v => v.verse)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1))
  })

  it('explains an unknown book', () => {
    expect(() => getChapter('Hezekiah', 1)).toThrow(BibleError)
    expect(() => getChapter('Hezekiah', 1)).toThrow(/Unknown book "Hezekiah"/)
  })

  it('explains an out-of-range chapter', () => {
    expect(() => getChapter('Genesis', 51)).toThrow(/50 chapters/)
  })
})

describe('getContext', () => {
  it('returns surrounding verses', () => {
    expect(getContext('Romans', 8, 28, 3).map(v => v.verse)).toEqual([25, 26, 27, 28, 29, 30, 31])
  })

  it('stops at the start of the chapter', () => {
    expect(getContext('Genesis', 1, 2, 5).map(v => v.verse)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('stops at the end of the chapter', () => {
    expect(getContext('Psalms', 117, 2, 5).map(v => v.verse)).toEqual([1, 2])
  })

  it('rejects a center verse that does not exist', () => {
    expect(() => getContext('Psalms', 117, 3, 2)).toThrow(/does not exist/)
  })
})

describe('searchVerses', () => {
  it('finds phrases in canonical order', () => {
    const { total, verses } = searchVerses('love your enemies')
    expect(total).toBe(verses.length)
    expect(verses.map(v => `${v.book} ${v.chapter}:${v.verse}`)).toEqual(['Matthew 5:44', 'Luke 6:27'])
  })

  it('matches whole words by default', () => {
    const { verses } = searchVerses('love', { limit: 50 })
    expect(verses.every(v => /\blove\b/i.test(v.text))).toBe(true)
  })

  it('supports substring matching', () => {
    const whole = searchVerses('beloved', { wholeWord: true }).total
    const substring = searchVerses('love', { wholeWord: false }).total
    expect(substring).toBeGreaterThan(searchVerses('love').total)
    expect(whole).toBeGreaterThan(0)
  })

  it('reports the total beyond the limit', () => {
    const { total, verses } = searchVerses('faith', { limit: 5 })
    expect(verses).toHaveLength(5)
    expect(total).toBeGreaterThan(5)
  })

  it('can be restricted to a book', () => {
    const { verses } = searchVerses('love', { book: '1 Jn', limit: 50 })
    expect(verses.length).toBeGreaterThan(0)
    expect(new Set(verses.map(v => v.book))).toEqual(new Set(['1 John']))
  })

  it('treats regex characters literally', () => {
    expect(searchVerses('(.*)').total).toBe(0)
  })

  it('rejects an empty query and an unknown book filter', () => {
    expect(() => searchVerses('  ')).toThrow(BibleError)
    expect(() => searchVerses('love', { book: 'Hezekiah' })).toThrow(/Unknown book/)
  })
})

describe('formatting', () => {
  it('formats verses and references', () => {
    const verses = getPassage('Romans', 8, 1, 2)
    expect(formatVerses(verses)).toMatch(/^\[1\] There is therefore now no condemnation/)
    expect(formatReference(verses)).toBe('Romans 8:1–2')
    expect(formatReference(getPassage('John', 3, 16))).toBe('John 3:16')
  })
})
