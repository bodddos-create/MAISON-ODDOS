# Oddos Device Security 1.1 - Windows PowerShell 5.1+
# Read-only audit. No network, no background service, no security settings changes.
[CmdletBinding()]
param([switch]$Install)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'Windows is required.' }
$root = Join-Path $env:LOCALAPPDATA 'OddosDeviceSecurity'
$reports = Join-Path $root 'Reports'
New-Item -ItemType Directory -Path $reports -Force | Out-Null
if ($Install) {
    $target = Join-Path $root 'OddosDeviceSecurity.ps1'
    if ($PSCommandPath -ne $target) {
        Copy-Item -LiteralPath $PSCommandPath -Destination $target -Force
        # Preserve the downloaded-file zone mark, when present.
        $zone = Get-Content -LiteralPath $PSCommandPath -Stream Zone.Identifier -ErrorAction SilentlyContinue
        if ($zone) { Set-Content -LiteralPath $target -Stream Zone.Identifier -Value $zone }
    }
    $programs = [Environment]::GetFolderPath('Programs')
    if (-not (Test-Path -LiteralPath $programs)) { throw 'Start menu folder not available.' }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut((Join-Path $programs 'Oddos Device Security.lnk'))
    $shortcut.TargetPath = Join-Path $PSHOME 'powershell.exe'
    $shortcut.Arguments = '-NoProfile -File "' + $target + '"'
    $shortcut.WorkingDirectory = $root
    $shortcut.Description = 'Oddos Device Security - local read-only report'
    $shortcut.Save()
    Write-Host 'Installed in the current user Start menu.' -ForegroundColor Green
}
function Read-Flag($value) {
    if ($value -is [bool]) { return $value }
    return $null
}
function Date-Utc($value) {
    if ($null -eq $value) { return $null }
    try {
        $d = [datetime]$value
        if ($d.Year -lt 2000) { return $null }
        return $d.ToUniversalTime().ToString('o')
    } catch { return $null }
}
$r = [ordered]@{
    schema = 'oddos.windows.report.v2'
    generatedAt = [datetime]::UtcNow.ToString('o')
    antivirusProviders = $null
    antivirusHealth = $null
    defenderEnabled = $null
    realTimeEnabled = $null
    signaturesAt = $null
    lastQuickScanAt = $null
    activeThreats = $null
    firewallProfiles = $null
    lastHotfixAt = $null
    systemDiskProtected = $null
}
Write-Host 'Reading Windows security status. No settings are changed.'
# Names only; never infer protection from undocumented productState flags.
try {
    $items = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct -ErrorAction Stop)
    $r.antivirusProviders = @($items | ForEach-Object {
        $name = ([string]$_.displayName -replace '[\x00-\x1f\x7f]', '').Trim()
        if ($name.Length -gt 80) { $name = $name.Substring(0,80) }
        if ($name) { $name }
    } | Sort-Object -Unique | Select-Object -First 12)
} catch { Write-Host 'Antivirus provider list unavailable.' }
# Official Windows Security Center aggregate antivirus health API.
try {
    if (-not ('Oddos.WscHealth' -as [type])) {
        Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
namespace Oddos {
    public static class WscHealth {
        [DllImport("wscapi.dll", ExactSpelling=true)]
        public static extern int WscGetSecurityProviderHealth(uint providers, out int health);
    }
}
'@ -ErrorAction Stop
    }
    [int]$health = -1
    $hr = [Oddos.WscHealth]::WscGetSecurityProviderHealth(4, [ref]$health)
    if ($hr -eq 0) {
        switch ($health) {
            0 { $r.antivirusHealth = 'good' }
            1 { $r.antivirusHealth = 'not_monitored' }
            2 { $r.antivirusHealth = 'poor' }
            3 { $r.antivirusHealth = 'snoozed' }
        }
    }
} catch { Write-Host 'Windows Security Center health unavailable.' }
try {
    $m = Get-MpComputerStatus -ErrorAction Stop
    $r.defenderEnabled = Read-Flag $m.AntivirusEnabled
    $r.realTimeEnabled = Read-Flag $m.RealTimeProtectionEnabled
    $r.signaturesAt = Date-Utc $m.AntivirusSignatureLastUpdated
    $r.lastQuickScanAt = Date-Utc $m.QuickScanEndTime
} catch { Write-Host 'Defender status unavailable.' }
try {
    $threats = @(Get-MpThreat -ErrorAction Stop)
    if (@($threats | Where-Object { $_.IsActive -isnot [bool] }).Count -eq 0) {
        $r.activeThreats = @($threats | Where-Object { $_.IsActive -eq $true }).Count
    }
} catch { Write-Host 'Defender threat status unavailable.' }
try {
    $profiles = @(Get-NetFirewallProfile -PolicyStore ActiveStore -ErrorAction Stop)
    $out = @{}
    foreach ($name in @('Domain','Private','Public')) {
        $p = @($profiles | Where-Object { $_.Name -eq $name })
        if ($p.Count -eq 1) {
            $s = [string]$p[0].Enabled
            if ($s -eq 'True') { $out[$name.ToLowerInvariant()] = $true }
            elseif ($s -eq 'False') { $out[$name.ToLowerInvariant()] = $false }
            else { $out[$name.ToLowerInvariant()] = $null }
        } else { $out[$name.ToLowerInvariant()] = $null }
    }
    $r.firewallProfiles = $out
} catch { Write-Host 'Firewall status unavailable.' }
try {
    $dates = @(Get-HotFix -ErrorAction Stop | Where-Object { $_.InstalledOn -is [datetime] } | Sort-Object InstalledOn -Descending)
    if ($dates.Count -gt 0) { $r.lastHotfixAt = Date-Utc $dates[0].InstalledOn }
} catch { Write-Host 'Hotfix history unavailable.' }
try {
    $v = Get-BitLockerVolume -MountPoint $env:SystemDrive -ErrorAction Stop
    if ([string]$v.ProtectionStatus -eq 'On' -and [string]$v.VolumeStatus -eq 'FullyEncrypted') { $r.systemDiskProtected = $true }
    elseif ([string]$v.ProtectionStatus -eq 'Off' -or [string]$v.VolumeStatus -eq 'FullyDecrypted') { $r.systemDiskProtected = $false }
} catch { Write-Host 'Disk encryption status unavailable.' }
$file = Join-Path $reports ('Oddos-rapport-' + [datetime]::Now.ToString('yyyyMMdd-HHmmss') + '.json')
$r | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $file -Encoding UTF8
Write-Host ('Report saved: ' + $file) -ForegroundColor Green
Write-Host 'In Pilotage Oddos > Security, import this JSON file. Nothing has been sent.'
try { Invoke-Item -LiteralPath $reports } catch {}
