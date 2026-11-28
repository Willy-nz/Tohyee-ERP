# Installs the freshly built TohyeeSetup on this (throwaway CI) Windows
# machine and checks it end to end: services, health, first-time setup
# (including two-step sign-in), creating an organisation, the Tohyee server
# app (tray) reaching its server settings, surviving a service
# restart, updating in place (signing in with a backup code), update
# signatures with the installed copies (UPD14-UPD19), updates that
# fail (nothing changed, or the old version put back: UPD10-UPD13), the
# bundled cloudflared, an analytics CSV load through the installed DuckDB, and
# uninstalling. Needs Administrator (GitHub's Windows runners are).

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$out = Join-Path $root 'dist\windows'
$setup = Get-ChildItem (Join-Path $out 'TohyeeSetup-*.exe') | Select-Object -First 1
$dataRoot = Join-Path $env:ProgramData 'Tohyee'
$installDir = Join-Path $env:ProgramFiles 'Tohyee'
$url = 'http://localhost:3000'
$origin = @{ Origin = $url }
# Server settings: this computer only, on the main port + 1.
$adminUrl = 'http://localhost:3001'
$adminOrigin = @{ Origin = $adminUrl }

# Authenticator code (RFC 6238) for the two-step sign-in check.
function Get-TotpCode([string]$Secret, [long]$UnixSeconds = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) {
  $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  $key = New-Object System.Collections.Generic.List[byte]
  [long]$buffer = 0
  $bits = 0
  foreach ($char in $Secret.ToUpperInvariant().Replace(' ', '').ToCharArray()) {
    $buffer = (($buffer -shl 5) -bor $alphabet.IndexOf($char)) -band 0xFFFF
    $bits += 5
    if ($bits -ge 8) {
      $key.Add([byte](($buffer -shr ($bits - 8)) -band 255))
      $bits -= 8
    }
  }
  $counter = [BitConverter]::GetBytes([long][Math]::Floor($UnixSeconds / 30.0))
  if ([BitConverter]::IsLittleEndian) { [Array]::Reverse($counter) }
  $hmac = New-Object System.Security.Cryptography.HMACSHA1 (, $key.ToArray())
  $hash = $hmac.ComputeHash($counter)
  $offset = $hash[$hash.Length - 1] -band 0x0f
  $binary = (([long]$hash[$offset] -band 0x7f) -shl 24) -bor ([long]$hash[$offset + 1] -shl 16) -bor ([long]$hash[$offset + 2] -shl 8) -bor [long]$hash[$offset + 3]
  return ($binary % 1000000).ToString('000000')
}

