// What a press does where a session lives in a terminal: bring its tab to the front, and start a new one.
import type { Beat } from './beat'

/** What the panel asks of a terminal session that the app would do for its own: a name, a pin, off the panel. */
export type Wish2 = { at: number; title?: string; pin?: boolean; /** Off the panel, or back on it. */ away?: boolean }
export const wish2Key = (sid: string) => 'tw:' + sid

// Looks through the tabs of every terminal window for the one with the session's name, and brings it up.
const FRONT = `& { $ErrorActionPreference='Stop'; Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; Add-Type -Namespace L -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int n); [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);'; $A=[System.Windows.Automation.AutomationElement]; $t=$env:LZ_TITLE; $class=New-Object System.Windows.Automation.PropertyCondition($A::ClassNameProperty,'CASCADIA_HOSTING_WINDOW_CLASS'); $tab=New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty,[System.Windows.Automation.ControlType]::TabItem); foreach($w in $A::RootElement.FindAll('Children',$class)) { foreach($i in $w.FindAll('Descendants',$tab)) { if($i.Current.Name.IndexOf($t,[StringComparison]::OrdinalIgnoreCase) -ge 0) { $i.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select(); $h=[IntPtr]$w.Current.NativeWindowHandle; if([L.W]::IsIconic($h)){[void][L.W]::ShowWindow($h,9)}; [void][L.W]::SetForegroundWindow($h); 'FOUND'; exit 0 } } }; $all=@($A::RootElement.FindAll('Children',$class)); if($all.Count -eq 1) { $h=[IntPtr]$all[0].Current.NativeWindowHandle; if([L.W]::IsIconic($h)){[void][L.W]::ShowWindow($h,9)}; [void][L.W]::SetForegroundWindow($h); 'WINDOW'; exit 0 }; 'NONE' }`

/** Says what became of it, in words for the panel. */
export async function toFront($: any, b: Beat, platform: string): Promise<{ text: string; isBad?: boolean }> {
  const where = `"${b.title}" runs in a terminal${b.cwd ? ` in ${b.cwd}` : ''}`
  if (platform !== 'windows') return { text: `${where}. Switch to that window.` }
  const r = await $.process.run(['C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', '-NoProfile', '-NonInteractive', '-Command', FRONT], { timeoutMs: 15_000, env: { LZ_TITLE: b.title.slice(0, 60) } }).catch((err: unknown) => ({ stdout: String(err) }))
  // Side by side in one tab, a pane has no name of its own: the window comes up, and the pane is named by its folder.
  if (/WINDOW/.test(String(r?.stdout))) return { text: `${where}. Its window is in front now: pick its pane.` }
  return /FOUND/.test(String(r?.stdout)) ? { text: `Brought the terminal of "${b.title}" to the front.` } : { text: `${where}. Its tab has another name, so switch to it yourself.` }
}

// Windows Terminal's own start file. Its folder is often not in PATH, and cmd fills in the user's part.
const WT = '%LOCALAPPDATA%\\Microsoft\\WindowsApps\\wt.exe'
// What the new tab runs: claude on your task, with nothing of this session in its environment.
const RUN = `import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
const o = JSON.parse(readFileSync(process.argv[2], 'utf8')); rmSync(process.argv[2], { force: true })
const KEEP = /^(CLAUDE_CONFIG_DIR|CLAUDE_CODE_OAUTH_TOKEN|CLAUDE_CODE_GIT_BASH_PATH)$/
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => KEEP.test(k) || !/^(CLAUDE|LANTERNS|AI_AGENT)/i.test(k)))
process.exit(spawnSync(homedir() + '/.local/bin/claude.exe', ['--', o.task], { stdio: 'inherit', cwd: o.cwd, env }).status ?? 1)
`
/** A new tab of Windows Terminal with a session that begins on your task. The words go by a file, so nothing in them is read as a command. Why not, or nothing. */
export async function newTab($: any, root: string, cwd: string, task: string, name: string, platform: string): Promise<string | undefined> {
  if (platform !== 'windows') return 'this works on Windows only'
  const dir = `${root}/lanterns/new`
  try {
    await $.fs.write(`${dir}/run.mjs`, RUN)
    await $.fs.write(`${dir}/${name}.json`, JSON.stringify({ task, cwd }))
    const r = await $.process.run(['C:\\Windows\\System32\\cmd.exe', '/d', '/c', WT, '-w', '0', 'new-tab', 'node', `${dir}/run.mjs`, `${dir}/${name}.json`], { timeoutMs: 15_000 })
    return r?.exitCode ? String(r.stderr || `Windows Terminal answered ${r.exitCode}`).slice(0, 160) : undefined
  } catch (err) {
    return String((err as Error)?.message ?? err).slice(0, 160)
  }
}

/** handall here: your saved hand-offs, each in a terminal tab of its own. In words for the panel. */
export async function tabsForAll($: any, root: string, cwd: string): Promise<{ text: string; isBad: boolean }> {
  const r = (await $.process.run(['node', `${root}/skills/handall/tabs.mjs`, '--cwd', cwd], { timeoutMs: 200_000 }).catch((err: unknown) => ({ stdout: '', stderr: String(err) }))) as { stdout?: string; stderr?: string }
  let o: { started: string[]; running: string[]; desktop: string[]; unsaved: number; failed?: string }
  try { o = JSON.parse(String(r.stdout ?? '').trim().split('\n').pop()!) } catch { return { text: `handall: ${(String(r.stderr ?? '').trim() || 'its script gave no answer').split('\n')[0]!.slice(0, 160)}`, isBad: true } }
  const parts = [
    o.started.length > 0 && `${o.started.length} opened in a terminal tab each: ${o.started.join(', ')}.`,
    o.running.length > 0 && `${o.running.length} at work in a terminal already.`,
    o.desktop.length > 0 && `${o.desktop.length} left alone, open in the desktop app: ${o.desktop.join(', ')}.`,
    o.unsaved > 0 && `${o.unsaved} still being saved: press again.`,
    o.failed && `${o.failed}.`,
  ].filter(Boolean)
  return { text: `handall: ${parts.join(' ') || 'there is no saved hand-off.'}`, isBad: o.failed !== undefined }
}
