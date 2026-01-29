# 🏗️ LOCAL BUILD GUIDE - Build AAB Without EAS (Expo Cloud)

## ✅ Build Entirely from Your Local System

You can build your Android App Bundle (AAB) completely locally without using EAS cloud services. Everything happens on your computer.

---

## 📋 REQUIREMENTS

### **1. Java Development Kit (JDK)**
- Required: JDK 17 or JDK 18
- Download: https://www.oracle.com/java/technologies/downloads/
- After install, set JAVA_HOME environment variable

### **2. Android SDK & Tools**
- Download: https://developer.android.com/studio (Android Studio)
- Install full Android Studio or just Android SDK
- Includes: SDK, Gradle, build tools

### **3. Node.js & npm**
- Already have: v24.11.1 ✅
- npm: 11.6.2 ✅

---

## 🚀 QUICK START - Local Build in 4 Steps

### **Using the Automated Script (EASIEST)**

```powershell
cd f:\ExpertMentor
.\build-local.ps1
```

The script will:
1. ✅ Check prerequisites
2. ✅ Generate native Android project
3. ✅ Create signing key (if needed)
4. ✅ Build locally with Gradle
5. ✅ Create your AAB file

**Time: 10-20 minutes**

---

## 📖 MANUAL STEPS (If Not Using Script)

### **Step 1: Install Prerequisites**

#### **A. Install JDK 17 or 18**

1. Go to: https://www.oracle.com/java/technologies/downloads/
2. Download: JDK 17 or 18 (Windows x64)
3. Run installer
4. Remember the install path: `C:\Program Files\Java\jdk-18.x.x`

#### **B. Install Android Studio**

1. Go to: https://developer.android.com/studio
2. Download and install Android Studio
3. During installation, accept all defaults
4. This installs: Android SDK, Gradle, build tools, emulator

#### **C. Set Environment Variables**

**For JDK:**
```powershell
# Run as Administrator
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Java\jdk-18", "User")
```

**For Android SDK:**
```powershell
# Run as Administrator
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "C:\Users\YourUsername\AppData\Local\Android\Sdk", "User")
```

**Verify Installation:**
```powershell
# Restart PowerShell first
java -version
sdkmanager --version
```

---

### **Step 2: Generate Native Android Project**

```powershell
cd f:\ExpertMentor

# Install npm dependencies
npm install

# Generate native Android files from Expo config
npx expo prebuild --clean --platform android
```

**What this does:**
- Creates `android/` folder with native Gradle project
- Reads your `app.json` configuration
- Generates all necessary Android files
- **Takes: 3-5 minutes**

**Output:** New folder `f:\ExpertMentor\android\`

---

### **Step 3: Create Signing Key**

This key signs your app for Google Play Store:

```powershell
cd f:\ExpertMentor

# Create keystore file
keytool -genkey -v -keystore my-release-key.keystore `
  -keyalg RSA -keysize 2048 -validity 10000 `
  -alias my-key-alias
