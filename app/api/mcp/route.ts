import { z } from 'zod'
import { createMcpHandler } from 'mcp-handler'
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

const bookParam = z.string()
  .describe('Book name or abbreviation, e.g. "John", "Gen", "1 Cor", "Song of Songs", "ps"')

const chapterParam = z.number().int().min(1)
  .describe('Chapter number (1-indexed)')

/**
 * Run a tool body and wrap its text in an MCP result. Invalid references
 * (unknown book, chapter out of range, ...) come back as tool errors the model
 * can read and correct; anything else is a real fault and propagates.
 */
function respond(body: () => string) {
  try {
    return { content: [{ type: 'text' as const, text: body() }] }
  } catch (error) {
    if (error instanceof BibleError) {
      return { content: [{ type: 'text' as const, text: error.message }], isError: true }
    }
    throw error
  }
}

const handler = createMcpHandler(
  (server) => {

    server.tool(
      'get_passage',
      'Get a Bible verse, verse range, or full chapter from the KJV. ' +
      'For a single verse: book="John", chapter=3, verse=16. ' +
      'For a range: book="Romans", chapter=8, verseStart=1, verseEnd=4. ' +
      'For a full chapter: omit verse params or set chapterOnly=true.',
      {
        book: bookParam,
        chapter: chapterParam,
        verse: z.number().int().min(1).optional()
          .describe('Verse number for a single verse lookup'),
        verseStart: z.number().int().min(1).optional()
          .describe('Start verse for a range lookup'),
        verseEnd: z.number().int().min(1).optional()
          .describe('End verse for a range lookup (defaults to verseStart)'),
        chapterOnly: z.boolean().optional().default(false)
          .describe('Set to true to retrieve the entire chapter'),
      },
      async ({ book, chapter, verse, verseStart, verseEnd, chapterOnly }) => respond(() => {
        const wantsChapter = chapterOnly ||
          (verse === undefined && verseStart === undefined && verseEnd === undefined)

        if (wantsChapter) {
          const verses = getChapter(book, chapter)
          return `${verses[0].book} ${chapter} (KJV)\n\n${formatVerses(verses)}`
        }

        if (verse !== undefined && (verseStart !== undefined || verseEnd !== undefined)) {
          throw new BibleError('Provide either "verse" or "verseStart"/"verseEnd", not both.')
        }
        const start = verse ?? verseStart
        if (start === undefined) {
          throw new BibleError('"verseEnd" requires "verseStart".')
        }

        const verses = getPassage(book, chapter, start, verse ?? verseEnd)
        return `${formatReference(verses)} (KJV)\n\n${formatVerses(verses)}`
      })
    )

    server.tool(
      'get_chapter',
      'Retrieve every verse in a full Bible chapter from the KJV. ' +
      'Example: book="Genesis", chapter=1.',
      {
        book: bookParam,
        chapter: chapterParam,
      },
      async ({ book, chapter }) => respond(() => {
        const verses = getChapter(book, chapter)
        return `${verses[0].book} ${chapter} (KJV)\n\n${formatVerses(verses)}`
      })
    )

    server.tool(
      'get_context',
      'Return N verses before and after a given verse for surrounding context, ' +
      'limited to the verse\'s own chapter. ' +
      'Useful after search_bible to read the passage around a hit. ' +
      'Example: book="Romans", chapter=8, verse=28, context=3 returns verses 25–31.',
      {
        book: bookParam,
        chapter: chapterParam,
        verse: z.number().int().min(1)
          .describe('Center verse number'),
        context: z.number().int().min(1).max(10).optional().default(3)
          .describe('Number of verses to include before and after the center verse (default 3)'),
      },
      async ({ book, chapter, verse, context }) => respond(() => {
        const verses = getContext(book, chapter, verse, context)
        return `${formatReference(verses)} (KJV)\n\n${formatVerses(verses)}`
      })
    )

    server.tool(
      'search_bible',
      'Search the KJV Bible for verses containing a word or phrase, in canonical order. ' +
      'Matches whole words by default ("love" does not match "beloved"). ' +
      'Examples: "love your enemies", "faith without works", "fear not".',
      {
        query: z.string().trim().min(2)
          .describe('Word or phrase to search for'),
        book: z.string().optional()
          .describe('Restrict the search to one book, e.g. "Psalms" or "1 John"'),
        wholeWord: z.boolean().optional().default(true)
          .describe('Match whole words only (default true). Set false for substring matching.'),
        limit: z.number().int().min(1).max(50).optional().default(20)
          .describe('Max number of results to return (default 20)'),
      },
      async ({ query, book, wholeWord, limit }) => respond(() => {
        const { total, verses } = searchVerses(query, { limit, book, wholeWord })
        const scope = book ? ` in ${verses[0]?.book ?? book}` : ''

        if (total === 0) {
          return `No verses found containing "${query}"${scope}.`
        }

        const summary = total > verses.length
          ? `Showing ${verses.length} of ${total} results for "${query}"${scope} in the KJV:`
          : `${total} result(s) for "${query}"${scope} in the KJV:`

        return [
          summary + '\n',
          ...verses.map(v => `${v.book} ${v.chapter}:${v.verse} — ${v.text}`),
        ].join('\n')
      })
    )

    server.tool(
      'list_books',
      'List all 66 books of the KJV Bible with their abbreviations and chapter counts.',
      {},
      async () => respond(() => {
        const lines = getBooks().map(b => `${b.book} (${b.abbrev}) — ${b.chapterCount} chapters`)
        return `Books of the KJV Bible:\n\n${lines.join('\n')}`
      })
    )

  },
  {},
  { basePath: '/api' }
)

export { handler as GET, handler as POST, handler as DELETE }
