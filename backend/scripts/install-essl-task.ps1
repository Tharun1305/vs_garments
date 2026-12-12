$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path "$PSScriptRoot\..\..").Path
$BackendDir = Join-Path $RepoRoot "backend"
$LogDir = Join-Path $BackendDir ".cache"
$LogFile = Join-Path $LogDir "essl-agent.log"
$TaskName = "VSGarments-ESSL-SyncAgent"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$NodeExe = (Get-Command node.exe -ErrorAction Stop).Source
$TsxCli = Join-Path $BackendDir "node_modules\tsx\dist\cli.mjs"
$AgentScript = Join-Path $BackendDir "src\scripts\essl-agent.ts"

if (-not (Test-Path $TsxCli)) {
  throw "tsx CLI not found at $TsxCli. Run npm install inside $BackendDir first."
}

$CmdArgs = "/c `"`"$NodeExe`" `"$TsxCli`" `"$AgentScript`" >> `"$LogFile`" 2>&1`""

$Action = New-ScheduledTaskAction `
  -Execute "cmd.exe" `
  -Argument $CmdArgs `
  -WorkingDirectory $BackendDir

$Triggers = @(
  (New-ScheduledTaskTrigger -AtStartup),
  (New-ScheduledTaskTrigger -AtLogOn)
)

$Settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew `
  -RestartCount 5 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit (New-TimeSpan -Days 365)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $Action `
  -Trigger $Triggers `
  -Settings $Settings `
  -Description "Continuous eSSL X2008 attendance sync agent for VS Garments HRMS" `
  -Force | Out-Null

Write-Host "Scheduled Task '$TaskName' registered (WorkingDirectory=$BackendDir, Log=$LogFile)."
Write-Host "Start it manually with: Start-ScheduledTask -TaskName $TaskName"
