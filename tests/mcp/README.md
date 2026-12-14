# QA with the Playwright MCP server

These scripts drive the app through the **Playwright MCP server** (`@playwright/mcp`), using its tools
(`browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_fill_form`,
`browser_select_option`, `browser_file_upload`, `browser_evaluate`, `browser_console_messages`,
`browser_take_screenshot`, `browser_resize`). `mcp-client.js` is a small stdio MCP client.

| Script | What it checks |
|---|---|
| `qa-crawl.js <out> A` | Every page and tab in 4 versions (English desktop / phone / tablet, Arabic dark phone): JS errors, broken text (`undefined`, `NaN`, `[object …]`, `{n}`), anything wider than the screen, icon buttons without a label, English left in Arabic. Saves screenshots. |
| `qa-crawl.js <out> B [worker workers]` | Clicks **every** button, tab and clickable row in each page (fresh page each time), records what happened, and submits every form it opens **empty** to check that it shows errors instead of crashing or saving nothing. Accepts confirm dialogs and uploads `qa-logo.png` to file pickers. `ONLY=settings` runs one page. |
| `qa-flows.js <out>` | 13 real shop flows end to end (POS sale with change, offline queue, IMEI sale, recharge, subscription, bill, transfer to completed, exchange, repair to handover, customer, payments check, settings, language/theme), each checked against the records and the Payments check. |

Run (from the repository root):

```bash
node tests/mcp/qa-flows.js /tmp/qa-flows
node tests/mcp/qa-crawl.js /tmp/qa A
node tests/mcp/qa-crawl.js /tmp/qa B
```

Environment: `APP_URL` (default: `index.html` of this repository as a `file://` URL), `PW_MCP_BIN` (an installed
`playwright-mcp` binary instead of `npx`), `CHROME_PATH` (browser executable).

To use the same server from Claude Code interactively:

```bash
claude mcp add playwright -- npx @playwright/mcp@0.0.87 --headless --isolated --allow-unrestricted-file-access
```
