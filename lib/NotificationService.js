import messaging from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, AndroidVisibility } from '@notifee/react-native';
import { db } from './firebase';
import { doc, updateDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Alert } from 'react-native';

// ─── Channel Setup ──────────────────────────────────────────────────────────
/**
 * Create notification channels for Android
 */
export const createNotificationChannels = async () => {
  try {
    if (Platform.OS === 'android') {
      // High Importance Channel (for urgent notifications)
      await notifee.createChannel({
        id: 'high_importance_channel',
        name: 'High Importance Notifications',
        description: 'Urgent notifications that require immediate attention',
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        vibration: true,
        sound: 'default',
        lights: true,
        lightColor: '#D0B079',
        bypassDnd: false,
      });

      // Default Channel (for general notifications)
      await notifee.createChannel({
        id: 'default_channel',
        name: 'General Notifications',
        description: 'General app notifications',
        importance: AndroidImportance.DEFAULT,
        visibility: AndroidVisibility.PUBLIC,
        vibration: false,
      });

      console.log('[Notification] Android channels created successfully');
    }
  } catch (error) {
    console.error('[Notification] Error creating channels:', error);
  }
};

// ─── Permissions & Token ────────────────────────────────────────────────────
/**
 * Request notification permissions and get the FCM token
 */
export const requestUserPermission = async () => {
  try {
    // Create channels first (Android requirement)
    await createNotificationChannels();

    // Request permission from user
    const authStatus = await messaging().requestPermission();
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;

    if (enabled) {
      console.log('[Notification] Authorization status:', authStatus);
      const token = await getFcmToken();
      return token;
    } else {
      console.warn('[Notification] Notification permission denied or not yet requested');
      return null;
    }
  } catch (error) {
    console.error('[Notification] Permission error:', error);
    return null;
  }
};

/**
 * Get the FCM token with retry logic
 */
export const getFcmToken = async (retries = 3) => {
  try {
    let fcmToken = await AsyncStorage.getItem('fcmToken');
    
    if (!fcmToken) {
      fcmToken = await messaging().getToken();
      if (fcmToken) {
        console.log('[Notification] New FCM Token Generated:', fcmToken.substring(0, 20) + '...');
        await AsyncStorage.setItem('fcmToken', fcmToken);
      }
    } else {
      console.log('[Notification] Existing FCM Token retrieved');
    }
    
    // Sync with Firestore if we have a token
    if (fcmToken) {
      await syncTokenWithFirestore(fcmToken);
    }
    
    return fcmToken;
  } catch (error) {
    console.error('[Notification] Error getting token (attempt):', error);
    
    // Retry logic
    if (retries > 0) {
      console.log(`[Notification] Retrying token fetch... (${retries} retries left)`);
      await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
      return getFcmToken(retries - 1);
    }
    
    return null;
  }
};

/**
 * Sync the FCM token with Firestore (with retry logic)
 */
export const syncTokenWithFirestore = async (token, retries = 3) => {
  try {
    const staffDataStr = await AsyncStorage.getItem('staffData');
    if (!staffDataStr) {
      console.warn('[Notification] No staff data found for token sync');
      return;
    }

    const staffData = JSON.parse(staffDataStr);
    const staffId = staffData.id || staffData.uid;
    
    if (!staffId) {
      console.warn('[Notification] No staff ID found for token sync');
      return;
    }

    const staffRef = doc(db, 'staff', staffId);
    await updateDoc(staffRef, {
      fcmToken: token,
      lastTokenUpdate: new Date().toISOString(),
      platform: Platform.OS,
      appVersion: '1.0.0', // Consider reading from package.json
    });

    console.log('[Notification] ✅ Token synced with Firestore for staff:', staffId);
  } catch (error) {
    console.error('[Notification] Error syncing token (attempt):', error.message);

    // Retry logic for token sync
    if (retries > 0 && error.message.includes('network')) {
      console.log(`[Notification] Retrying token sync... (${retries} retries left)`);
      await new Promise(resolve => setTimeout(resolve, 3000)); // Wait 3 seconds
      return syncTokenWithFirestore(token, retries - 1);
    }
  }
};

// ─── Message Handlers ───────────────────────────────────────────────────────
/**
 * Setup notification listeners for all states:
 * - Foreground: App is open
 * - Background: App is backgrounded but not killed
 * - Quit/Killed: App is completely closed
 */
