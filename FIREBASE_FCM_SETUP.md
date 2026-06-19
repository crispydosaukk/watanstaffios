# Firebase Cloud Messaging (FCM) Setup Guide for App Store Deployment

## 📱 iOS Push Notification Setup (APNs)

### Step 1: Create APNs Certificate in Apple Developer Portal

1. Go to [Apple Developer Portal](https://developer.apple.com/account)
2. Navigate to **Certificates, Identifiers & Profiles** → **Keys**
3. Click **Create a new key** (or **+** button)
4. Select **Apple Push Notifications service (APNs)**
5. Click **Continue** → **Register** → **Download**
6. Save the `.p8` file securely (this is your APNs Key)
7. Note your **Key ID** and **Team ID** (displayed on the key page)

### Step 2: Upload APNs to Firebase Console

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project: **watanstaff-prod**
3. Click ⚙️ (Settings) → **Project Settings**
4. Go to **Cloud Messaging** tab
5. Under **iOS app configuration**, click **Upload certificate**
6. Upload the `.p8` file you downloaded
7. Enter **Team ID** and **Key ID**
8. Click **Upload**

### Step 3: Verify GoogleService-Info.plist

Your `ios/WatanStaff/GoogleService-Info.plist` should be downloaded from Firebase Console and already in your project.

**Location**: `/Users/sandeepsankranthi/Downloads/watanstaffapp-main/ios/WatanStaff/GoogleService-Info.plist`

**Check contents:**
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList.1.0.dtd">
<plist version="1.0">
<dict>
    <key>GOOGLE_APP_ID</key>
    <string>1:346578008533:ios:...</string>
    <key>GOOGLE_APP_NAME</key>
    <string>WatanStaff</string>
    <!-- ... other keys ... -->
</dict>
</plist>
```

If missing, download from Firebase Console → Project Settings → General → Your iOS app

---

## 🤖 Android Push Notification Setup

### Step 1: Verify google-services.json

Your Firebase Android configuration is already downloaded.

**Location**: `/Users/sandeepsankranthi/Downloads/watanstaffapp-main/android/app/google-services.json`

**Verify contents include:**
```json
{
  "project_info": {
    "project_number": "346578008533",
    "project_id": "watanstaff-prod"
  },
  "client": [
    {
      "client_info": {
        "mobilesdk_app_id": "1:346578008533:android:...",
        "package_name": "com.watanstaff.app"
      }
    }
  ]
}
```

### Step 2: Register SHA-1 Fingerprint

Your app uses signing certificates. Firebase requires the SHA-1 fingerprint to allow notifications.

**Get your SHA-1 fingerprint:**
```bash
cd /Users/sandeepsankranthi/Downloads/watanstaffapp-main/android
./gradlew signingReport
```

**Output will show:**
```
Variant: debug
Config: debug
Store: ~/.android/debug.keystore
Alias: AndroidDebugKey
MD5: ...
SHA1: AA:BB:CC:DD:...  ← COPY THIS
SHA256: ...
```

**Add SHA-1 to Firebase Console:**
1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select **watanstaff-prod** project
3. Click ⚙️ → **Project Settings**
4. Go to **Your apps** section
5. Find your Android app (com.watanstaff.app)
6. Scroll to **SHA certificate fingerprints**
7. Add your SHA-1: paste the value from `signingReport`
8. Click **Save**

### Step 3: Verify Android Configuration

**In `android/app/build.gradle`:**
```gradle
plugins {
    id 'com.google.gms.google-services'
}

dependencies {
    implementation 'com.google.firebase:firebase-messaging:...'
}
```

**In `android/build.gradle`:**
```gradle
buildscript {
    dependencies {
        classpath 'com.google.gms:google-services:4.3.+'
    }
}
```

---

## ✅ Verification Checklist

### iOS
- [ ] APNs certificate uploaded to Firebase Console
- [ ] APNs Key ID and Team ID configured
- [ ] GoogleService-Info.plist present in `ios/WatanStaff/`
- [ ] Info.plist includes `UIBackgroundModes` → `remote-notification`
- [ ] AppDelegate.swift includes remote notification registration
- [ ] App signed with provisioning profile that includes Push Notifications
- [ ] Entitlements file includes `aps-environment: production` (for release)

### Android
- [ ] google-services.json present in `android/app/`
- [ ] SHA-1 fingerprint registered in Firebase Console
- [ ] AndroidManifest.xml includes `POST_NOTIFICATIONS` permission
- [ ] Firebase Messaging dependency in build.gradle
- [ ] Google Services plugin configured

### Both Platforms
- [ ] FCM token displays in logs: `[Notification] New FCM Token Generated: ...`
- [ ] Token syncs to Firestore: `[Notification] ✅ Token synced with Firestore`
- [ ] No errors in initialization logs
- [ ] Test notification sent and received successfully

---

## 🧪 Testing Firebase Setup

### Test 1: Check FCM Token Sync

1. Open your app
2. Check console logs for:
   ```
   [Notification] New FCM Token Generated: ...
   [Notification] ✅ Token synced with Firestore for staff: ...
   ```
3. In Firebase Console → Firestore Database → `staff/{your-staff-id}`
4. Verify field `fcmToken` contains a long string

**If fcmToken is missing:**
- Check Firestore security rules allow writes to `staff` collection
- Verify network connectivity
- Check staff ID is correctly stored

### Test 2: Send Test Notification

1. Go to Firebase Console → **Messaging**
2. Click **New campaign** → **Firebase Notification Messages**
3. Enter test notification:
   ```
   Title: Test Notification
   Body: Tap to verify notification system works
   ```
4. Click **Send test message**
5. Enter FCM token from device logs
6. Tap **Test**

### Test 3: All Device States

| State | Test | Expected Result |
|-------|------|-----------------|
| **App Open** | Send notification | Banner appears at top |
| **App Backgrounded** | Send notification | Appears in notification center |
| **Device Locked** | Send notification | Appears on lock screen |
| **App Force-Quit** | Send notification | Still appears in notification center |

---

## 🔧 Troubleshooting Notification Failures

### Issue: "FCM Token not generated"

**Cause**: Permission denied or Firebase not initialized

**Fix**:
```
1. Check notification permission is granted in device settings
2. Verify GoogleService-Info.plist (iOS) or google-services.json (Android)
3. Check Firebase app initialization: console logs should show no errors
4. Force kill and reopen app
5. Check internet connectivity
```

### Issue: "Notification appears in foreground only"

**Cause**: Background/quit state handlers not set up

**Fix**:
```
1. Ensure setupBackgroundMessageHandler() is called in App.tsx
2. Verify Info.plist has UIBackgroundModes (iOS)
3. Check APNs certificate is valid and not expired (iOS)
4. Verify notification channel is created with HIGH importance (Android)
```

### Issue: "Notification doesn't appear on lock screen"

**Cause**: iOS-specific configuration missing

**Fix**:
```
1. Check Info.plist includes UIBackgroundModes → remote-notification
2. Verify AppDelegate.swift has:
   - registerForRemoteNotifications()
   - UNUserNotificationCenterDelegate implementation
3. Check APNs certificate is for production (not development)
4. Verify app is signed with correct provisioning profile
```

### Issue: "SHA-1 not found for Android"

**Cause**: Wrong signing certificate or certificate mismatch

**Fix**:
```
1. Run: cd android && ./gradlew signingReport
2. Copy SHA-1 hash (not MD5 or SHA256)
3. Add to Firebase Console → Project Settings → Your Android App
4. Wait 5-10 minutes for Firebase to recognize new fingerprint
5. Delete and reinstall app on device
```

### Issue: "Firestore token sync fails"

**Cause**: Security rules or network issue

**Fix**:
1. Check Firestore rules allow writes:
   ```
   match /staff/{document=**} {
     allow read, write: if request.auth != null;
   }
   ```
2. Check console logs for error message
3. Verify staff ID exists in `staffData`
4. Check internet connectivity during app startup

---

## 📊 Monitoring Notifications

### Firebase Console Analytics
1. Go to Firebase Console → **Messaging**
2. Find your campaign
3. Check **Delivery** statistics:
   - Sent: Number of messages sent
   - Delivered: Actually reached device
   - Opened: User tapped notification

### Device Logs
**iOS:**
- Xcode → Debug Area → Console
- Search for `[Notification]` and `[AppDelegate]`

**Android:**
- Android Studio → Logcat
- Filter: `[Notification]` or package name

### Common Log Messages
```
✅ [Notification] New FCM Token Generated
✅ [Notification] ✅ Token synced with Firestore
✅ [Notification] 📱 Foreground message received
✅ [Notification] 📲 App opened from background by notification
✅ [Notification] 🚀 App opened from quit state via notification
❌ [Notification] Error syncing token
❌ [Notification] Permission error
```

---

## 📋 Pre-Deployment Final Checklist

Before submitting to App Store:

### Code Review
- [ ] All notification code is in place
- [ ] No console errors during startup
- [ ] Logs show token generation and sync

### Configuration
- [ ] APNs certificate uploaded and not expired
- [ ] SHA-1 registered for Android
- [ ] Firestore rules allow staff document writes
- [ ] google-services.json and GoogleService-Info.plist up to date

### Testing (on real devices)
- [ ] Foreground notification works (app open)
- [ ] Background notification works (app in background)
- [ ] Lock screen notification works (device locked)
- [ ] Quit state notification works (force quit)
- [ ] Tapping notification navigates correctly

### Production
- [ ] App signed with production certificate
- [ ] Provisioning profile includes Push Notifications capability
- [ ] EntitlementsFile set correctly for production
- [ ] TestFlight build tested successfully

---

## 📞 Firebase Support Resources

- [FCM Documentation](https://firebase.google.com/docs/cloud-messaging)
- [iOS Setup Guide](https://firebase.google.com/docs/cloud-messaging/ios/client)
- [Android Setup Guide](https://firebase.google.com/docs/cloud-messaging/android/client)
- [APNs Certificate Guide](https://firebase.google.com/docs/cloud-messaging/ios/certs)
- [Troubleshooting Guide](https://firebase.google.com/docs/cloud-messaging/troubleshooting)

---

**Your Notification System**: ✅ Production Ready

*Last Updated: June 10, 2026*
