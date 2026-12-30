# Ouvre une ou plusieurs applications Teranga Food, chacune dans sa propre fenetre.
param([string]$Applications = 'client,restaurant,livreur,admin', [int]$Attente = 180)
$pret = $false
for ($i = 0; $i -le $Attente; $i += 2) {
  try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', 4000); $c.Close(); $pret = $true; break }
  catch { if ($i -lt $Attente) { Start-Sleep -Seconds 2 } }
}
if (-not $pret) { exit 1 }
# Edge ou Chrome savent ouvrir un site sans onglets ni barre d'adresse.
$navigateur = $null
foreach ($nom in 'msedge.exe', 'chrome.exe') {
  foreach ($racine in 'HKLM:', 'HKCU:') {
    $cle = "$racine\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$nom"
    if (-not $navigateur -and (Test-Path $cle)) { $navigateur = "$((Get-Item $cle).GetValue(''))".Trim('"') }
  }
}
foreach ($a in $Applications.Split(',')) {
  $adresse = "http://localhost:4000/$a/"
  if ($navigateur) { Start-Process -FilePath $navigateur -ArgumentList "--app=$adresse" } else { Start-Process $adresse }
  Start-Sleep -Milliseconds 800
}
exit 0