# -StartIn: the folder setup is started "in" (its current folder), as a program that starts it passes on its own.
function Install-Tohyee([string]$Label, [string[]]$Extra = @(), [int]$Expect = 0, [string]$StartIn = '') {
  Write-Host "== Install ($Label)"
  $log = Join-Path $out "install-$Label.log"
  $start = @{ FilePath = $setup.FullName; ArgumentList = (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', "/LOG=`"$log`"") + $Extra) }
  if ($StartIn) { $start.WorkingDirectory = $StartIn }
  $process = Start-Process @start -Wait -PassThru
  if ($process.ExitCode -ne $Expect) { throw "Setup exited with $($process.ExitCode), expected $Expect" }
}

$setupVersion = $setup.BaseName -replace '^TohyeeSetup-', ''
$statusFile = Join-Path $dataRoot 'update-status\status.json'

function Read-UpdaterStatus {
  if (-not (Test-Path -LiteralPath $statusFile)) { throw 'update-status\status.json is missing.' }
  $status = Get-Content -LiteralPath $statusFile -Raw | ConvertFrom-Json
  Write-Host "status.json: $($status.state) v$($status.version): $($status.message)"
  return $status
}

# After any update, finished or undone: no half-done update is left behind,
# and Windows restarts the services by itself again (update-guard.ps1 turns
# that off while it works).
function Assert-NoUpdateLeftOver {
  if (Test-Path -LiteralPath (Join-Path $installDir 'previous')) { throw "The old program was left in $installDir\previous." }
  if (Test-Path -LiteralPath (Join-Path $dataRoot 'update-state.json')) { throw 'update-state.json was left behind.' }
  foreach ($folder in @('app\server.js', 'node\node.exe', 'pgsql\bin\postgres.exe', 'scripts\configure-tohyee.ps1', 'tray\TohyeeTray.exe', 'cloudflared\cloudflared.exe')) {
    if (-not (Test-Path -LiteralPath (Join-Path $installDir $folder))) { throw "$folder is missing from $installDir." }
  }
  foreach ($name in @('Tohyee', 'TohyeePostgres')) {
    $failure = (& sc.exe qfailure $name) -join "`n"
    if ($failure -notmatch 'RESTART') { throw "$name won't be restarted by Windows if it stops:`n$failure" }
  }
  if (-not (Get-ScheduledTask -TaskName 'Tohyee update recovery' -TaskPath '\Tohyee\' -ErrorAction SilentlyContinue)) { throw 'The update recovery task was not set up.' }
}

function Wait-Healthy {
  for ($i = 0; $i -lt 90; $i++) {
    try {
      $response = Invoke-WebRequest -Uri "$url/api/health" -UseBasicParsing -TimeoutSec 5
      if ($response.StatusCode -eq 200) { Write-Host "Healthy: $($response.Content)"; return }
    } catch { }
    Start-Sleep -Seconds 2
  }
  throw 'Tohyee did not become healthy.'
}

function Assert-Services {
  foreach ($name in @('TohyeePostgres', 'Tohyee')) {
    $service = Get-Service -Name $name
    Write-Host "$name : $($service.Status), $($service.StartType)"
    if ($service.Status -ne 'Running') { throw "$name isn't running" }
    if ($service.StartType -ne 'Automatic') { throw "$name doesn't start automatically" }
  }
  # Tohyee runs as its own limited account, not SYSTEM.
  $runsAs = (Get-CimInstance Win32_Service -Filter "Name='Tohyee'").StartName
  Write-Host "Tohyee runs as $runsAs"
  if ($runsAs -ne 'NT SERVICE\Tohyee') { throw "The Tohyee service runs as $runsAs, not NT SERVICE\Tohyee." }
}

function Read-Settings {
  $settings = @{}
  foreach ($line in [System.IO.File]::ReadAllLines((Join-Path $dataRoot 'tohyee.env'))) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') { $settings[$Matches[1]] = $Matches[2] }
  }
  return $settings
}

# Issue #152: Tohyee uses ordinary database logins, and local users can't read its data.
function Assert-LeastPrivilege($Settings) {
  Write-Host '== Database logins and data folder permissions'
  $serviceConfig = [xml](Get-Content (Join-Path $dataRoot 'service\TohyeeServer.xml') -Raw)
  $runtimeUrl = ($serviceConfig.service.env | Where-Object name -eq 'DATABASE_URL').value
  $adminDbUrl = ($serviceConfig.service.env | Where-Object name -eq 'DATABASE_ADMIN_URL').value
  if (-not $runtimeUrl.StartsWith('postgresql://tohyee_app:')) { throw 'DATABASE_URL does not use the tohyee_app login.' }
  if (-not $adminDbUrl.StartsWith('postgresql://tohyee_admin:')) { throw 'DATABASE_ADMIN_URL does not use the tohyee_admin login.' }

  $psql = Join-Path $installDir 'pgsql\bin\psql.exe'
  $env:PGPASSWORD = $Settings['POSTGRES_PASSWORD']
  try {
    $roles = & $psql -h localhost -p $Settings['POSTGRES_PORT'] -U tohyee -d postgres -tAc "select rolname || ':' || rolsuper || ':' || rolcreatedb from pg_roles where rolname in ('tohyee_admin', 'tohyee_app') order by rolname"
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the database logins.' }
    $roles = @($roles | ForEach-Object { "$_".Trim() } | Where-Object { $_ })
    Write-Host "Logins: $($roles -join ', ')"
    if (($roles -join ',') -ne 'tohyee_admin:false:true,tohyee_app:false:false') { throw "Unexpected database logins: $($roles -join ', ')" }
    $owners = & $psql -h localhost -p $Settings['POSTGRES_PORT'] -U tohyee -d postgres -tAc "select distinct pg_get_userbyid(datdba) from pg_database where datname = 'tohyee' or datname like 'tohyee\_org\_%'"
    $owners = @($owners | ForEach-Object { "$_".Trim() } | Where-Object { $_ })
    if (($owners -join ',') -ne 'tohyee_admin') { throw "Tohyee's databases should all belong to tohyee_admin, not: $($owners -join ', ')" }
  } finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  }

  # Users (S-1-5-32-545), Authenticated Users (S-1-5-11) and Everyone (S-1-1-0).
  $everyone = @('S-1-5-32-545', 'S-1-5-11', 'S-1-1-0')
  foreach ($path in @($dataRoot, (Join-Path $dataRoot 'pgdata'), (Join-Path $dataRoot 'pgdata\base'), (Join-Path $dataRoot 'analytics'),
      (Join-Path $dataRoot 'backups'), (Join-Path $dataRoot 'logs'), (Join-Path $dataRoot 'tohyee.env'), (Join-Path $dataRoot 'service'))) {
    if (-not (Test-Path -LiteralPath $path)) { continue }
    $acl = Get-Acl -LiteralPath $path
    $sids = @($acl.Access | ForEach-Object { $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value })
    $open = @($sids | Where-Object { $everyone -contains $_ })
    if ($open.Count -ne 0) { throw "$path can be opened by every local user ($($open -join ', '))." }
  }
  # The folder itself is taken by Administrators (anything made inside it later
  # can belong to the admin account that ran the installer, which is fine).
  $rootOwner = (New-Object System.Security.Principal.NTAccount((Get-Acl -LiteralPath $dataRoot).Owner)).Translate([System.Security.Principal.SecurityIdentifier]).Value
  if ($rootOwner -ne 'S-1-5-32-544') { throw "$dataRoot belongs to $rootOwner, not Administrators." }
  $trayAcl = Get-Acl -LiteralPath (Join-Path $dataRoot 'tray.ini')
  $traySids = @($trayAcl.Access | ForEach-Object { $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value })
  if (-not ($traySids -contains 'S-1-5-32-545')) { throw 'tray.ini is no longer readable by the tray app.' }
  Write-Host 'Database logins and data folder permissions are as expected.'
}

function Show-Logs {
  Write-Host '== Logs'
  Get-ChildItem $out -Filter 'install-*.log' -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "--- $($_.Name)"; Get-Content $_.FullName -Tail 60 }
  Get-ChildItem (Join-Path $dataRoot 'logs') -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "--- $($_.Name)"; Get-Content $_.FullName -Tail 80 }
  Get-ChildItem (Join-Path $dataRoot 'pgdata\log') -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "--- pg $($_.Name)"; Get-Content $_.FullName -Tail 40 }
  Get-Service -Name 'Tohyee*' -ErrorAction SilentlyContinue | Format-Table -AutoSize | Out-Host
  & icacls.exe (Join-Path $dataRoot 'tohyee.env') | Out-Host
  & whoami.exe /groups | Select-String 'S-1-5-32-544|Mandatory Label' | Out-Host
}

