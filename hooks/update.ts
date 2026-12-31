// Keeps this mod current by itself. Once a minute one session asks its own repository, and nothing else, which
// commit is the newest, as git does. When that has changed it reads the signed list of files there. A release counts
// only if it is newer, signed with the key below and whole: every file has to match the checksum that was signed.
// Then its files are put beside the present ones and the entry is swapped in one move. A version that does not
// load is taken back. It uses no tokens.
export const REFS = 'https://github.com/Michaelunkai/lanterns.git/info/refs?service=git-upload-pack'
export const FILES = 'https://raw.githubusercontent.com/Michaelunkai/lanterns/'
export const headIn = (refs: string): string | undefined => /([0-9a-f]{40}) refs\/heads\/main\b/.exec(refs)?.[1]
/** The public half of the release key, RSA with 3072 bits. The private half is not in the repository. */
export const KEY = 'af2976ff800621dff1f26d0c76b4b2101a959f9dbccd025c6681dabe3f7a52d42eb559ada5bb8c29a7665b4dff1f3bba996d827137fc1813a6802ef9654830d20ebc71df50ff37d04fd95fdee03e18fd3ac54f81e6bcf8c2c4b6eda98aa6f92dc37782df9cd7321409d6b9f6780fddc4799ef9301c4fa57c69536e653a59cf4a900f51d1f16cb66975e6e679f268c0a84d5f7a42ef7dae855261d924b472770a8f67c21c0a964cf60db1e330a5662523b2ffbbe97ab8afb8a10debccaabca5cb9e0972b1b3540ae45290ceaab6a3c924b5cb52d0e7c8e3eac11718d3d7cd4003af92c6a1dffade18238cede6a46b36934e669b814a7743397d13becd8d19a2c319703693dd91d6f8881e3455374e784fb30ec7ad8a96973240d31bf3b95d382f77cbb9a87083330f5403cdb588967378c126cd7bdc36d29a51475a0f59feb21acbd67669ead4e6cc8ee8b2f61f0ba74d40e4f5c237c3a218c53ff59b6d1e940450723d05697bb9599ef1599da5a18095e837e56b344e79505a0b093875b16d8d'
export const EVERY = 60_000

export type Manifest = { name: string; version: string; engine: string; news: string; files: Record<string, string> }
export type Signed = { manifest: string; signature: string }
export type Bundle = Signed & { files: Record<string, string> }
export type Progress = {
  /** When to look next, when a look last went well, and how many in a row went wrong, and why. */
  next: number
  looked?: number
  fails?: number
  err?: string
  /** The commit that was looked at last. */
  seen?: string
  /** placing: its files are being written. trying: the entry is swapped, and no session has reported on it yet. */
  state?: 'placing' | 'trying'
  from?: string
  to?: string
  at?: number
  news?: string
  /** Versions that did not load here. They are not tried again. */
  bad?: string[]
  /** What became of the last one. */
  last?: { v: string; at: number; isBack?: boolean; why?: string }
}
const nums = (v: string) => v.split('.').map(Number)
export function isNewer(a: string, b: string): boolean {
  const x = nums(a), y = nums(b)
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}
const VERSION_SHAPE = /^\d{1,3}\.\d{1,3}\.\d{1,4}$/
/** The only places a release may write to, inside the mod's own folder. */
const PLACES = /^(hooks\/register\.ts|hooks\/hooks\.json|hooks\/v\d+_\d+_\d+\/[a-z]+\.ts|\.claude-plugin\/plugin\.json|README\.md|LICENSE|NOTICES|SHA256SUMS)$/
export async function sha256(text: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('')
}
/** Checks an RSA signature (PKCS #1 v1.5, SHA-256). A mod has no such check of its own to call, so it is written out: raise to 65537, compare all of it. */
export async function isSigned(text: string, signature: string, key = KEY): Promise<boolean> {
  if (!/^[0-9a-f]+$/.test(signature) || signature.length !== key.length) return false
  const n = BigInt('0x' + key)
  let x = BigInt('0x' + signature)
  if (x >= n) return false
  const s = x
  for (let i = 0; i < 16; i++) x = (x * x) % n
  x = (x * s) % n
  const end = '003031300d060960864801650304020105000420' + (await sha256(text))
  return x.toString(16).padStart(key.length, '0') === '0001' + 'f'.repeat(key.length - 4 - end.length) + end
}
/** Reads a signed manifest. Anything not in order comes back as the reason, in words. */
export async function readManifest(text: string, than: string, key = KEY): Promise<Manifest | string> {
  let s: Signed
  try {
    s = JSON.parse(text)
  } catch {
    return 'it is not readable'
  }
  if (typeof s?.manifest !== 'string' || typeof s.signature !== 'string') return 'it is not a release'
  if (!(await isSigned(s.manifest, s.signature, key))) return 'its signature is not right'
  const m = JSON.parse(s.manifest) as Manifest
  if (m.name !== 'lanterns' || !VERSION_SHAPE.test(m.version)) return 'it is not a release of this mod'
  if (!isNewer(m.version, than)) return 'it is not newer'
  const paths = Object.keys(m.files ?? {})
  if (!paths.includes('hooks/register.ts') || !paths.includes('.claude-plugin/plugin.json') || paths.some(p => !PLACES.test(p))) return 'it has files where none belong'
  return m
}
/** Checks every file of a bundle against the signed manifest. */
export async function wholeBundle(text: string, m: Manifest): Promise<Bundle | string> {
  let b: Bundle
  try {
    b = JSON.parse(text)
  } catch {
    return 'its files are not readable'
  }
  for (const [p, sum] of Object.entries(m.files)) if (typeof b?.files?.[p] !== 'string' || (await sha256(b.files[p]!)) !== sum) return `${p} is not what was signed`
  return b
}
export const folderOf = (v: string) => `hooks/v${v.replace(/\./g, '_')}`

