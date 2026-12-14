// Minimal stdio MCP client for @playwright/mcp (newline-delimited JSON-RPC 2.0).
// Usage: const c = await connect(); await c.call('browser_navigate', { url }); c.close();
const { spawn } = require('child_process');

// PW_MCP_BIN: path to the playwright-mcp binary (default: npx @playwright/mcp@0.0.87).
// CHROME_PATH: optional browser executable. The app is opened from a file:// URL, so file access is allowed.
const BIN = process.env.PW_MCP_BIN || 'npx';
const ARGS = [...(process.env.PW_MCP_BIN ? [] : ['-y', '@playwright/mcp@0.0.87']), '--headless', '--isolated', '--no-sandbox', '--allow-unrestricted-file-access',
  ...(process.env.CHROME_PATH ? ['--executable-path', process.env.CHROME_PATH] : [])];

function connect(extra = []) {
  const p = spawn(BIN, [...ARGS, ...extra], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '', id = 0;
  const waiting = new Map();
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      let msg; try { msg = JSON.parse(line); } catch (e) { continue; }
      if (msg.id != null && waiting.has(msg.id)) { const w = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? w.rej(new Error(JSON.stringify(msg.error))) : w.res(msg.result); }
    }
  });
  p.stderr.on('data', () => {});
  const send = (method, params) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  const notify = (method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  return (async () => {
    await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'qa-client', version: '1.0' } });
    notify('notifications/initialized', {});
    const api = {
      tools: async () => (await send('tools/list', {})).tools,
      /** Calls a tool and returns its text output (joined). */
      call: async (name, args = {}) => {
        const r = await send('tools/call', { name, arguments: args });
        const text = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
        if (r.isError) throw new Error(name + ': ' + text.slice(0, 500));
        return text;
      },
      raw: (name, args = {}) => send('tools/call', { name, arguments: args }),
      close: () => { try { p.stdin.end(); p.kill(); } catch (e) { /* ignore */ } }
    };
    return api;
  })();
}
module.exports = { connect };

if (require.main === module) {
  connect().then(async (c) => { console.log((await c.tools()).map((t) => t.name).join(' ')); c.close(); });
}
