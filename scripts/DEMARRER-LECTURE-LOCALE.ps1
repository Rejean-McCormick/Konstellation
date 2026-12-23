param(
    [ValidateSet('fr','en','es','it','fi','de')][string]$Locale = 'fr',
    [ValidateRange(1024,65535)][int]$LightPort = 65356,
    [ValidateRange(1024,65535)][int]$FullPort = 4321,
    [switch]$FullOnly,
    [switch]$LightOnly,
    [switch]$NoOpen
)
$ErrorActionPreference = 'Stop'
$Full = Split-Path -Parent $PSScriptRoot
$Pointer = Join-Path $env:LOCALAPPDATA 'Konstellation\current-native\SELECTED.json'
$Python = Join-Path $env:LOCALAPPDATA 'Programs\Python\Launcher\py.exe'
$Node = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
foreach($P in @($Pointer,$Python,(Join-Path $Full 'dist\index.html'))){if(!(Test-Path -LiteralPath $P -PathType Leaf)){throw "Missing: $P"}}
$Selection = Get-Content -LiteralPath $Pointer -Raw | ConvertFrom-Json
if($Selection.format -ne 'konstellation.current-selection/1' -or $Selection.publication_authorized -ne $false){throw 'Invalid selected generation'}
$Manifest = [string]$Selection.manifest
if(!(Test-Path -LiteralPath $Manifest -PathType Leaf)){throw "Missing manifest: $Manifest"}
$Sha = 'sha256:'+(Get-FileHash -LiteralPath $Manifest -Algorithm SHA256).Hash.ToLowerInvariant()
if($Sha -ne $Selection.sha256){throw 'Current manifest changed'}
$M = Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json
$Audit = Join-Path (Split-Path -Parent $Manifest) 'AUDIT.json'
if(!(Test-Path -LiteralPath $Audit -PathType Leaf)){throw 'No completed 762-scope audit'}
if(('sha256:'+(Get-FileHash -LiteralPath $Audit).Hash.ToLowerInvariant()) -ne $Selection.audit_sha256){throw 'Audit seal mismatch'}
$A=Get-Content -LiteralPath $Audit -Raw|ConvertFrom-Json
if($A.scopes -ne 762 -or $A.manifest_sha256 -ne $Sha -or $A.publication_authorized -ne $false){throw 'Current audit scope mismatch'}
if(!$FullOnly -and $FullPort -eq $LightPort){throw 'Distinct ports required'}
if($FullOnly -and $LightOnly){throw "Choose FullOnly or LightOnly."}; $Ports=@();if(!$LightOnly){$Ports+=$FullPort};if(!$FullOnly){$Ports+=$LightPort}
foreach($Port in $Ports){if(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue){throw "Port $Port occupied; Ctrl+C in its service console."}}
Write-Host 'Rechecking the 45 local repositories (read only)...'
$env:GIT_NO_LAZY_FETCH='1'
$env:GIT_NO_REPLACE_OBJECTS='1'
& $Python -3 -B (Join-Path $PSScriptRoot 'current-native\recheck.py') $Manifest $Sha
if($LASTEXITCODE -ne 0){throw 'Registry verification refused.'}
function Wait-Page($Url,$Process) {
    $Deadline=(Get-Date).AddSeconds(180)
    while ((Get-Date) -lt $Deadline) {
        if ($Process.HasExited) { throw "Server stopped: $Url" }
        try { $null=Invoke-WebRequest -Uri $Url -TimeoutSec 2; return }
        catch { Start-Sleep -Seconds 1 }
    }
    throw "Server unavailable: $Url"
}
if($LightOnly){
    $Serve=Join-Path ([string]$M.light) 'scripts\final-ml6\serve.py'

    if(!(Test-Path -LiteralPath $Serve -PathType Leaf)){
        throw 'Light server script missing'
    }

    $Run=[string]$M.run

    $Process=Start-Process -FilePath $Python `
        -ArgumentList "-3 -B `"$Serve`" `"$Run`" $LightPort" `
        -PassThru

    try{
        Wait-Page "http://127.0.0.1:$LightPort/" $Process
    }catch{
        if(!$Process.HasExited){
            Stop-Process -Id $Process.Id
        }
        throw
    }

    $Url="http://127.0.0.1:$LightPort/?ui=$Locale"
    Write-Host "LIGHT CURRENT (127): $Url" -ForegroundColor Green

    if(!$NoOpen){Start-Process $Url}

    return
}

# Do not let historical reader files or legacy demo options leak into the current mode.
Remove-Item Env:KONSTELLATION_V11_CONFIG,Env:KONSTELLATION_CURRENT_LIGHT,Env:KONSTELLATION_BACKEND_CONFIG,Env:KONSTELLATION_AUTH_TOKENS,Env:KONSTELLATION_DEV_ORIGIN -ErrorAction SilentlyContinue
$env:KONSTELLATION_CURRENT_CONFIG=$Manifest
$env:KONSTELLATION_CURRENT_SHA=$Sha
$env:KONSTELLATION_C1_EXPLORER='false'
$env:KONSTELLATION_DEPLOYMENT_PROFILE='local'
$env:KONSTELLATION_LOCAL_PRINCIPAL='local-user'
$env:KONSTELLATION_ALLOWED_HOSTS='localhost,127.0.0.1,[::1]'
$env:KONSTELLATION_ANONYMOUS_READONLY='false'
$env:KONSTELLATION_PUBLIC_READONLY='false'
$env:KONSTELLATION_ROLES='public'
$env:HOST='127.0.0.1'
$env:PORT="$FullPort"
$P2=Start-Process -FilePath $Node -WorkingDirectory $Full -ArgumentList 'server/index.mjs' -PassThru
try {
    Wait-Page "http://127.0.0.1:$FullPort/api/health" $P2
    $Base="http://127.0.0.1:$FullPort"
    foreach($L in @('fr','en','es','it','fi','de')){
        $C=Invoke-RestMethod "$Base/api/kristals?ui=$L" -TimeoutSec 30
        if($C.currentFederation -ne $true -or $C.publication_authorized -ne $false -or @($C.items).Count -ne 127 -or @($C.items|Where-Object kind -eq 'graph').Count -ne 77 -or @($C.items|Where-Object kind -eq 'native').Count -ne 50){throw "Full current catalog refused: $L"}
        $G=Invoke-RestMethod "$Base/api/bootstrap" -Headers @{'X-Konstellation-Kristal'="governance:$L"} -TimeoutSec 120
        if($G.currentFederation -ne $true -or $G.c1.locale -ne $L -or $G.kristal -ne 'governance'){throw "Current graph routing refused: $L"}
        $N=Invoke-RestMethod "$Base/api/bootstrap" -Headers @{'X-Konstellation-Kristal'="accounting:$L"} -TimeoutSec 120
        if($N.currentFederation -ne $true -or $N.currentNative.kind -ne 'native' -or $N.kristal -ne 'accounting'){throw "Current native routing refused: $L"}
        Write-Host "FULL HTTP $L : catalog 127, graph and native PASS"
    }
    # Light stays its previously verified candidate. Starting it is optional.
    if(!$FullOnly){
        $Serve=Join-Path ([string]$M.light) 'scripts\final-ml6\serve.py'
        if(!(Test-Path -LiteralPath $Serve -PathType Leaf)){throw 'Light server script missing'}
        $Run=[string]$M.run
        $P1=Start-Process -FilePath $Python -ArgumentList "-3 -B `"$Serve`" `"$Run`" $LightPort" -PassThru
        Wait-Page "http://127.0.0.1:$LightPort/" $P1
    }
} catch {
    # Stop only the processes created by this invocation.
    if($P2 -and !$P2.HasExited){Stop-Process -Id $P2.Id -ErrorAction SilentlyContinue}
    if($P1 -and !$P1.HasExited){Stop-Process -Id $P1.Id -ErrorAction SilentlyContinue}
    throw
}
Write-Host "FULL CURRENT (127): $Base/?ui=$Locale&k=agriculture" -ForegroundColor Green
if(!$FullOnly){Write-Host "LIGHT CURRENT (127): http://127.0.0.1:$LightPort/?ui=$Locale"}
if(!$NoOpen){
    Start-Process "$Base/?ui=$Locale&k=agriculture"
    if(!$FullOnly){Start-Process "http://127.0.0.1:$LightPort/?ui=$Locale"}
}
Write-Host 'Private loopback servers. Ctrl+C stops only that service. No publication.'
