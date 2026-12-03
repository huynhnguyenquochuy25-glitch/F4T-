$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backupScript = Join-Path $projectRoot 'backup-postgres.js'
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCommand) {
    throw 'Không tìm thấy node.exe. Hãy cài Node.js hoặc mở lại PowerShell sau khi cài.'
}
if (-not (Test-Path -LiteralPath $backupScript)) {
    throw "Không tìm thấy script sao lưu: $backupScript"
}

$documentsDir = [Environment]::GetFolderPath('MyDocuments')
$backupDir = Join-Path $documentsDir 'F4T Studio Backups'

$taskName = 'F4T Studio PostgreSQL Daily Backup'
$action = New-ScheduledTaskAction -Execute $nodeCommand.Source -Argument ('"{0}"' -f $backupScript) -WorkingDirectory $projectRoot
$trigger = New-ScheduledTaskTrigger -Daily -At '2:30 AM'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

try {
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Sao lưu PostgreSQL F4T Studio hằng ngày; cần đăng nhập Windows và PostgreSQL đang chạy.' -Force | Out-Null
} catch {
    Write-Warning 'Không dùng được ScheduledTasks PowerShell API; đang thử schtasks.exe.'
    $taskRun = '"{0}" "{1}"' -f $nodeCommand.Source, $backupScript
    & schtasks.exe /Create /TN $taskName /SC DAILY /ST 02:30 /TR $taskRun /F /RL LIMITED
    if ($LASTEXITCODE -ne 0) {
        throw 'Không tạo được lịch tự động trong môi trường này. Hãy thử npm run backup:install trong PowerShell Windows thông thường hoặc dùng Task Scheduler.'
    }
}

Write-Host "Đã tạo lịch '$taskName' chạy mỗi ngày lúc 02:30 (giờ máy tính)."
Write-Host "Thư mục lưu (được tạo ở lần chạy backup đầu tiên): $backupDir"
Write-Host 'Lịch chạy khi bạn đã đăng nhập Windows; nếu máy đang tắt, sẽ chạy bù khi đăng nhập lại.'
