# Google Play Store Launch - Actionable Checklist

## ✅ Pre-Launch Checklist (Week 1)

### Development & Testing
- [ ] Test app on multiple Android devices (min: Android 5.0+)
- [ ] Fix all critical bugs and crashes
- [ ] Test all payment integrations (Razorpay, Cashfree)
- [ ] Test chat, calls, and video streaming
- [ ] Verify Firebase integration is working
- [ ] Test all permissions (camera, microphone, location)
- [ ] Performance testing on low-end devices
- [ ] Test deep linking and navigation

### Code Preparation
- [ ] Review [app.json.template](app.json.template) and update with your package name
- [ ] Change package name from example to your actual: `com.yourcompany.mentorxity`
- [ ] Remove any development/debug features
- [ ] Disable console logging in production
- [ ] Update version number to 1.0.0
- [ ] Set versionCode to 1

### Asset Preparation
- [ ] Create app icon (512×512 PNG, transparent background)
- [ ] Create adaptive icon (192×192 PNG foreground)
- [ ] Create splash screen (1080×1920 PNG)
- [ ] Take 5-8 screenshots (1080×1920 PNG each):
  - App home screen
  - Expert search/browsing
  - Chat interface
  - Payment/wallet
  - Call interface
- [ ] Create feature graphic (1024×500 PNG)
- [ ] Create preview video (optional, 15-30 seconds)

### Account Setup
- [ ] Create Google Play Developer Account
- [ ] Pay $25 registration fee
- [ ] Complete developer profile
- [ ] Set up payment method in Play Console
- [ ] Create privacy policy (required before submission)

---

## ✅ Build Phase (Week 1-2)

### Using EAS Build (Recommended)

```bash
# 1. Install EAS CLI
npm install -g eas-cli

# 2. Login to Expo
eas login

# 3. Configure EAS (one-time)
eas build:configure

# 4. Build for Android
eas build --platform android --release

# 5. Download the AAB file from EAS Dashboard
```

### Alternative: Local Build

```bash
# 1. Install dependencies
npm install -g @react-native-community/cli

# 2. Create signing key (SAVE THIS SECURELY!)
keytool -genkey -v -keystore my-release-key.keystore \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias my-key-alias

# 3. Build locally
npx expo prebuild --clean
cd android
./gradlew bundleRelease
cd ..
```

**Key Points:**
- EAS Build is easier (handles signing automatically)
- Local build gives more control
- AAB format is required (not APK)
- Save your keystore file and password securely

---

## ✅ Google Play Console Setup (Week 2)

### Create App Listing

1. **Go to:** https://play.google.com/console
2. **Click:** "Create app"
3. **Fill in:**
   - App name: "Mentorxity"
   - Default language: English
   - App type: Application
   - Category: Finance / Productivity / Lifestyle

### Complete Store Listing

**Go to:** Setup → App details

- [ ] App name (50 chars max)
  - Example: "Mentorxity - Expert Mentorship Platform"

- [ ] Short description (80 chars max)
  - Example: "Connect with expert mentors for personalized guidance and coaching"

- [ ] Full description (4000 chars max)
  - Include:
    - What the app does
    - Key features (chat, calls, wallet, payment)
    - Benefits to users
    - Who it's for

Example:
```
Mentorxity is a premium mentorship platform connecting you with industry experts 
for personalized guidance, coaching, and one-on-one consultations.

KEY FEATURES:
• Real-time video & voice calls with expert mentors
• Instant messaging and live chat
• Secure payment system with multiple payment options
• Digital wallet with instant recharges
• Expert profiles with verified ratings and reviews
• Session scheduling and management
• Secure data protection with Firebase

PERFECT FOR:
• Career seekers wanting expert guidance
• Students needing academic help
• Professionals wanting to develop new skills
• Entrepreneurs seeking business mentorship

WHAT WE OFFER:
✓ Verified expert mentors
✓ Secure, private communication
✓ Flexible payment options
✓ Real-time support
✓ Quality assurance
```

---

## ✅ Add Graphics (Critical!)

**Go to:** Store listing → Graphics

- [ ] Feature graphic (1024×500 PNG)
- [ ] App icon (512×512 PNG)
- [ ] Phone screenshots (minimum 2, maximum 8)
  - **Must be 1080×1920 pixels**
  - Should show:
    1. Home screen / Expert browsing
    2. Chat interface
    3. Call/Video interface
    4. Payment/Wallet
    5. Profile/Reviews
    6. Key features

---

## ✅ Manage Releases → Upload Build

**Go to:** Release management → Production

1. **Click:** "Create new release"
2. **Upload:** Your AAB file (from EAS or local build)
3. **Add Release Notes:**
   ```
   v1.0.0 - Initial Release
   
   • Launch of Mentorxity platform
   • Video and voice call support
   • Real-time messaging
   • Secure payment integration
   • Expert verification system
   ```
