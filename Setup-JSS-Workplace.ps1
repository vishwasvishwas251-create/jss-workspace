$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$envPath = Join-Path $backend ".env"

try {
Write-Host "JSS Workplace first-time setup" -ForegroundColor Cyan
Write-Host "Enter the username and NEW password for your Atlas database user. The password stays hidden while you type."
$dbUser = (Read-Host "MongoDB Atlas database username").Trim()
if ([string]::IsNullOrWhiteSpace($dbUser)) { throw "The database username cannot be blank." }
$dbSecret = Read-Host "New Atlas database password" -AsSecureString
$dbPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($dbSecret)
try { $dbPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($dbPtr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($dbPtr) }
if ([string]::IsNullOrWhiteSpace($dbPassword)) { throw "The database password cannot be blank." }
$encodedPassword = [Uri]::EscapeDataString($dbPassword)
$encodedUser = [Uri]::EscapeDataString($dbUser)
$mongoUri = "mongodb+srv://$($encodedUser):$($encodedPassword)@campusone.qn37wtn.mongodb.net/campusone?retryWrites=true&w=majority&appName=CAMPUSONE"
$adminEmail = (Read-Host "Administrator email").Trim().ToLowerInvariant()
if ($adminEmail -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw "Enter a valid email address." }
$adminSecret = Read-Host "Create a NEW administrator password (at least 16 characters)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($adminSecret)
try { $adminPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
if ($adminPassword.Length -lt 16) { throw "Use at least 16 characters for the administrator password." }

$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 48
try { $rng.GetBytes($bytes); $jwtSecret = [BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant() }
finally { $rng.Dispose(); [Array]::Clear($bytes, 0, $bytes.Length) }
$lines = @(
  "PORT=5050",
  "NODE_ENV=development",
  "MONGO_URI=$mongoUri",
  "JWT_SECRET=$jwtSecret",
  "JWT_EXPIRES_IN=7d",
  "CLIENT_ORIGINS=http://127.0.0.1:5175,http://localhost:5175",
  "ADMIN_EMAIL=$adminEmail",
  "ADMIN_PASSWORD=$adminPassword"
)
Set-Content -LiteralPath $envPath -Value $lines -Encoding utf8
$adminPassword = $null
$mongoUri = $null
$jwtSecret = $null
Write-Host "Installing the app's local packages..." -ForegroundColor Cyan
npm install --prefix $backend
npm install --prefix (Join-Path $root "frontend")
Write-Host "Creating the administrator account..." -ForegroundColor Cyan
npm run seed:admin --prefix $backend
Write-Host "Setup finished. Double-click Start-JSS-Workplace.bat to open the app." -ForegroundColor Green
Read-Host "Press Enter to close"
} catch {
  Write-Host "`nSetup stopped: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "No password is needed in chat. If you share the error, hide any connection details first." -ForegroundColor Yellow
  Read-Host "Press Enter to close this window"
}



