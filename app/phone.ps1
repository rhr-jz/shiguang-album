# Windows Shell/WPD, read-only on the source device. No commands are built from filenames.
param([Parameter(Mandatory=$true)][string]$RequestPath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$req = Get-Content -LiteralPath $RequestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$shell = New-Object -ComObject Shell.Application
function Write-EventJson($record) {
    [Console]::WriteLine((ConvertTo-Json -InputObject $record -Compress -Depth 5))
    [Console]::Out.Flush()
}
function Get-EntryKey($value) {
    $h = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($value))).Replace('-','') }
    finally { $h.Dispose() }
}
function Test-SafeName([string]$s) {
    return ($s -and $s -notmatch '^[.]|[\\/:*?"<>|\x00-\x1f]|[ .]$|^(desktop\.ini|CON|AUX|PRN|NUL|COM[0-9]|LPT[0-9])(\.|$)|^(hiddenAlbum|private|secure folder|locked folder|隐藏相册|已隐藏|私密|回收站|保密柜)')
}
function Get-RealName($item) {
    $n = $null
    try { $n = $item.ExtendedProperty('System.FileName') } catch {}
    if (!$n) { $n = $item.Name }
    if (!$item.IsFolder -and ![IO.Path]::GetExtension($n)) {
        try {
            $ext = $item.ExtendedProperty('System.FileExtension')
            if ($ext -match '^\.[a-zA-Z0-9]{2,5}$') { $n += $ext }
        } catch {}
    }
    return [string]$n
}
function Read-MediaFolder($folder, $relative, $depth) {
    if ($depth -gt 24) { return }
    $items = $folder.Items()
    if (!$items.Count) {
        Start-Sleep -Milliseconds 350
        $items = $folder.Items()
    }
    try { if ($folder.ParseName('.nomedia')) { return } } catch {}
    foreach ($item in $items) {
        if ($req.limit -and $script:copied -ge $req.limit) { return }
        if (Test-Path -LiteralPath $req.cancel) { throw 'cancelled' }
        if ($item.IsLink) { continue }
        $name = Get-RealName $item
        if (!(Test-SafeName $name)) { continue }
        $path = "$relative/$name"
        if ($item.IsFolder) {
            if (!$item.IsLink) { Read-MediaFolder $item.GetFolder $path ($depth+1) }
            continue
        }
        $ext = [IO.Path]::GetExtension($name).TrimStart('.').ToLowerInvariant()
        if ($req.ext -notcontains $ext) { continue }
        $size = 0
        try { $size = [long]$item.ExtendedProperty('System.Size') } catch {}
        if (!$size) { try { $size = [long]$item.Size } catch {} }
        if ($size -le 0) { Write-EventJson @{event='failed';name=$name;error='unavailable'};continue }
        try {
            $drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($req.stage))
            if ($drive.AvailableFreeSpace -lt ($size + 256MB)) { throw 'space' }
            $dir = Join-Path $req.stage ([guid]::NewGuid().ToString('N'))
            [void][IO.Directory]::CreateDirectory($dir)
            $dest = $shell.NameSpace($dir)
            $target = Join-Path $dir $name
            Write-EventJson @{event='copy';name=$name;size=$size}
            $dest.CopyHere($item,1556)
            $until = [DateTime]::Now.AddSeconds([Math]::Max(60.0,($size/1MB)*3))
            while ($true) {
                if (Test-Path -LiteralPath $req.cancel) { throw 'cancelled' }
                if ([IO.File]::Exists($target) -and (Get-Item -LiteralPath $target).Length -eq $size) {
                    try {
                        $probe = [IO.File]::Open($target,'Open','Read','None')
                        $probe.Dispose()
                        break
                    } catch [IO.IOException] {}
                }
                if ([DateTime]::Now -gt $until) { throw 'timeout' }
                Start-Sleep -Milliseconds 150
            }
            Write-EventJson @{event='file';file=$target;source=$path;size=$size}
            $script:copied++
            # Wait for the consumer. A slow decoder must not fill the staging volume.
            while (Test-Path -LiteralPath $target) {
                if (Test-Path -LiteralPath $req.cancel) { throw 'cancelled' }
                Start-Sleep -Milliseconds 60
            }
        } catch {
            if ($_.Exception.Message -in @('space','cancelled')) { throw }
            Write-EventJson @{event='failed';name=$name;error='transfer'}
            if ($_.Exception.Message -eq 'timeout') { throw }
        }
    }
}
function Find-Roots($folder,$label,$device,$depth) {
    if ($depth -gt 2) { return }
    foreach ($entry in $folder.Items()) {
        if (!$entry.IsFolder -or $entry.IsLink -or !(Test-SafeName $entry.Name)) { continue }
        $n=$entry.Name
        $title="$label / $n"
        if ($n -match '^(DCIM|Pictures|Movies|Camera|Images|照片|图片|相机|视频|相片|照片图库|カメラ|사진|Bilder|Imágenes|Immagini|Fotos|Фотографии|\d{6}[_a-zA-Z0-9]*|\d{3}APPLE)$') {
            $id=Get-EntryKey "$device|$title|$($entry.Path)"
            if ($req.action -eq 'list') { Write-EventJson @{event='root';id=$id;title=$title} }
            elseif ($req.roots -contains $id) {
                $script:found++
                Read-MediaFolder $entry.GetFolder $n 0
            }
        } elseif (($depth -eq 0 -and $n -notmatch '^(Android|Download|Music|Documents)$') -or ($depth -eq 1 -and $n -match '^(storage|media|internal storage|SD Card|内部存储|存储卡|100MEDIA)$')) {
            Find-Roots $entry.GetFolder $title $device ($depth+1)
        }
    }
}
$script:found = 0
$script:copied = 0
try {
    if ($req.fixture) {
        # CLI integration test only. The HTTP bridge never accepts paths.
        Find-Roots ($shell.NameSpace([string]$req.fixture)) 'Fixture' 'Fixture' 0
    } else {
        foreach ($device in $shell.NameSpace(17).Items()) {
            if (!$device.IsFolder -or $device.IsFileSystem -or $device.IsLink) { continue }
            if ($device.Path -notmatch 'usb#|wpd|mtp#|ptp#|35786d3c-b075-49b9-88dd-029876e11c01|vid_[0-9a-f]{4}' -and $device.Name -notmatch 'iphone|ipad|android|portable device|便携设备') { continue }
            Write-EventJson @{event='device';title=$device.Name}
            try { Find-Roots $device.GetFolder $device.Name $device.Path 0 }
            catch {
                if ($req.action -eq 'copy') { throw }
                Write-EventJson @{event='locked'}
            }
        }
        foreach ($drive in [IO.DriveInfo]::GetDrives()) {
            if ($drive.DriveType -ne [IO.DriveType]::Removable -or !$drive.IsReady) { continue }
            $dir=Join-Path $drive.RootDirectory.FullName 'DCIM'
            if (![IO.Directory]::Exists($dir)) { continue }
            if (((Get-Item -LiteralPath $dir -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { continue }
            $title="可移动盘 $($drive.Name) / DCIM"
            $id=Get-EntryKey "$title|$($drive.VolumeLabel)|$($drive.TotalSize)"
            if ($req.action -eq 'list') { Write-EventJson @{event='root';id=$id;title=$title} }
            elseif ($req.roots -contains $id) {
                $script:found++
                Read-MediaFolder ($shell.NameSpace($dir)) 'DCIM' 0
            }
        }
    }
    if ($req.action -eq 'copy' -and $script:found -ne $req.roots.Count) { throw 'offline' }
} catch {
    $reason=$_.Exception.Message
    if ($reason -notin @('space','cancelled','timeout','offline')) { $reason='offline' }
    Write-EventJson @{event='error';error=$reason}
    exit 1
}
