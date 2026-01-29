# ExpertMentor - Google Play Store Build & Deployment Guide

## ✅ Configuration Updated

Your app.json has been updated with:
- **App Name:** ExpertMentor
- **Package Name:** com.cloudxcent.expertmentor
- **Company:** CloudXCent
- **Version:** 1.0.0
- **Version Code:** 1

---

## 🚀 Step-by-Step Build Process

### **Step 1: Verify Setup & Install Dependencies**

```powershell
# Navigate to your project
cd f:\ExpertMentor

# Install/update npm dependencies
npm install

# Verify Expo CLI is installed
expo --version

# Install EAS CLI (if not already installed)
npm install -g eas-cli@latest

# Verify EAS installation
eas --version
```

**Expected Output:**
- npm packages installed successfully
- expo version should show (e.g., 54.0.0)
- eas version should show (e.g., 5.x.x)

---

### **Step 2: Authenticate with EAS**

```powershell
# Login to your Expo account (or create one if needed)
eas login

# When prompted:
# - Enter your email
# - Enter your password
# - You'll see a success message
```

**Note:** You need an Expo account (free). If you don't have one, you'll be prompted to create one.

---

### **Step 3: Build the Android App Bundle (AAB)**

This creates a signed, production-ready APK file for Google Play Store.

```powershell
# Build for Android (production AAB format)
eas build --platform android --release

# Or for preview/testing (APK format):
# eas build --platform android --profile preview
```

**What happens:**
1. EAS will ask you to select or create a build profile
2. It uploads your code to EAS servers
3. EAS builds your app for Android
4. The build takes 15-30 minutes
5. You'll get a download link or can download from dashboard

---

### **Step 4: Monitor Build Status**

While the build is in progress:

```powershell
# Check build status from command line
eas build:list

# Or visit:
# https://expo.dev/accounts/[your-username]/builds
```

**Build Statuses:**
- ⏳ QUEUED - Waiting to start
- 🔨 BUILDING - Currently building
- ✅ FINISHED - Ready to download
- ❌ ERRORED - Check the logs for errors

---

### **Step 5: Download Your Build**

Once the build completes:

**Option A: Download from EAS Dashboard**
1. Go to https://expo.dev
2. Navigate to your project
3. Click "Builds"
4. Click on your completed build
5. Click "Download" to get the AAB file

**Option B: Download from Command Line**
```powershell
# This will download the latest successful build
eas build:download --platform android --release
```

**Output:** `ExpertMentor.aab` (Android App Bundle)

---

### **Step 6: Verify Your Build File**

```powershell
# Check the file exists and its size
Get-Item *.aab

# Expected: File should be 30-80 MB
```

---

## 📦 Google Play Store Upload Instructions

### **Prerequisites for Play Store Upload:**

1. **Google Play Developer Account**
   - Cost: $25 (one-time)
   - Go to: https://play.google.com/console
   - Create account and complete profile

2. **App Listing Items (Required before upload):**
   - ✅ App icon (512×512 PNG)
   - ✅ Feature graphic (1024×500 PNG)
   - ✅ 2-8 Screenshots (1080×1920 PNG each)
   - ✅ App description (4000 characters max)
   - ✅ Short description (80 characters max)
   - ✅ Privacy policy URL (HTTPS)

---

### **Upload AAB to Play Store**

1. **Go to Google Play Console:**
   - https://play.google.com/console

2. **Create New App:**
   - Click "Create app"
   - App name: "ExpertMentor"
   - Default language: English
   - App type: Applications
   - Free or paid: Free (or choose paid)

3. **Navigate to Release Management:**
   - Left menu → Release management → Production

4. **Create New Release:**
   - Click "Create new release"
   - Click "Upload" button
   - Select your `ExpertMentor.aab` file
   - Wait for upload to complete

5. **Add Release Notes:**
   ```
   Version 1.0.0 - Initial Release
   
   Welcome to ExpertMentor!
   
   Features:
   • Connect with expert mentors
   • Real-time video and voice calls
   • Instant messaging
   • Secure payment system
   • Digital wallet
   • Expert profiles and reviews
   • Session scheduling
   ```

6. **Review Release:**
   - Click "Review release"
   - Check all details
   - Click "Start rollout to production"

---

## ✅ Store Listing Completion (Before Upload)

### **Complete All Store Details First:**

**Go to:** Setup → App details

- **App name:** ExpertMentor
- **Short description (80 chars):**
  ```
  Connect with expert mentors for personalized guidance and coaching
  ```

