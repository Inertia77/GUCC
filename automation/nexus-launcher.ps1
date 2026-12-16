[CmdletBinding()]
param(
  [ValidateSet('creator.publish','creator.diffuse','creator.analytics','creator.interactions','creator.homepages','game.ab','game.gamma','game.delta','game.wiki','game.community','game.observation','learn.basic','learn.story','learn.creators','learn.youtube')]
  [string]$Action,
  [switch]$NoLaunch
)
$ErrorActionPreference = 'Stop'
# Only navigation IDs are fixed. Game policies and source URLs are resolved in GUCC.
$Base = 'https://inertia77.github.io/GUCC/apps/action-hub/'
$Actions = @(
  [pscustomobject]@{ Id = 'creator.publish'; Title = '内容发布' }
  [pscustomobject]@{ Id = 'creator.diffuse'; Title = '发布后扩散' }
  [pscustomobject]@{ Id = 'creator.analytics'; Title = '数据分析' }
  [pscustomobject]@{ Id = 'creator.interactions'; Title = '互动管理' }
  [pscustomobject]@{ Id = 'creator.homepages'; Title = '平台主页' }
  [pscustomobject]@{ Id = 'game.ab'; Title = 'αβ 核心与伴随官方情报' }
  [pscustomobject]@{ Id = 'game.gamma'; Title = 'γ 自由游戏官方情报' }
  [pscustomobject]@{ Id = 'game.delta'; Title = 'δ 观测游戏官方情报' }
  [pscustomobject]@{ Id = 'game.wiki'; Title = '官方角色与图鉴' }
  [pscustomobject]@{ Id = 'game.community'; Title = '官方社区' }
  [pscustomobject]@{ Id = 'game.observation'; Title = '独立情报观察源（非正式研究）' }
  [pscustomobject]@{ Id = 'learn.basic'; Title = '基础理解参考 UP主' }
  [pscustomobject]@{ Id = 'learn.story'; Title = '游戏剧情解析 UP主' }
  [pscustomobject]@{ Id = 'learn.creators'; Title = '值得学习的 UP主' }
  [pscustomobject]@{ Id = 'learn.youtube'; Title = 'YouTube 游戏解说参考' }
)
function Open-Action([string]$Id) {
  $entry = $Actions | Where-Object { $_.Id -ceq $Id }
  if (-not $entry) { throw 'Unknown action ID' }
  $url = $Base + '?action=' + [uri]::EscapeDataString($entry.Id)
  if ($NoLaunch) { Write-Output $url; return }
  Start-Process $url
}
if ($Action) { Open-Action $Action; return }
if ($NoLaunch) {
  foreach ($item in $Actions) { Open-Action $item.Id }
  return
}
while ($true) {
  Write-Host ''
  Write-Host '========== GUCC / NEXUS ACTION HUB =========='
  for ($i = 0; $i -lt $Actions.Count; $i++) {
    if ($i -eq 0) { Write-Host '创作运营' }
    if ($i -eq 5) { Write-Host '游戏情报' }
    if ($i -eq 11) { Write-Host '学习参考' }
    Write-Host ('  {0:00}. {1}' -f ($i+1),$Actions[$i].Title)
  }
  Write-Host '  Q. 退出'
  Write-Host '在浏览器中读取实时配置，登录后点击启动所选；不会自动执行发布。'
  $choice = Read-Host '选择行动'
  if ($choice -match '^[qQ]$') { break }
  if ($choice -match '^[0-9]{1,2}$') {
    $n = [int]$choice
    if ($n -ge 1 -and $n -le $Actions.Count) { Open-Action $Actions[$n-1].Id; continue }
  }
  Write-Host '无效编号。'
}
