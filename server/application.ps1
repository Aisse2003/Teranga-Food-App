# Ouvre une application. Demarre la plateforme en arriere-plan si elle ne tourne pas encore.
param([Parameter(Mandatory = $true)][ValidateSet('client', 'restaurant', 'livreur', 'admin')][string]$Application)
function Test-Plateforme {
  try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', 4000); $c.Close(); return $true } catch { return $false }
}
$dossier = Split-Path -Parent $PSScriptRoot
# Deux icones cliquees en meme temps ne doivent demarrer qu'une seule plateforme.
$verrou = New-Object Threading.Mutex($false, 'TerangaFoodDemarrage')
try { [void]$verrou.WaitOne() } catch { }
try {
  if (-not (Test-Plateforme)) {
    # La premiere installation reste visible, les demarrages suivants sont reduits dans la barre des taches.
    $fenetre = 'Minimized'
    if (-not (Test-Path (Join-Path $PSScriptRoot 'node_modules'))) { $fenetre = 'Normal' }
    Start-Process -FilePath (Join-Path $dossier 'DEMARRER.bat') -ArgumentList 'serveur' -WorkingDirectory $dossier -WindowStyle $fenetre
    for ($i = 0; $i -lt 300 -and -not (Test-Plateforme); $i++) { Start-Sleep -Seconds 1 }
  }
} finally { $verrou.ReleaseMutex() }
& (Join-Path $PSScriptRoot 'ouvrir.ps1') -Applications $Application -Attente 0
exit $LASTEXITCODE