- **Full description (4000 chars max):**
  ```
  ExpertMentor is a premium mentorship platform that connects you with 
  industry experts for personalized guidance, coaching, and one-on-one consultations.

  KEY FEATURES:
  • Real-time video & voice calls with expert mentors
  • Instant messaging and live chat
  • Secure payment system (Razorpay, Cashfree, PayPal)
  • Digital wallet with instant recharges
  • Verified expert profiles with ratings and reviews
  • Easy session scheduling and management
  • Secure data protection with Firebase
  • Multiple payment methods supported

  PERFECT FOR:
  • Career seekers wanting expert guidance
  • Students needing academic help
  • Professionals wanting to develop new skills
  • Entrepreneurs seeking business mentorship

  HOW IT WORKS:
  1. Browse verified expert mentors
  2. View their profiles and reviews
  3. Schedule a session or start instant chat
  4. Connect via video call or messaging
  5. Get expert guidance and support

  SECURITY & PRIVACY:
  • Your data is encrypted and secure
  • Private messaging and calls
  • No data sharing without permission
  • GDPR compliant

  Download ExpertMentor today and start your learning journey!
  ```

### **Add Graphics:**

**Go to:** Store listing → Graphics

1. **Feature Graphic (1024×500 PNG)**
   - Main banner showing app benefits
   - Include app name and tagline

2. **App Icon (512×512 PNG)**
   - Clear, recognizable logo
   - Avoid text if possible

3. **Phone Screenshots (1080×1920 PNG)**
   - Screenshot 1: Home/Expert browsing
   - Screenshot 2: Chat interface
   - Screenshot 3: Video call interface
   - Screenshot 4: Payment/Wallet
   - Screenshot 5: Expert profile
   - Screenshot 6: Reviews/Ratings

---

## 📋 Content Rating (Required)

**Go to:** Setup → App content → Content rating

- Fill out the content rating questionnaire
- Google will assign a rating (typically PG for this app)
- Save your rating

---

## 💰 Pricing & Distribution

**Go to:** Pricing & distribution

- **Price:** Free or Paid ($0.99 minimum)
- **Countries:** Select your target countries
- **API level:** Min: 21 (Android 5.0), Max: 34
- **Devices:** Phones and Tablets

---

## 🎯 Final Submission Checklist

Before clicking "Submit for Review":

- [ ] App name is "ExpertMentor"
- [ ] Package name is "com.cloudxcent.expertmentor"
- [ ] Full description is complete (4000 chars)
- [ ] Short description is set (80 chars)
- [ ] Feature graphic (1024×500) uploaded
- [ ] App icon (512×512) uploaded
- [ ] 2-8 phone screenshots uploaded
- [ ] Privacy policy URL is set and accessible
- [ ] Content rating is complete
- [ ] Pricing is selected (Free or Paid)
- [ ] Countries selected for distribution
- [ ] AAB file uploaded
- [ ] Release notes added
- [ ] No policy violations or deceptive content

---

## 🚀 Submit for Review

1. **Go to:** Release management → Production
2. **Click:** "Review release"
3. **Verify:** All information is correct
4. **Click:** "Start rollout to production"
5. **Wait:** Google reviews your app (24-48 hours)

**After Approval:**
- App will appear in Google Play Store
- May take 24-48 hours to appear in search results
- You can monitor performance in Play Console

---

## 📊 Post-Launch Monitoring

**Go to:** Analytics Dashboard

- Monitor crashes and ANRs
- Check user reviews and ratings
- Track installs and uninstalls
- Monitor device and OS versions
- Check ratings distribution

---

## 🔄 Future Updates

For future versions:

```powershell
# Update version in app.json
# Change: "version": "1.0.1"
# Change: "versionCode": 2

# Rebuild and upload new AAB
eas build --platform android --release

# Upload new AAB to Play Console
# Follow same upload steps
```

**Important:**
- versionCode MUST be higher than previous (1 → 2 → 3...)
- version can be any format (1.0.0 → 1.0.1)
- Use same signing key (EAS handles this automatically)

---

## 🆘 Troubleshooting

### Build Failed?

```powershell
# Check detailed build logs
eas build:list
# Click on the failed build
# Check error message

# Common issues:
# 1. Dependencies not installed: npm install
# 2. Node version issue: Use Node 18+
# 3. Expo version too old: npm install -g expo-cli@latest
```

### App Rejected?

Common rejection reasons:
- Missing privacy policy
- App crashes on startup
- Misleading description
- Deceptive permissions requests

**Solution:** Fix the issue and resubmit

### Can't Download Build?

```powershell
# List all builds
eas build:list

# Download specific build
eas build:download --id <build-id>
```

---

## 📞 Need Help?

- **EAS Build Issues:** https://docs.expo.dev/build
- **Google Play Issues:** https://support.google.com/googleplay
- **Expo Documentation:** https://docs.expo.dev

---

## ⏱️ Timeline

- **Day 1:** Run build command
- **Day 1 (15-30 mins later):** Download AAB file
- **Day 2-3:** Set up Play Store listing
- **Day 3:** Upload AAB and submit
- **Day 4-5:** App approved and live
- **Total:** 4-5 days to live app

---

**Your app.json is now configured and ready to build! 🎉**

Next: Run the build command and follow the steps above.

