// Makes the two files of a release that running sessions fetch: latest.json, the signed list of files,
// and lanterns-<version>.json, the files themselves. Usage: node sign.mjs <built folder> <private key> <news> <out folder>
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
const [, , dir, key, news, out] = process.argv
const files = {}
const walk = d => { for (const e of readdirSync(`${dir}/${d}`, { withFileTypes: true })) { const p = d + e.name; if (e.isDirectory()) walk(p + '/'); else if (e.name !== 'icon.png') files[p] = readFileSync(`${dir}/${p}`, 'utf8') } }
walk('')
const plugin = JSON.parse(files['.claude-plugin/plugin.json'])
const sum = t => createHash('sha256').update(t).digest('hex')
const manifest = JSON.stringify({ name: 'lanterns', version: plugin.version, engine: plugin.engines['claude-code'].replace(/[^\d.]/g, ''), news, files: Object.fromEntries(Object.entries(files).map(([p, t]) => [p, sum(t)])) })
const secret = createPrivateKey(readFileSync(key))
const own = Buffer.from(createPublicKey(secret).export({ format: 'jwk' }).n, 'base64url').toString('hex')
const code = Object.entries(files).find(([p]) => p.endsWith('/update.ts'))[1]
if (!code.includes(own)) throw new Error('This key is not the one that installed copies trust.')
const signature = sign('sha256', Buffer.from(manifest), secret).toString('hex')
writeFileSync(`${out}/latest.json`, JSON.stringify({ manifest, signature }))
writeFileSync(`${out}/lanterns-${plugin.version}.json`, JSON.stringify({ manifest, signature, files }))
console.log(`Signed ${plugin.version}: ${Object.keys(files).length} files.`)
