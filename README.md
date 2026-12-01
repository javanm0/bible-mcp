# Bible MCP Server

A remote MCP server that gives AI assistants like Claude direct access to Scripture. **MCP** is a standard that lets AI models call external tools during a conversation — so instead of relying on training data, the AI fetches live, accurate Bible text on demand.

## Available Tools

| Tool | Description |
|---|---|
| `get_passage` | Fetch a verse, verse range, or whole chapter — John 3:16, Romans 8:1-4, Psalm 23. |
| `get_chapter` | Retrieve an entire chapter — Genesis 1, John 3, Revelation 22. |
| `get_context` | Return the verses around a given verse, within its chapter — useful for reading a passage in context after a search hit. |
| `search_bible` | Keyword and phrase search across the Bible — "love your enemies", "faith without works". Matches whole words by default and can be limited to one book. |
| `list_books` | List all 66 books with their abbreviations and chapter counts. |

Books can be given by full name or common abbreviation — `Genesis`, `Gen`, `1 Cor`, `II Kings`, `Song of Songs`, `Ps`.

## Translation

All text is the King James Version (KJV), which is in the public domain. It is bundled with the server in `data/kjv.json`, so there are no external API calls or environment variables. Italicized supplied words are shown as plain text and marginal notes are omitted.

## Development

```bash
npm install
npm run dev    # http://localhost:3000, MCP endpoint at /api/mcp
npm test       # unit tests
```

## Add to Claude

Add the following to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "bible": {
      "url": "https://api.scripturescope.com/api/mcp"
    }
  }
}
```