```

**When prompted, enter:**
```
Keystore password: (create strong password, e.g., MySecure123Password)
Re-enter password: (same password)
First and Last Name: Your Name
Organization Name: CloudXCent
Organization Unit: Development
City or Locality: Your City
State or Province: Your State
Country Code: US
Correct?: yes
Key password: (same as keystore password)
```

**Output:** `f:\ExpertMentor\my-release-key.keystore`

**⚠️ CRITICAL:**
- Save this keystore file!
- Save the password!
- You need both for every future update
- If lost, you cannot update the app ever

---

### **Step 4: Configure Gradle Build**

#### **A. Update gradle.properties**

```powershell
notepad f:\ExpertMentor\android\gradle.properties
```

Add these lines at the END:

```properties
# Signing Configuration for Release Build
MYAPP_RELEASE_STORE_FILE=../my-release-key.keystore
MYAPP_RELEASE_KEY_ALIAS=my-key-alias
MYAPP_RELEASE_STORE_PASSWORD=MySecure123Password
MYAPP_RELEASE_KEY_PASSWORD=MySecure123Password
```

Replace `MySecure123Password` with your actual keystore password.

#### **B. Update build.gradle**

```powershell
notepad f:\ExpertMentor\android\app\build.gradle
```

Find the line that says `android {` and scroll down.

Add this BEFORE `buildTypes {`:

```gradle
signingConfigs {
    release {
        if (project.hasProperty('MYAPP_RELEASE_STORE_FILE')) {
            storeFile file(MYAPP_RELEASE_STORE_FILE)
            storePassword MYAPP_RELEASE_STORE_PASSWORD
            keyAlias MYAPP_RELEASE_KEY_ALIAS
            keyPassword MYAPP_RELEASE_KEY_PASSWORD
        }
    }
}
```

In the `buildTypes { release { } }` section, add:

```gradle
signingConfig signingConfigs.release
```

---

### **Step 5: Build the AAB File Locally**

```powershell
cd f:\ExpertMentor\android

# Build Android App Bundle (AAB)
gradlew.bat bundleRelease
```

**What happens:**
- Gradle compiles your entire app
- Generates Android App Bundle format
- Signs with your key
- Creates optimized bundle for Google Play

**Time: 5-15 minutes first time, 2-5 minutes after**

**Output Location:**
```
f:\ExpertMentor\android\app\build\outputs\bundle\release\app-release.aab
```

**Expected Size:** 30-80 MB

---

### **Step 6: Your AAB File is Ready!**

Your build file is at:
```
f:\ExpertMentor\android\app\build\outputs\bundle\release\app-release.aab
```

**Rename it for clarity:**
```powershell
cd f:\ExpertMentor\android\app\build\outputs\bundle\release

# Copy to main folder
Copy-Item app-release.aab f:\ExpertMentor\ExpertMentor.aab
```

**Now at:** `f:\ExpertMentor\ExpertMentor.aab`

---

## 📦 YOUR UPLOAD FILE

**File:** `ExpertMentor.aab`
**Location:** `f:\ExpertMentor\ExpertMentor.aab`
**Size:** 30-80 MB (typical)
**Format:** Android App Bundle (AAB)
**Status:** ✅ Ready for Google Play Store

---

## 🚀 NEXT: Upload to Google Play Store

Once you have your AAB file, follow these steps:

### **1. Create Google Play Developer Account**
- Cost: $25 USD
- Go to: https://play.google.com/console
- Takes: 15 minutes

### **2. Create Your App**
- App name: ExpertMentor
- Category: Finance/Productivity

### **3. Complete Store Listing**
- Description
- Screenshots
- Privacy policy URL
- Content rating

### **4. Upload AAB File**
- Release management → Production
- Click "Create new release"
- Upload your `ExpertMentor.aab`

### **5. Submit for Review**
- Click "Start rollout to production"
- Wait 24-48 hours
- Google reviews your app
- If approved → Live on Play Store!

---

## ⚡ TROUBLESHOOTING

### **"keytool not found"**
- Java not installed or not in PATH
- Install JDK: https://www.oracle.com/java/technologies/downloads/
- Restart PowerShell after installing

### **"gradlew.bat not found"**
- You're not in the android folder
- Run: `cd f:\ExpertMentor\android`
- Then try: `gradlew.bat bundleRelease`

### **"JAVA_HOME not set"**
- Set it in PowerShell (as Administrator):
```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", "C:\Program Files\Java\jdk-18", "User")
```
- Restart PowerShell
- Try building again

### **"ANDROID_HOME not set"**
- Set it in PowerShell (as Administrator):
```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "C:\Users\YourUsername\AppData\Local\Android\Sdk", "User")
```
- Restart PowerShell
- Try building again

### **"Build failed - Gradle error"**
- Check internet connection
- Try: `gradlew.bat clean bundleRelease`
- Delete `android\.gradle` folder and try again
- Check gradle.properties for correct paths

### **"AAB file is too large"**
- Normal: 30-80 MB
- If larger: Check build.gradle for unused dependencies
- Can still upload if under 100 MB

---

## 💾 BACKUP YOUR SIGNING KEY!

**CRITICAL:** Backup your keystore file and password

```powershell
# Create backup folder
New-Item -ItemType Directory -Path f:\ExpertMentor\backups -Force

# Backup your keystore
Copy-Item f:\ExpertMentor\my-release-key.keystore f:\ExpertMentor\backups\

# Save password in secure location (LastPass, 1Password, etc.)
```

---

## 🔄 FOR FUTURE UPDATES

When you update your app:

```powershell
cd f:\ExpertMentor

# Update version in app.json
# Change: "version": "1.0.1"
# Change: "versionCode": 2

# Regenerate native project
npx expo prebuild --clean --platform android

# Build again
cd android
gradlew.bat bundleRelease

# Upload new AAB with higher version code
```

---

## 📊 COMPARISON: EAS vs Local Build

| Feature | EAS Cloud | Local Build |
|---------|-----------|------------|
| Cloud build | ✅ Yes | ❌ No |
| Local control | ❌ No | ✅ Yes |
| Build time | 15-30 min | 10-20 min |
| Setup time | 5 min | 30 min (first time) |
| Signing | Automatic | Manual (one-time) |
| Cost | Free | Free (but requires tools) |
| Best for | Quick builds | Full control, offline |

---

## ✅ FINAL CHECKLIST

Before uploading to Google Play:

- [ ] Prerequisites installed (JDK, Android SDK)
- [ ] Environment variables set (JAVA_HOME, ANDROID_HOME)
- [ ] Native project generated (`android/` folder exists)
- [ ] Signing key created (`my-release-key.keystore` exists)
- [ ] Gradle configured with signing config
- [ ] Build completed successfully
- [ ] AAB file exists and is 30-80 MB
- [ ] File saved as `ExpertMentor.aab`

All green? → Ready to upload to Google Play!

---

## 🎯 QUICK COMMAND REFERENCE

```powershell
# Login & Check
npm install
java -version
sdkmanager --version

# Generate native project
npx expo prebuild --clean --platform android

# Create signing key
keytool -genkey -v -keystore my-release-key.keystore `
  -keyalg RSA -keysize 2048 -validity 10000 `
  -alias my-key-alias

# Build locally
cd android
gradlew.bat bundleRelease

# Your AAB is at:
# f:\ExpertMentor\android\app\build\outputs\bundle\release\app-release.aab
```

---

## 🚀 YOU'RE SET!

You now have everything needed to build completely locally without EAS cloud.

**Next:** Run the build and upload to Google Play Store!