4. **Review:** All information is correct
5. **Status:** You can save as draft and come back

---

## ✅ Complete Content Rating (Required)

**Go to:** Setup → App content

- [ ] Complete content rating questionnaire
  - Answer honestly about content
  - Google rates app (G, PG, 12+, 16+, 18+)
- [ ] Typical rating for this app: PG (contains user-generated content)

---

## ✅ Pricing & Distribution

**Go to:** Pricing & distribution

- [ ] **Price:** Select "Free" or "Paid" ($0.99 minimum)
- [ ] **Countries:** Select distribution countries
- [ ] **Devices:** 
  - Minimum API level: 21 (Android 5.0)
  - Supported devices: Phones, Tablets
- [ ] **Content rating:** Should auto-populate
- [ ] **Target audience:** All users / Teens / etc.

---

## ✅ Privacy Policy

**Go to:** App content → Privacy policy

- [ ] **Add URL to your privacy policy**
  - Must be accessible via HTTPS
  - Must clearly state:
    - What data you collect
    - How you use it
    - User rights
    - Contact information

**Example Privacy Policy Template:**
```
# Privacy Policy for Mentorxity

Last Updated: [Date]

## Data We Collect
- Name, email, phone number
- Profile information
- Payment information
- Chat messages
- Call logs
- Location (if permitted)

## How We Use Data
- Provide mentorship services
- Process payments
- Improve user experience
- Customer support
- Legal compliance

## Data Protection
We use Firebase and industry-standard security practices.

## User Rights
Users can delete their account and data at any time.

## Contact Us
privacy@mentorxity.com
```

---

## ✅ Pre-Submission Final Checks

Before clicking "Submit for Review":

- [ ] All required store listing fields are filled
- [ ] All graphics are uploaded (icon, feature graphic, screenshots)
- [ ] Privacy policy URL is set and accessible
- [ ] Content rating is complete
- [ ] Pricing and distribution is configured
- [ ] AAB file is uploaded to Production release
- [ ] Release notes are added
- [ ] No policy violations in app or description
- [ ] App doesn't crash on startup
- [ ] All permissions are justified in app
- [ ] No deceptive claims in description

---

## ✅ Submit & Wait for Review

1. **Go to:** Release management → Production
2. **Review:** Click "Review release"
3. **Submit:** Click "Start rollout to production"
4. **Wait:** Google reviews (24-48 hours typically)

### What to Expect:

**Approved ✅**
- App goes live on Google Play
- Will appear in search after some time (24-48 hours)

**Rejected ❌**
- You'll get an email with reason
- Fix the issue
- Resubmit

---

## 📱 Post-Launch (Week 3+)

- [ ] Monitor Play Console dashboard
- [ ] Check crash reports in Vitals section
- [ ] Respond to user reviews
- [ ] Monitor ratings and feedback
- [ ] Fix bugs reported by users
- [ ] Plan next version/features
- [ ] Set up analytics monitoring
- [ ] Plan marketing/user acquisition

---

## 📋 Important Reminders

### Package Name
- **CANNOT be changed after publishing**
- Use: `com.yourcompany.mentorxity`
- Lowercase, dots, alphanumeric only

### Signing Key
- **SAVE YOUR KEYSTORE FILE & PASSWORD**
- You need it for every future update
- If lost, you cannot update the app
- Keep in secure location with backup

### Version Management
- `version` (1.0.0): User-visible version
- `versionCode` (1): Internal version number
  - Increment with each release (1, 2, 3...)
  - Must always increase

### Update Strategy
- Plan updates regularly (bugfixes, features)
- Increase version code with each release
- Test thoroughly before submission

---

## 🚨 Common Rejection Reasons (Avoid These!)

❌ Missing privacy policy
❌ App crashes on launch
❌ Misleading app description
❌ Requesting unnecessary permissions
❌ Contains malware/harmful code
❌ Violates Google Play policies
❌ Deceptive monetization
❌ Stolen content/copyrights
❌ Poor quality or broken app
❌ Sexual or violent content (if not appropriate)

---

## 📞 Support

If rejected or stuck:
- Email: Google Play Support Console
- Check: Google Play Console Help docs
- Review: Specific rejection reason email
- Resubmit with fixes

**Typical Turnaround:** 24-48 hours after resubmission

---

## Timeline Summary

- **Week 1:** Development, testing, asset creation, account setup
- **Week 2:** Build AAB, create Play Console listing, upload build
- **Week 2-3:** Complete all store listing details, submit for review
- **Week 3:** App review (24-48 hours), potential fixes and resubmission
- **Week 3+:** App live, monitor and iterate

**Total Time:** 2-3 weeks from start to live app

