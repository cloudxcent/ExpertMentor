#!/usr/bin/env pwsh

# ExpertMentor - Local Build Script (No EAS Required)
# This script builds your Android App Bundle locally

Write-Host "
╔════════════════════════════════════════════════════════════╗
║   ExpertMentor - Local Android Build (No Cloud Required)  ║
╚════════════════════════════════════════════════════════════╝
" -ForegroundColor Cyan

# Check prerequisites
Write-Host "Checking prerequisites..." -ForegroundColor Green

# Check Java
$javaCheck = java -version 2>&1
if ($javaCheck -match "version") {
    Write-Host "✓ Java: Found"
} else {
    Write-Host "✗ Java: Not found - Please install JDK 17+" -ForegroundColor Red
    Write-Host "  Download from: https://www.oracle.com/java/technologies/downloads/" -ForegroundColor Yellow
    exit 1
}

# Check Android SDK
if (Test-Path $env:ANDROID_HOME) {
    Write-Host "✓ Android SDK: Found at $env:ANDROID_HOME"
} else {
    Write-Host "✗ Android SDK: Not found" -ForegroundColor Red
    Write-Host "  Please set ANDROID_HOME environment variable" -ForegroundColor Yellow
    Write-Host "  Or download Android Studio: https://developer.android.com/studio" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "Prerequisites OK!" -ForegroundColor Green
Write-Host ""

# Step 1: Generate native project
Write-Host "Step 1: Generating native Android project..." -ForegroundColor Cyan
npm install
npx expo prebuild --clean --platform android

if ($LASTEXITCODE -ne 0) {
    Write-Host "Failed to generate native project" -ForegroundColor Red
    exit 1
}

Write-Host "✓ Native project generated" -ForegroundColor Green
Write-Host ""

# Step 2: Check for keystore
Write-Host "Step 2: Checking signing key..." -ForegroundColor Cyan

if (Test-Path "my-release-key.keystore") {
    Write-Host "✓ Signing key found" -ForegroundColor Green
} else {
    Write-Host "⚠ Signing key not found - Creating one..." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "You'll be asked for details. Fill them in:" -ForegroundColor Yellow
    Write-Host "  - Keystore Password: Create a strong password"
    Write-Host "  - Key Password: Same as keystore password"
    Write-Host "  - Name: Your name"
    Write-Host "  - Organization: CloudXCent"
    Write-Host "  - City/State: Your location"
    Write-Host "  - Country: US (or your country code)"
    Write-Host ""
    
    $proceed = Read-Host "Create signing key? (yes/no)"
    if ($proceed -eq "yes") {
        keytool -genkey -v -keystore my-release-key.keystore `
          -keyalg RSA -keysize 2048 -validity 10000 `
          -alias my-key-alias
        
        Write-Host ""
        Write-Host "✓ Signing key created" -ForegroundColor Green
        Write-Host "⚠ SAVE THIS FILE AND PASSWORD SAFELY!" -ForegroundColor Yellow
    } else {
        Write-Host "Cannot build without signing key" -ForegroundColor Red
        exit 1
    }
}

Write-Host ""

# Step 3: Build
Write-Host "Step 3: Building Android App Bundle..." -ForegroundColor Cyan
Write-Host "This will take 5-15 minutes..." -ForegroundColor Yellow
Write-Host ""

cd android

# Run Gradle build
Write-Host "Running: gradlew.bat bundleRelease" -ForegroundColor Cyan
Write-Host ""

& ".\gradlew.bat" bundleRelease

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "Build failed!" -ForegroundColor Red
    Write-Host "Check the errors above" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "✓ Build completed successfully!" -ForegroundColor Green
Write-Host ""

# Step 4: Copy to main directory
Write-Host "Step 4: Preparing your AAB file..." -ForegroundColor Cyan

$aabPath = "app\build\outputs\bundle\release\app-release.aab"
$targetPath = "..\ExpertMentor.aab"

if (Test-Path $aabPath) {
    Copy-Item $aabPath $targetPath -Force
    Write-Host "✓ AAB file copied" -ForegroundColor Green
    Write-Host ""
    
    $fileSize = (Get-Item $targetPath).Length / 1MB
    Write-Host "File: ExpertMentor.aab" -ForegroundColor Cyan
    Write-Host "Size: $([Math]::Round($fileSize, 2)) MB" -ForegroundColor Cyan
    Write-Host "Location: $(Resolve-Path $targetPath)" -ForegroundColor Cyan
} else {
    Write-Host "✗ AAB file not found at expected location" -ForegroundColor Red
    Write-Host "Build may have failed" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host "🎉 BUILD COMPLETE!" -ForegroundColor Green
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host ""
Write-Host "Your AAB file is ready: ExpertMentor.aab" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "1. Create Google Play Developer account ($25)" -ForegroundColor Yellow
Write-Host "2. Go to: https://play.google.com/console" -ForegroundColor Yellow
Write-Host "3. Create new app" -ForegroundColor Yellow
Write-Host "4. Upload ExpertMentor.aab" -ForegroundColor Yellow
Write-Host "5. Complete store listing" -ForegroundColor Yellow
Write-Host "6. Submit for review (24-48 hours)" -ForegroundColor Yellow
Write-Host ""
Write-Host "Your app will be on Google Play Store! 🚀" -ForegroundColor Cyan
Write-Host ""