export const setupNotificationListeners = () => {
  console.log('[Notification] Setting up notification listeners...');

  // ─── FOREGROUND: App is in focus ─────────────────────────────────────────
  const unsubscribeOnMessage = messaging().onMessage(async remoteMessage => {
    console.log('[Notification] 📱 Foreground message received:', {
      title: remoteMessage.notification?.title,
      body: remoteMessage.notification?.body,
    });

    // Display notification using Notifee
    if (remoteMessage.notification) {
      await notifee.displayNotification({
        title: remoteMessage.notification.title || 'New Notification',
        body: remoteMessage.notification.body || 'You have a new message',
        android: {
          channelId: 'high_importance_channel',
          importance: AndroidImportance.HIGH,
          visibility: AndroidVisibility.PUBLIC,
          pressAction: {
            id: 'default',
          },
        },
        ios: {
          sound: 'default',
        },
      });
    }

    // Handle data-only messages
    if (remoteMessage.data) {
      console.log('[Notification] Data payload:', remoteMessage.data);
    }
  });

  // ─── BACKGROUND: App is backgrounded ────────────────────────────────────
  // Note: This handler is called when the app is in background
  const unsubscribeOnNotificationOpenedApp = messaging().onNotificationOpenedApp(remoteMessage => {
    console.log('[Notification] 📲 App opened from background by notification:', {
      title: remoteMessage.notification?.title,
      body: remoteMessage.notification?.body,
    });

    // Handle navigation or app logic based on notification data
    if (remoteMessage.data) {
      handleNotificationData(remoteMessage.data);
    }
  });

  // ─── QUIT STATE: App is completely closed ───────────────────────────────
  // Check if app was opened from a quit state via a notification
  messaging()
    .getInitialNotification()
    .then(remoteMessage => {
      if (remoteMessage) {
        console.log('[Notification] 🚀 App opened from quit state via notification:', {
          title: remoteMessage.notification?.title,
          body: remoteMessage.notification?.body,
        });

        // Handle navigation or app logic
        if (remoteMessage.data) {
          handleNotificationData(remoteMessage.data);
        }
      }
    })
    .catch(err => console.error('[Notification] Error checking initial notification:', err));

  // ─── TOKEN REFRESH: FCM token changes ────────────────────────────────────
  const unsubscribeOnTokenRefresh = messaging().onTokenRefresh(token => {
    console.log('[Notification] 🔑 FCM Token refreshed:', token.substring(0, 20) + '...');
    AsyncStorage.setItem('fcmToken', token);
    syncTokenWithFirestore(token);
  });

  return () => {
    console.log('[Notification] Unsubscribing from listeners');
    unsubscribeOnMessage();
    unsubscribeOnNotificationOpenedApp();
    unsubscribeOnTokenRefresh();
  };
};

/**
 * Setup background message handler (called when app is killed/backgrounded)
 * This is CRITICAL for notifications to work when app is closed
 */
export const setupBackgroundMessageHandler = () => {
  console.log('[Notification] Setting up background message handler...');

  messaging().setBackgroundMessageHandler(async remoteMessage => {
    console.log('[Notification] 🔔 Background message received:', {
      title: remoteMessage.notification?.title,
      body: remoteMessage.notification?.body,
      data: remoteMessage.data,
    });

    // Firebase automatically handles notifications with notification field
    // But if it's a data-only message, we need to display it manually
    if (remoteMessage.data && !remoteMessage.notification) {
      console.log('[Notification] Data-only message detected, displaying manually...');
      
      await notifee.displayNotification({
        title: remoteMessage.data.title || 'New Notification',
        body: remoteMessage.data.body || 'You have a new message',
        android: {
          channelId: 'high_importance_channel',
          importance: AndroidImportance.HIGH,
          visibility: AndroidVisibility.PUBLIC,
          pressAction: {
            id: 'default',
          },
        },
        ios: {
          sound: 'default',
        },
      }).catch(err => console.error('[Notification] Error displaying notification:', err));
    }

    // Always return true to indicate the message was handled
    return Promise.resolve();
  });
};

/**
 * Setup Notifee event listeners for notification interactions
 */
export const setupNotifeeListeners = () => {
  console.log('[Notification] Setting up Notifee event listeners...');

  // Handle background notification press
  const unsubscribeBackground = notifee.onBackgroundEvent(async ({ type, detail }) => {
    console.log('[Notifee] Background event:', type, detail);

    if (type === 1) { // NotificationType.PRESS (when user taps notification)
      console.log('[Notifee] Notification pressed in background');
      // Handle navigation or app logic here if needed
    }
  });

  // Handle foreground notification press
  const unsubscribeForeground = notifee.onForegroundEvent(({ type, detail }) => {
    console.log('[Notifee] Foreground event:', type, detail);

    if (type === 1) { // NotificationType.PRESS
      console.log('[Notifee] Notification pressed in foreground');
      // Handle navigation or app logic here if needed
    }
  });

  return () => {
    unsubscribeBackground();
    unsubscribeForeground();
  };
};

/**
 * Helper function to handle notification data payload
 */
const handleNotificationData = (data) => {
  console.log('[Notification] Handling notification data:', data);
  
  // Example: Navigate based on notification type
  if (data.type === 'shift_reminder') {
    console.log('[Notification] Shift reminder notification');
  } else if (data.type === 'urgent') {
    console.log('[Notification] Urgent notification');
  }
  
  // You can add navigation logic here using React Navigation
};

/**
 * Display a test notification (for debugging)
 */
export const displayTestNotification = async () => {
  try {
    await notifee.displayNotification({
      title: 'Test Notification',
      body: 'This is a test notification to verify the setup is working correctly.',
      android: {
        channelId: 'high_importance_channel',
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        pressAction: {
          id: 'default',
        },
      },
      ios: {
        sound: 'default',
      },
    });
    console.log('[Notification] Test notification displayed successfully');
  } catch (error) {
    console.error('[Notification] Error displaying test notification:', error);
  }
};

/**
 * Clean up notification-related tasks (for logout or app termination)
 */
export const cleanupNotifications = async () => {
  try {
    console.log('[Notification] Cleaning up notification data...');
    
    // Optional: Remove FCM token from Firestore on logout
    const staffDataStr = await AsyncStorage.getItem('staffData');
    if (staffDataStr) {
      const staffData = JSON.parse(staffDataStr);
      const staffId = staffData.id || staffData.uid;
      
      if (staffId) {
        const staffRef = doc(db, 'staff', staffId);
        await updateDoc(staffRef, {
          fcmToken: null,
          lastLogoutTime: new Date().toISOString(),
        });
        console.log('[Notification] ✅ Cleanup completed');
      }
    }
  } catch (error) {
    console.error('[Notification] Error during cleanup:', error);
  }
};
