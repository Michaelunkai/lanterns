// Pictures for the orange box of a session: from the clipboard, or from picture files named in the text, as a terminal
// writes them when they are dropped on it. Each becomes a file of its own that Claude can open, and goes with the demand.
import type { Demand } from './demand'

export type Pic = { path: string; /** "1280 × 720", or the file's own name. */ name: string; /** Of its bytes: the same picture twice is one. */ sum?: string }
/** What Claude opens as it is. Every other kind is turned into one of these. */
const KINDS = 'png|jpe?g|gif|webp|bmp|dib|tiff?|ico|heic|heif|avif|jxr|wdp|hdp|jfif|svg'
const NAMED = new RegExp(`(?<![\\w:/\\\\])(?:file:///)?(?:"((?:[A-Za-z]:|\\\\\\\\|/)[^"\\n]+\\.(?:${KINDS}))"|'((?:[A-Za-z]:|\\\\\\\\|/)[^'\\n]+\\.(?:${KINDS}))'|((?:[A-Za-z]:[\\\\/]|\\\\\\\\|/(?=[\\w.]+/))[^\\s"'<>|]+\\.(?:${KINDS})))(?![\\w.])`, 'gi')
/** The picture files named in a text, and the text with a short word in the place of each. `from`: how many there are already. */
export function picturesIn(text: string, from = 0): { text: string; paths: string[] } {
  const paths: string[] = []
  const out = text.replace(NAMED, (_, a?: string, b?: string, c?: string) => {
    const p = (a ?? b ?? c)!
    let i = paths.indexOf(p)
    if (i < 0) i = paths.push(p) - 1
    return `[Image #${from + i + 1}]`
  })
  return { text: out, paths }
}
/** What a demand says of its pictures to the session that gets it. */
export const picturesSaid = (d: Pick<Demand, 'pics'>): string => d.pics?.length
  ? `\n\n${d.pics.length === 1 ? 'The user attached a picture' : `The user attached ${d.pics.length} pictures`}. Open ${d.pics.length === 1 ? 'it' : 'each'} with your Read tool before you plan or answer:\n${d.pics.map((p, i) => `[Image #${i + 1}] ${p.path}`).join('\n')}`
  : ''

// Takes what the clipboard holds, a picture or picture files, or the files it is given, and leaves each as a file Claude
// can open: one it knows is copied, any other is drawn anew as PNG. Too large for a request, it is made smaller.
const SCRIPT = `param([string]$Dir, [string]$Id, [string]$List)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName PresentationCore, WindowsBase, System.Windows.Forms
$out = New-Object Collections.ArrayList; $script:n = 0
[void][IO.Directory]::CreateDirectory($Dir)
Get-ChildItem $Dir -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force -ErrorAction SilentlyContinue
function Next([string]$ext) { $script:n++; Join-Path $Dir ("$Id-$($script:n)$ext") }
function Save($src, [string]$name) {
  $most = [Math]::Max($src.PixelWidth, $src.PixelHeight)
  if ($most -gt 4000) { $f = 4000 / $most; $src = New-Object Windows.Media.Imaging.TransformedBitmap $src, (New-Object Windows.Media.ScaleTransform $f, $f) }
  $p = Next '.png'; $e = New-Object Windows.Media.Imaging.PngBitmapEncoder; $e.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($src))
  $s = [IO.File]::Create($p); try { $e.Save($s) } finally { $s.Close() }
  if (-not $name) { $name = "$($src.PixelWidth) x $($src.PixelHeight)" }
  [void]$out.Add(@{ path = $p.Replace('\\', '/'); name = $name; sum = (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash })
}
# The newest picture of the clipboard's history (Win+V), for when something else was copied since.
function Past {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  [void][Windows.ApplicationModel.DataTransfer.Clipboard,Windows.ApplicationModel.DataTransfer,ContentType=WindowsRuntime]
  $as = ([WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' })[0]
  $wait = { param($op, [type]$t) $k = $as.MakeGenericMethod($t).Invoke($null, @($op)); [void]$k.Wait(4000); $k.Result }
  $r = & $wait ([Windows.ApplicationModel.DataTransfer.Clipboard]::GetHistoryItemsAsync()) ([Windows.ApplicationModel.DataTransfer.ClipboardHistoryItemsResult])
  foreach ($x in $r.Items) {
    if (-not $x.Content.Contains('Bitmap')) { continue }
    $ref = & $wait ($x.Content.GetBitmapAsync()) ([Windows.Storage.Streams.RandomAccessStreamReference,Windows.Storage.Streams,ContentType=WindowsRuntime])
    $s = & $wait ($ref.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime])
    $n = [IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($s)
    try { Save ([Windows.Media.Imaging.BitmapDecoder]::Create($n, 'PreservePixelFormat', 'OnLoad').Frames[0]) '' } finally { $n.Dispose() }
    return
  }
}
function Take([string]$f) {
  if (-not [IO.File]::Exists($f)) { return }
  $ext = [IO.Path]::GetExtension($f).ToLower(); $name = [IO.Path]::GetFileName($f)
  if ($ext -match '^\\.(png|jpg|jpeg|gif|webp|svg)$' -and (Get-Item -LiteralPath $f).Length -lt 3600000) { $p = Next $ext; Copy-Item -LiteralPath $f $p; [void]$out.Add(@{ path = $p.Replace('\\', '/'); name = $name }); return }
  $s = [IO.File]::OpenRead($f)
  try { $d = [Windows.Media.Imaging.BitmapDecoder]::Create($s, 'PreservePixelFormat', 'OnLoad'); Save $d.Frames[0] $name } finally { $s.Close() }
}
$why = ''
try {
  if ($List) { foreach ($f in [IO.File]::ReadAllLines($List)) { if ($f) { try { Take $f } catch { $why = "$([IO.Path]::GetFileName($f)): $($_.Exception.Message)" } } } }
  else {
    $files = @([Windows.Forms.Clipboard]::GetFileDropList() | Where-Object { $_ -match '\\.(${KINDS})$' })
    if ($files.Count) { foreach ($f in $files) { try { Take $f } catch { $why = "$([IO.Path]::GetFileName($f)): $($_.Exception.Message)" } } }
    else {
      $png = [Windows.Forms.Clipboard]::GetData('PNG')
      if ($png -is [IO.Stream]) { Save ([Windows.Media.Imaging.BitmapDecoder]::Create($png, 'PreservePixelFormat', 'OnLoad').Frames[0]) '' }
      elseif ([Windows.Forms.Clipboard]::ContainsImage()) {
        $m = New-Object IO.MemoryStream; [Windows.Forms.Clipboard]::GetImage().Save($m, [Drawing.Imaging.ImageFormat]::Png); $m.Position = 0
        Save ([Windows.Media.Imaging.BitmapDecoder]::Create($m, 'PreservePixelFormat', 'OnLoad').Frames[0]) ''
      }
      else { Past }
    }
  }
} catch { $why = $_.Exception.Message }
ConvertTo-Json @{ pics = @($out); why = $why } -Compress -Depth 4
`
/** The pictures of the clipboard, or of the files named. `why`: what went wrong with one of them. */
export async function takePictures($: any, root: string, id: string, paths?: string[]): Promise<{ pics: Pic[]; why: string }> {
  const dir = `${root}/lanterns/pictures`, script = `${root}/lanterns/new/picture.ps1`, list = `${root}/lanterns/new/${id}.txt`
  await $.fs.write(script, SCRIPT)
  if (paths) await $.fs.write(list, '\ufeff' + paths.map(p => p.replace(/^file:\/\/\//, '')).join('\r\n'))
  const r = await $.process.run(['C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', '-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', script, '-Dir', dir, '-Id', id, ...(paths ? ['-List', list] : [])], { timeoutMs: 20_000 })
  if (paths) void $.fs.remove(list).catch(() => undefined)
  try {
    const j = JSON.parse(String(r?.stdout ?? '').trim().split('\n').pop()!) as { pics?: Pic[]; why?: string }
    return { pics: (j.pics ?? []).filter(p => typeof p?.path === 'string'), why: String(j.why ?? '') }
  } catch { return { pics: [], why: String(r?.stderr || 'the pictures could not be read').trim().split('\n')[0]!.slice(0, 160) } }
}
