$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$script = Join-Path $root 'automation/nexus-launcher.ps1'
$expected = @('creator.publish','creator.diffuse','creator.analytics','creator.interactions','creator.homepages','game.ab','game.gamma','game.delta','game.wiki','game.community','game.observation','learn.basic','learn.story','learn.creators','learn.youtube')
$urls = @(& $script -NoLaunch)
if ($urls.Count -ne 15) { throw 'Expected exactly 15 navigation entries' }
for ($i=0; $i -lt 15; $i++) {
  $target = 'https://inertia77.github.io/GUCC/apps/action-hub/?action=' + $expected[$i]
  if ($urls[$i] -cne $target) { throw 'Action route mismatch' }
  $single = @(& $script -Action $expected[$i] -NoLaunch)
  if ($single.Count -ne 1 -or $single[0] -cne $target) { throw 'Direct action mismatch' }
}
$rejected = $false
try { & $script -Action 'invalid' -NoLaunch } catch { $rejected = $true }
if (-not $rejected) { throw 'Invalid action not rejected' }
Write-Host 'NEXUS Windows launcher 15 routes and NoLaunch PASS'
