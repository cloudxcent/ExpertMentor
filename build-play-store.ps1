#!/usr/bin/env pwsh

# ExpertMentor - Google Play Store Build Script
# This script automates the build process for uploading to Google Play Store

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "ExpertMentor - Google Play Build Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check prerequisites
Write-Host "✓ Checking prerequisites..." -ForegroundColor Green

# Check Node version
$nodeVersion = node --version
if (-not $nodeVersion) {
    Write-Host "✗ Node.js is not installed" -ForegroundColor Red
    exit 1
}
Write-Host "  ✓ Node.js: $nodeVersion"

# Check npm version
$npmVersion = npm --version
if (-not $npmVersion) {
    Write-Host "✗ npm is not installed" -ForegroundColor Red
    exit 1
}
Write-Host "  ✓ npm: $npmVersion"

# Check EAS CLI
$easVersion = eas --version 2>$null
if (-not $easVersion) {
    Write-Host "  ⚠ EAS CLI not installed, installing now..."
    npm install -g eas-cli
}
Write-Host "  ✓ EAS CLI ready"
Write-Host ""

# Verify app configuration
Write-Host "✓ Verifying app.json configuration..." -ForegroundColor Green
$appJson = Get-Content app.json | ConvertFrom-Json
Write-Host "  ✓ App Name: $($appJson.expo.name)"
Write-Host "  ✓ Package: $($appJson.expo.android.package)"
Write-Host "  ✓ Version: $($appJson.expo.version)"
Write-Host "  ✓ Version Code: $($appJson.expo.android.versionCode)"
Write-Host ""

# Check Expo authentication
Write-Host "✓ Checking Expo authentication..." -ForegroundColor Green
$isLoggedIn = expo whoami 2>$null
if (-not $isLoggedIn -or $isLoggedIn -match "error" -or $isLoggedIn -match "Not logged in") {
    Write-Host "  ⚠ You need to login to Expo account first" -ForegroundColor Yellow
    Write-Host "  📝 Run: eas login" -ForegroundColor Cyan
    Write-Host ""
    $proceed = Read-Host "Continue with login? (y/n)"
    if ($proceed -eq "y") {
        eas login
    }
    else {
        Write-Host "Build cancelled." -ForegroundColor Yellow
        exit 1
    }
} else {
    Write-Host "  ✓ Logged in as: $isLoggedIn"
}
Write-Host ""

# Check app.json exists
if (-not (Test-Path "app.json")) {
    Write-Host "✗ app.json not found!" -ForegroundColor Red
    exit 1
}

# Check for Android assets
Write-Host "✓ Checking assets..." -ForegroundColor Green
if (Test-Path "assets/images/icon.svg") {
    Write-Host "  ✓ App icon found"
} else {
    Write-Host "  ⚠ Warning: App icon not found at assets/images/icon.svg" -ForegroundColor Yellow
}
Write-Host ""

# Start build
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Starting Android App Bundle Build" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "This will:" -ForegroundColor Yellow
Write-Host "  1. Upload your code to EAS servers"
Write-Host "  2. Build your Android app bundle (AAB)"
Write-Host "  3. Sign the app with a secure key"
Write-Host "  4. Provide download link"
Write-Host ""
Write-Host "Estimated time: 15-30 minutes" -ForegroundColor Cyan
Write-Host ""

$buildChoice = Read-Host "Ready to build? (yes/no)"
if ($buildChoice -ne "yes") {
    Write-Host "Build cancelled." -ForegroundColor Yellow
    exit 0
}

Write-Host ""
Write-Host "Starting build..." -ForegroundColor Green
Write-Host ""

# Run the build command
& eas build --platform android --release

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "Build Started Successfully!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor Cyan
    Write-Host "1. Check build status at: https://expo.dev/accounts/[your-username]/builds" -ForegroundColor Yellow
    Write-Host "2. Wait for the build to complete (usually 15-30 minutes)"
    Write-Host "3. Download the AAB file when ready"
    Write-Host "4. Upload to Google Play Console"
    Write-Host ""
    Write-Host "📖 For detailed instructions, see: PLAY_STORE_BUILD_GUIDE.md" -ForegroundColor Cyan
} else {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Red
    Write-Host "Build Failed!" -ForegroundColor Red
    Write-Host "========================================" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please check the error messages above." -ForegroundColor Yellow
    Write-Host "Common solutions:" -ForegroundColor Cyan
    Write-Host "  1. Ensure you're logged in: eas login"
    Write-Host "  2. Check app.json for syntax errors"
    Write-Host "  3. Ensure all dependencies are installed: npm install"
    Write-Host "  4. Check your internet connection"
}
