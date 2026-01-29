# Google Play Store Launch Guide - ExpertMentor

## Prerequisites
- Node.js and npm installed
- Expo CLI (`npm install -g expo-cli`)
- EAS CLI (`npm install -g eas-cli`)
- Google Play Developer Account ($25 fee)
- Java Development Kit (JDK) 11+ for signing keys

## Step 1: Update App Configuration

### Update app.json with Android-specific settings:
```json
{
  "expo": {
    "name": "Mentorxity",
    "version": "1.0.0",
    "android": {
      "versionCode": 1,
      "package": "com.yourcompany.mentorxity",
      "permissions": [
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
        "android.permission.MODIFY_AUDIO_SETTINGS",
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION"
      ]
    }
  }
}
```

> **Replace `com.yourcompany.mentorxity`** with your actual package name

## Step 2: Generate Android App Bundle (AAB)

### Option A: Using EAS Build (Recommended for Expo)

1. **Install EAS CLI:**
   ```bash
   npm install -g eas-cli
   eas login
   ```

2. **Configure EAS:**
   ```bash
   eas build:configure
   ```

3. **Build for Google Play:**
   ```bash
   eas build --platform android --release
   ```
   - This creates a signed AAB file
   - EAS handles signing automatically
   - Download the AAB file from the EAS dashboard

### Option B: Local Build with Expo Prebuild

1. **Install dependencies:**
   ```bash
   npm install -g eas-cli @react-native-community/cli
   npm install
   expo prebuild --clean
   ```

2. **Create a keystore for signing (one-time setup):**
   ```bash
   keytool -genkey -v -keystore my-release-key.keystore -keyalg RSA -keysize 2048 -validity 10000 -alias my-key-alias
   ```

3. **Build the AAB locally:**
   ```bash
   cd android
   ./gradlew bundleRelease -DkeyStore=../my-release-key.keystore -DkeyStorePassword=YOUR_PASSWORD -DkeyAlias=my-key-alias -DkeyPassword=YOUR_PASSWORD
   cd ..
   ```

## Step 3: Prepare Store Listing Assets

Create these assets:

### Screenshots (5 required, 8 recommended)
- **Dimensions:** 1080 × 1920 pixels
- **Format:** PNG or JPG
- **Content:** Show key features like chat, calls, wallet, expert search
- **Location:** Screenshots folder in Play Console

### Feature Graphic
- **Dimensions:** 1024 × 500 pixels
- **Format:** PNG or JPG
- **Content:** Eye-catching banner representing your app

### Icon
- **Dimensions:** 512 × 512 pixels
- **Format:** PNG
- **Content:** Your app logo/icon

### Privacy Policy URL
- Create a privacy policy page on your website
- Must be accessible via HTTPS

## Step 4: Set Up Google Play Console

1. **Create New App**
   - App name: "Mentorxity"
   - Default language: English
   - App type: Application
   - Category: Choose appropriate category

2. **Complete All Required Information:**
   - **App name** (50 characters max)
   - **Short description** (80 characters max)
   - **Full description** (4000 characters max)
   - **Category**
   - **Content rating questionnaire**
   - **Privacy policy URL**
   - **Contact email**

3. **Add Graphics and Screenshots**
   - Phone screenshots (required)
   - Feature graphic (required)
   - Preview video (optional)

4. **Pricing and Distribution**
   - Set price: Free or paid
   - Select countries for distribution
   - Content rating
   - Target audience

## Step 5: Upload to Google Play Console

1. **Navigate to Release Management → Production**

2. **Create a New Release:**
   - Click "Create new release"
   - Upload your AAB file
   - Add release notes
   - Review release

3. **Complete Release Checklist:**
   - ✅ App bundle uploaded
   - ✅ App name set
   - ✅ Description set
   - ✅ Screenshots added
   - ✅ Feature graphic added
   - ✅ Icon set
   - ✅ Privacy policy URL provided
   - ✅ Pricing set
   - ✅ Content rating completed

## Step 6: Content Rating

1. **Fill out Content Rating Questionnaire**
   - Go to Setup → App content
   - Answer questions about your app
   - Google rates your app (G, PG, 12+, 16+, 18+)

## Step 7: Submit for Review

1. **Final Checks:**
   - All store listing information complete
   - All graphics uploaded
   - No policy violations
   - All required fields filled

2. **Submit for Review:**
   - Click "Review and release"
   - Review all information
   - Click "Submit"

3. **Wait for Approval** (24-48 hours typically)

## Step 8: Monitor and Update

### Post-Launch:
- Monitor reviews and ratings
- Check crash reports in Play Console
- Update app regularly with bug fixes and features
- Respond to user reviews

## Important Notes

### Version Management
- `version` in app.json: User-visible version (e.g., "1.0.0")
- `versionCode`: Internal version number (incremented with each release)
  - Must be integer
  - Must increase with each release

### Package Name
- Choose carefully - **cannot be changed after publishing**
- Format: `com.companyname.appname`
- Only use letters, numbers, and periods
- Must be unique in Google Play

### Signing Key
- **Save your keystore file and password securely**
- You'll need it for future updates
- Google Play requires same signing key for all updates
- If lost, you cannot update the app

### Common Rejections
- Missing privacy policy
- Misleading description
- Buggy app (crashes on startup)
- Inappropriate content
- Violating Google policies

## Troubleshooting

### Issue: "App not signed properly"
- Ensure correct keystore and passwords used
- Verify signing configuration in build.gradle

### Issue: "Rejected for policy violation"
- Review app's terms and privacy policy
- Ensure app doesn't have misleading claims
- Check for prohibited content

### Issue: "Crashes on startup"
- Test thoroughly on multiple devices
- Use Firebase Crashlytics for error tracking
- Test APK via internal testing track first

## Next Steps
1. Prepare marketing materials
2. Set up beta testing (optional but recommended)
3. Plan app update schedule
4. Set up analytics (Firebase Analytics already configured)
5. Plan user acquisition strategy

---

**Estimated Timeline:** 1-2 weeks from start to live (including review time)

