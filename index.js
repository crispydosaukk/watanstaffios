/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import messaging from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, AndroidVisibility } from '@notifee/react-native';

// Register background handler early to ensure notifications process when the app is in the background or killed
messaging().setBackgroundMessageHandler(async remoteMessage => {
  console.log('[Background Message Handler] Message handled in the background!', remoteMessage);
  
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
});

// Handle Notifee background events (like user pressing a notification action)
notifee.onBackgroundEvent(async ({ type, detail }) => {
  console.log('[Notifee] Background event:', type, detail);
  if (type === 1) { // NotificationType.PRESS
    console.log('[Notifee] Notification pressed in background');
  }
});

AppRegistry.registerComponent(appName, () => App);
