<#
.SYNOPSIS
  Signs the .BROWSER Windows .exe installer using a 3rd-party Authenticode Code Signing Certificate (.pfx)
  or generates a local Authenticode test certificate for internal testing.

.NOTES
  To prevent Windows Defender SmartScreen warnings on third-party user PCs, sign with a
  Microsoft-trusted 3rd-party Code Signing or EV Code Signing certificate (DigiCert, Sectigo,
  GlobalSign, or Azure Trusted Signing) via CSC_LINK / CSC_KEY_PASSWORD or -PfxPath.
#>
param(
  [string]$ExePath = "",
  [string]$PfxPath = $env:CSC_LINK,
  [string]$PfxPassword = $env:CSC_KEY_PASSWORD,
  [string]$TimestampServer = "http://timestamp.digicert.com",
  [switch]$GenerateTestCert
)

$ErrorActionPreference = "Stop"

if (-not $ExePath) {
  $found = Get-ChildItem -Path "release" -Filter "*.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $found) {
    $found = Get-ChildItem -Path "dist" -Filter "*.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  }
  if ($found) { $ExePath = $found.FullName }
}

if ($GenerateTestCert) {
  New-Item -ItemType Directory -Force -Path "build\certs" | Out-Null
  $cert = New-SelfSignedCertificate `
    -Type CodeSigningCert `
    -Subject "CN=.BROWSER Publisher (Local Test)" `
    -CertStoreLocation "Cert:\CurrentUser\My" `
    -NotAfter (Get-Date).AddYears(2)
  $pwdPlain = if ($PfxPassword) { $PfxPassword } else { "retinax-dev-cert" }
  $secPwd = ConvertTo-SecureString -String $pwdPlain -Force -AsPlainText
  $outPfx = "build\certs\browser-test.pfx"
  $outCer = "build\certs\browser-test.cer"
  Export-PfxCertificate -Cert $cert -FilePath $outPfx -Password $secPwd | Out-Null
  Export-Certificate -Cert $cert -FilePath $outCer | Out-Null
  Write-Host "Generated local test cert: $outPfx (public cert: $outCer)"
  $PfxPath = $outPfx
  $PfxPassword = $pwdPlain
}

if (-not $ExePath -or -not (Test-Path $ExePath)) {
  Write-Error "Target .exe not found. Run 'npm run dist:win' first or pass -ExePath."
}

if (-not $PfxPath -or -not (Test-Path $PfxPath)) {
  Write-Warning "No .pfx certificate provided. Set CSC_LINK & CSC_KEY_PASSWORD for 3rd-party CA signing, or run with -GenerateTestCert for local testing."
  exit 0
}

$sec = if ($PfxPassword) { ConvertTo-SecureString -String $PfxPassword -Force -AsPlainText } else { $null }
$pfxCert = if ($sec) {
  New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($PfxPath, $sec)
} else {
  New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($PfxPath)
}

$sig = Set-AuthenticodeSignature -FilePath $ExePath -Certificate $pfxCert -HashAlgorithm SHA256 -TimestampServer $TimestampServer
Write-Host "Signed $ExePath -> Status: $($sig.Status) ($($sig.StatusMessage))"
