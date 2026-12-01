import { describe, expect, it } from 'vitest'
import kjv from '@/data/kjv.json'
import { createBookIndex, normalizeBookName } from '@/lib/books'

const index = createBookIndex(kjv as Array<{ name: string; abbrev: string }>)

describe('normalizeBookName', () => {
  it('lowercases and strips spaces and punctuation', () => {
    expect(normalizeBookName('1 Cor.')).toBe('1cor')
    expect(normalizeBookName('Song of Songs')).toBe('songofsongs')
  })

  it('converts roman and ordinal prefixes to digits', () => {
    expect(normalizeBookName('II Kings')).toBe('2kings')
    expect(normalizeBookName('First John')).toBe('1john')
    expect(normalizeBookName('3rd John')).toBe('3john')
  })

  it('drops a leading "book of"', () => {
    expect(normalizeBookName('The Book of Romans')).toBe('romans')
  })

  it('does not mistake names that start with "i" for a roman numeral', () => {
    expect(normalizeBookName('Isaiah')).toBe('isaiah')
  })
})

describe('createBookIndex', () => {
  it.each([
    ['Genesis', 'Genesis'],
    ['gen', 'Genesis'],
    ['GN', 'Genesis'],
    ['Psalm', 'Psalms'],
    ['ps', 'Psalms'],
    ['Song of Songs', 'Song of Solomon'],
    ['1 Cor', '1 Corinthians'],
    ['1cor', '1 Corinthians'],
    ['I Corinthians', '1 Corinthians'],
    ['2nd Timothy', '2 Timothy'],
    ['Jn', 'John'],
    ['1 Jn', '1 John'],
    ['Jud', 'Judges'],
    ['Jude', 'Jude'],
    ['Phil', 'Philippians'],
    ['Philemon', 'Philemon'],
    ['Heb', 'Hebrews'],
    ['Hab', 'Habakkuk'],
    ['Revelations', 'Revelation'],
    ['levit', 'Leviticus'],
  ])('resolves %s to %s', (input, expected) => {
    expect(index.resolve(input)).toBe(expected)
  })

  it.each(['', '  ', 'Hezekiah', 'j', 'thes'])('returns null for %j', input => {
    expect(index.resolve(input)).toBeNull()
  })

  it('resolves every canonical name to itself', () => {
    for (const { name } of kjv as Array<{ name: string }>) {
      expect(index.resolve(name)).toBe(name)
    }
  })

  it('resolves every data-file abbreviation, except where an alias takes precedence', () => {
    for (const { name, abbrev } of kjv as Array<{ name: string; abbrev: string }>) {
      if (abbrev === 'jn') continue // "Jn" means John, not Jonah
      expect(index.resolve(abbrev)).toBe(name)
    }
    expect(index.resolve('jn')).toBe('John')
  })

  it('rejects names that normalize to the same key', () => {
    expect(() => createBookIndex([
      { name: 'Genesis', abbrev: 'gn' },
      { name: 'Gen esis', abbrev: 'gs' },
    ])).toThrow(/claimed by both/)
  })

  it('lets the first book keep a duplicated data-file abbreviation', () => {
    const duplicated = createBookIndex([
      { name: 'Genesis', abbrev: 'gn' },
      { name: 'Numbers', abbrev: 'gn' },
    ])
    expect(duplicated.resolve('gn')).toBe('Genesis')
  })
})
