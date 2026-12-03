$ErrorActionPreference = 'Stop'
$taskName = 'F4T Studio PostgreSQL Daily Backup'
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Đã xóa lịch '$taskName'. Các file sao lưu cũ vẫn được giữ nguyên."
} else {
    Write-Host "Không tìm thấy lịch '$taskName'."
}