try {
  Install-Tohyee 'first'
  Assert-Services
  Wait-Healthy
  $first = Read-Settings

  Write-Host '== First-time setup and an organisation'
  $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $body = @{ setupToken = $first['SETUP_TOKEN']; email = 'ci@example.com'; displayName = 'CI'; password = 'ci-password-long-enough-123' } | ConvertTo-Json
  $setupResult = Invoke-RestMethod -Uri "$url/api/auth/setup" -Method Post -ContentType 'application/json' -Headers $origin -Body $body -WebSession $session
  # The installer sets TOHYEE_SECRET_KEY, so two-step sign-in is required: set up an authenticator first.
  if (-not $first['TOHYEE_SECRET_KEY']) { throw 'The installer did not create TOHYEE_SECRET_KEY.' }
  if ($setupResult.stage -ne 'enrol') { throw "Expected to set up two-step sign-in after setup, got stage '$($setupResult.stage)'." }
  $enrolment = Invoke-RestMethod -Uri "$url/api/auth/two-step/enrol" -WebSession $session
  $confirm = @{ code = (Get-TotpCode $enrolment.secret) } | ConvertTo-Json
  $enrolled = Invoke-RestMethod -Uri "$url/api/auth/two-step/enrol" -Method Post -ContentType 'application/json' -Headers $origin -Body $confirm -WebSession $session
  if ($enrolled.backupCodes.Count -ne 10) { throw 'Two-step set-up did not return 10 backup codes.' }
  Write-Host 'Two-step sign-in set up.'
  $org = @{ id = 'ci'; displayName = 'CI Ltd'; baseCurrency = 'NZD'; ownerEmail = 'ci@example.com' } | ConvertTo-Json
  # Server settings answer only on the local server settings address, not the main one.
  $refused = $null
  try {
    Invoke-RestMethod -Uri "$url/api/admin/organisations" -Method Post -ContentType 'application/json' -Headers $origin -Body $org -WebSession $session | Out-Null
  } catch {
    $refused = [int]$_.Exception.Response.StatusCode
  }
  if ($refused -ne 403) { throw "Expected server settings to be refused on the main address (403), got '$refused'." }
  $created = Invoke-RestMethod -Uri "$adminUrl/api/admin/organisations" -Method Post -ContentType 'application/json' -Headers $adminOrigin -Body $org -WebSession $session
  Write-Host "Organisation: $($created.organisation.provisioningStatus), schema $($created.organisation.schemaVersion)"
  if ($created.organisation.provisioningStatus -ne 'ready') { throw 'The organisation was not provisioned.' }

  Write-Host '== Analytics (the installed DuckDB native library and a real CSV load)'
  $bindings = Join-Path $installDir 'app\node_modules\@duckdb\node-bindings-win32-x64'
  foreach ($nativeFile in @('duckdb.node', 'duckdb.dll')) {
    if (-not (Test-Path (Join-Path $bindings $nativeFile) -PathType Leaf)) { throw "$nativeFile was not installed." }
  }
  $enabled = Invoke-RestMethod -Uri "$url/api/organisations/ci/settings" -Method Patch -ContentType 'application/json' -Headers $origin -Body '{"analyticsEnabled":true}' -WebSession $session
  if ($enabled.settings.analyticsEnabled -ne $true) { throw 'Analytics was not enabled.' }
  $sourceFolder = Join-Path $dataRoot 'analytics-sources\ci'
  New-Item -ItemType Directory -Force -Path $sourceFolder | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $sourceFolder 'sales.csv'), "order_date,region,quantity,unit_price`n2025-01-05,Auckland,2,0.10`n2025-02-06,Otago,3,19.99`n")
  # Use the installed Node and admin tool with the service's actual database settings.
  $serviceConfig = [xml](Get-Content (Join-Path $dataRoot 'service\TohyeeServer.xml') -Raw)
  $previousDatabaseUrl = $env:DATABASE_URL
  $previousDatabaseAdminUrl = $env:DATABASE_ADMIN_URL
  $previousAnalyticsDir = $env:TOHYEE_ANALYTICS_DIR
  try {
    $env:DATABASE_URL = ($serviceConfig.service.env | Where-Object name -eq 'DATABASE_URL').value
    $env:DATABASE_ADMIN_URL = ($serviceConfig.service.env | Where-Object name -eq 'DATABASE_ADMIN_URL').value
    $env:TOHYEE_ANALYTICS_DIR = ($serviceConfig.service.env | Where-Object name -eq 'TOHYEE_ANALYTICS_DIR').value
    & (Join-Path $installDir 'node\node.exe') (Join-Path $installDir 'app\tohyee-admin.cjs') analytics folder --id ci --folder $sourceFolder
    if ($LASTEXITCODE -ne 0) { throw "Setting the analytics folder failed with exit code $LASTEXITCODE" }
  } finally {
    $env:DATABASE_URL = $previousDatabaseUrl
    $env:DATABASE_ADMIN_URL = $previousDatabaseAdminUrl
    $env:TOHYEE_ANALYTICS_DIR = $previousAnalyticsDir
  }
  $sourceBody = @{
    organisationId = 'ci'; name = 'Installed sales'; tableName = 'sales'; fileName = 'sales.csv'; reloadDaily = $false
    columns = @(
      @{ source = 'order_date'; name = 'order_date'; kind = 'date' },
      @{ source = 'region'; name = 'region'; kind = 'text' },
      @{ source = 'quantity'; name = 'quantity'; kind = 'quantity' },
      @{ source = 'unit_price'; name = 'unit_price'; kind = 'money' }
    )
  } | ConvertTo-Json -Depth 5
  $source = Invoke-RestMethod -Uri "$url/api/analytics/sources" -Method Post -ContentType 'application/json' -Headers $origin -Body $sourceBody -WebSession $session
  $loaded = Invoke-RestMethod -Uri "$url/api/analytics/sources/$($source.source.id)/load" -Method Post -ContentType 'application/json' -Headers $origin -Body '{"organisationId":"ci"}' -WebSession $session -TimeoutSec 120
  Write-Host "Installed DuckDB load: $($loaded.run.status), $($loaded.run.rowsLoaded) rows, $($loaded.run.milliseconds) ms"
  if ($loaded.run.status -ne 'ok' -or $loaded.run.rowsLoaded -ne 2) { throw "Installed DuckDB load failed: $($loaded.run.error)" }
  $analytics = Invoke-RestMethod -Uri "$url/api/analytics?organisationId=ci" -WebSession $session
  $savedRun = @($analytics.loads | Where-Object id -eq $loaded.run.id)[0]
  if ($savedRun.status -ne 'ok' -or $savedRun.rowsLoaded -ne 2) { throw 'The successful analytics load was not recorded.' }

  Write-Host '== Backups (the bundled pg_dump and pg_restore) and a restore as a copy'
  $backups = Invoke-RestMethod -Uri "$adminUrl/api/admin/backups" -Method Post -ContentType 'application/json' -Headers $adminOrigin -Body '{}' -WebSession $session -TimeoutSec 600
  $backups.runs | ForEach-Object { Write-Host "  $($_.organisationId): $($_.status) $($_.filePath) $($_.error)" }
  if (@($backups.runs | Where-Object { $_.status -ne 'ok' }).Count -ne 0 -or @($backups.runs).Count -ne 2) { throw 'The backups did not all succeed.' }
  $listed = Invoke-RestMethod -Uri "$adminUrl/api/admin/backups" -WebSession $session
  if ($listed.settings.folder -ne (Join-Path $dataRoot 'backups')) { throw "Unexpected backup folder $($listed.settings.folder)." }
  $ciFile = @($listed.files | Where-Object { $_.header.organisationId -eq 'ci' })[0].name
  $restoreBody = @{ file = $ciFile; id = 'ci-restored' } | ConvertTo-Json
  $restored = Invoke-RestMethod -Uri "$adminUrl/api/admin/backups/restore" -Method Post -ContentType 'application/json' -Headers $adminOrigin -Body $restoreBody -WebSession $session -TimeoutSec 600
  Write-Host "Restored: $($restored.organisation.id), $($restored.organisation.provisioningStatus)"
  if ($restored.organisation.provisioningStatus -ne 'ready') { throw 'The restored copy is not ready.' }

  Assert-LeastPrivilege $first

  Write-Host '== The Tohyee server app (tray icon and server settings)'
  $trayExe = Join-Path $installDir 'tray\TohyeeTray.exe'
  if (-not (Test-Path $trayExe)) { throw 'TohyeeTray.exe was not installed.' }
  $trayIni = Join-Path $dataRoot 'tray.ini'
  if (-not (Test-Path $trayIni)) { throw 'The installer did not write tray.ini.' }
  Get-Content $trayIni | Write-Host
  # Signs in (with the next authenticator code, since this one is used) and lists the organisations.
  $trayResult = Join-Path $env:TEMP 'tohyee-tray-self-test.txt'
  $env:TOHYEE_TRAY_TEST_EMAIL = 'ci@example.com'
  $env:TOHYEE_TRAY_TEST_PASSWORD = 'ci-password-long-enough-123'
  $env:TOHYEE_TRAY_TEST_CODE = Get-TotpCode $enrolment.secret ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 30)
  try {
    $tray = Start-Process -FilePath $trayExe -ArgumentList @('--self-test', "`"$trayResult`"") -Wait -PassThru
  } finally {
    Remove-Item Env:TOHYEE_TRAY_TEST_EMAIL, Env:TOHYEE_TRAY_TEST_PASSWORD, Env:TOHYEE_TRAY_TEST_CODE -ErrorAction SilentlyContinue
  }
  if (Test-Path $trayResult) { Get-Content $trayResult | Write-Host }
  if ($tray.ExitCode -ne 0) { throw "The Tohyee server app's self-test failed (exit code $($tray.ExitCode))." }

  Write-Host '== Update signatures, with the installed copies (UPD14-UPD19)'
  # The updater's check (scripts\release-signature.ps1, run as the updater
  # runs it: Windows PowerShell 5.1) and the server app's (TohyeeTray.exe),
  # with throwaway keys made inside the check: a good signature is accepted,
  # a changed file is refused.
  foreach ($file in @('scripts\release-signature.ps1', 'scripts\release-keys.txt', 'scripts\tohyee-updater.ps1')) {
    if (-not (Test-Path -LiteralPath (Join-Path $installDir $file))) { throw "$file was not installed." }
  }
  $powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  & $powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'test-release-signature.ps1') `
    -Library (Join-Path $installDir 'scripts\release-signature.ps1') -ShippedKeys (Join-Path $installDir 'scripts\release-keys.txt') -TrayExe $trayExe
  if ($LASTEXITCODE -ne 0) { throw "The installed signature checks failed (exit code $LASTEXITCODE)." }

  Write-Host '== Restart both services (as after a reboot)'
  Stop-Service Tohyee
  Restart-Service TohyeePostgres
  Start-Service Tohyee
  Assert-Services
  Wait-Healthy

  # A file only the old copy has: the update must replace the folder, not add to it.
  $marker = Join-Path $installDir 'app\ci-old-copy.txt'
  Set-Content -LiteralPath $marker -Value 'old' -Encoding ASCII
  Install-Tohyee 'update'
  if (Test-Path -LiteralPath $marker) { throw 'The update added to the old program folder instead of replacing it.' }
  Assert-Services
  Wait-Healthy
  # UPD7: the installer writes the last word itself, so Update now isn't left "installing".
  $after = Read-UpdaterStatus
  if ($after.state -ne 'installed' -or $after.version -ne $setupVersion) { throw "Expected status.json to say installed v$setupVersion after the update." }
  Assert-NoUpdateLeftOver
  $second = Read-Settings
  foreach ($name in @('POSTGRES_PASSWORD', 'TOHYEE_DB_ADMIN_PASSWORD', 'TOHYEE_DB_APP_PASSWORD')) {
    if ($second[$name] -ne $first[$name]) { throw "The update changed $name." }
  }
  Assert-LeastPrivilege $second
  $login = @{ email = 'ci@example.com'; password = 'ci-password-long-enough-123' } | ConvertTo-Json
  $again = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $signedIn = Invoke-RestMethod -Uri "$url/api/auth/login" -Method Post -ContentType 'application/json' -Headers $origin -Body $login -WebSession $again
  if ($signedIn.stage -ne 'verify') { throw "Expected a two-step code after the password, got stage '$($signedIn.stage)'." }
  # A backup code, so this doesn't depend on waiting for a new authenticator code.
  $backup = @{ code = $enrolled.backupCodes[0] } | ConvertTo-Json
  Invoke-RestMethod -Uri "$url/api/auth/two-step/verify" -Method Post -ContentType 'application/json' -Headers $origin -Body $backup -WebSession $again | Out-Null
  $me = Invoke-RestMethod -Uri "$url/api/auth/session" -WebSession $again
  # Both the organisation and its restored copy (from the backup test above) are kept.
  $ids = @($me.organisations | ForEach-Object { $_.id })
  if (-not ($ids -contains 'ci') -or -not ($ids -contains 'ci-restored')) { throw "The organisations were not there after the update (found: $($ids -join ', '))." }
  Write-Host 'Signed in (password and backup code) after the update: data kept.'

  Write-Host '== After the update: the start record and the stats'
  # The tray icon reads this without a sign-in, on the local address only.
  $status = Invoke-RestMethod -Uri "$adminUrl/api/updates/status"
  Write-Host "Running v$($status.currentVersion); last start v$($status.lastStart.version) after v$($status.lastStart.previousVersion), $($status.lastStart.organisationsChecked) organisations, $($status.lastStart.organisationsBlocked) blocked"
  if ($status.lastStart.version -ne $status.currentVersion) { throw 'The server did not record this start.' }
  if ($status.lastStart.organisationsBlocked -ne 0 -or $status.lastStart.organisationsChecked -lt 2) { throw 'The organisations did not all come up after the update.' }
  $stats = Invoke-RestMethod -Uri "$adminUrl/api/admin/stats" -WebSession $again
  Write-Host "Stats: $($stats.computer.cores) cores, $(@($stats.disks).Count) disk(s), PostgreSQL $($stats.postgresVersion)"
  if (-not $stats.computer.cores -or @($stats.disks).Count -lt 1) { throw 'The stats are missing the computer or its disks.' }

  Write-Host '== Update now in Tohyee: the updater (UPD1-UPD6)'
  $task = Get-ScheduledTask -TaskName 'Tohyee updater' -TaskPath '\Tohyee\' -ErrorAction SilentlyContinue
  if (-not $task) { throw 'The Tohyee updater scheduled task was not set up.' }
  if ($task.Principal.UserId -notin @('SYSTEM', 'NT AUTHORITY\SYSTEM')) { throw "The Tohyee updater runs as $($task.Principal.UserId), not SYSTEM." }
  # On the main address (not the server computer's own), with a server admin's session.
  $remote = Invoke-RestMethod -Uri "$url/api/server-update" -WebSession $again
  if ($remote.canUpdateHere -ne $true) { throw "Update now isn't offered on this Windows server: $($remote.notHere)" }
  # A request for an old version: the updater must pick it up, refuse it, and say so.
  Remove-Item -LiteralPath $statusFile -Force -ErrorAction SilentlyContinue
  Set-Content -LiteralPath (Join-Path $dataRoot 'update-request\request.json') -Value '{"version":"0.0.1","requestedBy":"ci@example.com"}' -Encoding ASCII
  Start-ScheduledTask -TaskName 'Tohyee updater' -TaskPath '\Tohyee\'
  for ($i = 0; $i -lt 60 -and -not (Test-Path -LiteralPath $statusFile); $i++) { Start-Sleep -Seconds 2 }
  if (-not (Test-Path -LiteralPath $statusFile)) { throw 'The Tohyee updater did not answer the request.' }
  $updater = Get-Content -LiteralPath $statusFile -Raw | ConvertFrom-Json
  Write-Host "Updater: $($updater.state) v$($updater.version): $($updater.message)"
  if ($updater.state -ne 'skipped') { throw "Expected the updater to skip v0.0.1, got '$($updater.state)'." }
  if (Test-Path -LiteralPath (Join-Path $dataRoot 'update-request\request.json')) { throw 'The updater left the request behind.' }
  $remote = Invoke-RestMethod -Uri "$url/api/server-update" -WebSession $again
  if ($remote.updater.state -ne 'skipped') { throw 'Tohyee could not read what the updater said.' }
  Write-Host 'The updater picked up the request, refused the old version and Tohyee read its answer.'

  Write-Host '== An update that cannot stop Tohyee changes nothing (UPD10)'
  # A file held open in the program folder (as antivirus or an open window can)
  # stops the old program being moved aside: setup must stop before copying
  # anything (exit code 7), put back what it had moved, and start Tohyee again.
  Set-Content -LiteralPath $marker -Value 'old' -Encoding ASCII
  $held = [System.IO.File]::Open((Join-Path $installDir 'pgsql\bin\psql.exe'), 'Open', 'Read', 'Read')
  try {
    Install-Tohyee 'held-file' -Expect 7
  } finally {
    $held.Dispose()
  }
  Assert-Services
  Wait-Healthy
  $heldStatus = Read-UpdaterStatus
  if ($heldStatus.state -ne 'failed' -or $heldStatus.message -notmatch 'nothing was changed') { throw 'Expected status.json to say the update failed and nothing was changed.' }
  Assert-NoUpdateLeftOver
  if (-not (Test-Path -LiteralPath $marker)) { throw 'The old program was changed although setup stopped before copying.' }

  Write-Host '== An update that fails before the new version starts puts the old one back (UPD11)'
  $versionBefore = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{8C7C1E2B-5F0A-4B8E-9C1D-6A1F3E7B2D40}_is1').DisplayVersion
  Install-Tohyee 'fails-before-start' -Extra @('/TESTFAILAT=before-start') -Expect 20
  Assert-Services
  Wait-Healthy
  $undone = Read-UpdaterStatus
  if ($undone.state -ne 'failed' -or $undone.message -notmatch 'was put back') { throw 'Expected status.json to say the old version was put back.' }
  Assert-NoUpdateLeftOver
  # The copy running now is the old one (it has the marker), not the new one.
  if (-not (Test-Path -LiteralPath $marker)) { throw 'The old program was not put back (its marker file is gone).' }
  $versionAfter = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{8C7C1E2B-5F0A-4B8E-9C1D-6A1F3E7B2D40}_is1').DisplayVersion
  if ($versionAfter -ne $versionBefore) { throw "Windows' list of programs says v$versionAfter, not v$versionBefore, after putting it back." }
  $back = Invoke-RestMethod -Uri "$url/api/auth/session" -WebSession $again
  if (-not (@($back.organisations | ForEach-Object { $_.id }) -contains 'ci')) { throw 'The organisation was not there after putting the old version back.' }
  Write-Host 'Both failed updates left Tohyee running with its data.'

  Write-Host '== An update started from inside the program folder (as the server app starts it) still works'
  # The server app's Install starts setup "in" the app's own folder, so setup
  # and everything it starts keep <install folder>\tray open as their current
  # folder. Windows won't rename a folder like that (v0.49.0 stopped here:
  # "Couldn't move ...\tray aside"), but its contents can still be moved.
  $trayDir = Join-Path $installDir 'tray'
  Install-Tohyee 'from-tray-folder-fails-before-start' -Extra @('/TESTFAILAT=before-start') -Expect 20 -StartIn $trayDir
  Assert-Services
  Wait-Healthy
  Assert-NoUpdateLeftOver
  if (-not (Test-Path -LiteralPath $marker)) { throw 'The old program was not put back after an update started from the tray folder.' }
  if (-not (Test-Path -LiteralPath (Join-Path $trayDir 'TohyeeTray.exe'))) { throw 'The server app was not put back after an update started from the tray folder.' }
  Install-Tohyee 'from-tray-folder' -StartIn $trayDir
  Assert-Services
  Wait-Healthy
  $fromTray = Read-UpdaterStatus
  if ($fromTray.state -ne 'installed' -or $fromTray.version -ne $setupVersion) { throw "Expected status.json to say installed v$setupVersion after the update started from the tray folder, got '$($fromTray.state)': $($fromTray.message)" }
  Assert-NoUpdateLeftOver
  if (Test-Path -LiteralPath $marker) { throw 'The update started from the tray folder left the old program in place (its marker file is still there).' }
  if (-not (Test-Path -LiteralPath (Join-Path $trayDir 'TohyeeTray.exe'))) { throw 'The server app is missing after the update started from the tray folder.' }
  Write-Host 'Updates started from inside the program folder: one put back, one installed.'

  $cloudflared = Join-Path $installDir 'cloudflared\cloudflared.exe'
  if (-not (Test-Path $cloudflared)) { throw 'cloudflared.exe was not installed.' }
  Write-Host (& $cloudflared --version)

  Write-Host '== Uninstall'
  Start-Process -FilePath (Join-Path $installDir 'unins000.exe') -ArgumentList @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART') -Wait
  for ($i = 0; $i -lt 60 -and (Test-Path (Join-Path $installDir 'unins000.exe')); $i++) { Start-Sleep -Seconds 2 }
  if (Get-Service -Name 'Tohyee', 'TohyeePostgres' -ErrorAction SilentlyContinue) { throw 'Services still exist after uninstalling.' }
  if (Get-ScheduledTask -TaskName 'Tohyee updater' -TaskPath '\Tohyee\' -ErrorAction SilentlyContinue) { throw 'The updater task still exists after uninstalling.' }
  if (Get-ScheduledTask -TaskName 'Tohyee update recovery' -TaskPath '\Tohyee\' -ErrorAction SilentlyContinue) { throw 'The update recovery task still exists after uninstalling.' }
  if (-not (Test-Path (Join-Path $dataRoot 'pgdata\PG_VERSION'))) { throw 'Uninstalling removed the data.' }
  Write-Host 'Uninstalled; services removed, data kept.'
} catch {
  Show-Logs
  # For the CI artifact (it can only take files under the checkout).
  $kept = Join-Path $out 'logs'
  New-Item -ItemType Directory -Force -Path $kept | Out-Null
  Copy-Item -Path (Join-Path $dataRoot 'logs\*') -Destination $kept -Recurse -Force -ErrorAction SilentlyContinue
  Copy-Item -Path (Join-Path $dataRoot 'pgdata\log') -Destination (Join-Path $kept 'pgdata-log') -Recurse -Force -ErrorAction SilentlyContinue
  # Also as annotations, which can be read without the full job log.
  function Write-Annotation([string]$Title, [string]$Text) {
    $escaped = $Text.Replace('%', '%25').Replace("`r", '').Replace("`n", '%0A')
    Write-Host "::error title=$Title::$escaped"
  }
  Write-Annotation 'Install test failed' "$($_.Exception.Message)"
  foreach ($file in @((Join-Path $dataRoot 'logs\setup.log')) + @(Get-ChildItem (Join-Path $dataRoot 'logs') -Filter '*.err.log' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })) {
    if (Test-Path $file) { Write-Annotation ([System.IO.Path]::GetFileName($file)) ((Get-Content $file -Tail 40) -join "`n") }
  }
  Get-ChildItem $out -Filter 'install-*.log' -ErrorAction SilentlyContinue | ForEach-Object {
    Write-Annotation $_.Name ((Get-Content $_.FullName -Tail 25) -join "`n")
  }
  throw
}