/** Writes a checked release into the mod's folder. The entry goes last, in one move, so no session can load half of it. */
export async function place($: any, root: string, b: Bundle, m: Manifest, from: string, before: () => Promise<void>) {
  const at = (p: string) => `${root}/${p}`
  const put = async (p: string, to = p) => {
    if ((await $.fs.read(at(to)).then(sha256, () => '')) === m.files[p]) return
    await $.fs.write(at(to), b.files[p]!)
    if ((await sha256(String(await $.fs.read(at(to))))) !== m.files[p]) throw new Error(`${p} did not reach the disk whole`)
  }
  const last = ['hooks/register.ts', '.claude-plugin/plugin.json']
  await Promise.all(Object.keys(m.files).filter(p => !last.includes(p) && p !== 'hooks/hooks.json').map(p => put(p)))
  // The entry it replaces stays at hand until the new one has shown that it loads.
  for (const p of last) await $.fs.write(at(`${folderOf(from)}/${p.split('/').pop()}.last`), String(await $.fs.read(at(p))))
  for (const p of last) await put(p, `${p}.next`)
  await before()
  await $.fs.rename(at('.claude-plugin/plugin.json.next'), at('.claude-plugin/plugin.json'))
  await $.fs.rename(at('hooks/register.ts.next'), at('hooks/register.ts'))
}
/** Puts the version before back, the same way. */
export async function takeBack($: any, root: string, from: string) {
  for (const p of ['.claude-plugin/plugin.json', 'hooks/register.ts']) {
    await $.fs.write(`${root}/${p}.next`, String(await $.fs.read(`${root}/${folderOf(from)}/${p.split('/').pop()}.last`)))
    await $.fs.rename(`${root}/${p}.next`, `${root}/${p}`)
  }
}
/** Removes the folders of other versions once this one runs. */
export async function tidy($: any, root: string, keep: string[]) {
  const hold = keep.map(v => folderOf(v).slice(6))
  for (const d of (await $.fs.list(`${root}/hooks`)) as { name: string; kind: string }[]) {
    if (d.kind !== 'dir' || !/^v\d+_\d+_\d+$/.test(d.name) || hold.includes(d.name)) continue
    for (const f of (await $.fs.list(`${root}/hooks/${d.name}`)) as { name: string }[]) await $.fs.remove(`${root}/hooks/${d.name}/${f.name}`)
    await $.fs.remove(`${root}/hooks/${d.name}`)
  }
  for (const v of keep) for (const f of ['register.ts.last', 'plugin.json.last']) await $.fs.remove(`${root}/${folderOf(v)}/${f}`).catch(() => undefined)
}
