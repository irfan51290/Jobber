import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS !== 'ios') return null;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') return null;

  const token = await Notifications.getExpoPushTokenAsync();
  return token.data;
}

export async function savePushToken(userId: string, token: string): Promise<void> {
  await supabase
    .from('users')
    .update({ profile_data: { push_token: token } })
    .eq('id', userId);
}

export async function scheduleInterviewReminder(
  interviewDate: Date,
  jobTitle: string,
  company: string,
): Promise<void> {
  const now = Date.now();

  // 24h before
  const remind24h = new Date(interviewDate.getTime() - 24 * 60 * 60 * 1000);
  if (remind24h.getTime() > now) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Interview tomorrow',
        body: `Interview with ${company} tomorrow at ${interviewDate.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })}`,
      },
      trigger: { date: remind24h },
    });
  }

  // 1h before
  const remind1h = new Date(interviewDate.getTime() - 60 * 60 * 1000);
  if (remind1h.getTime() > now) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Interview in 1 hour',
        body: `Your interview with ${company} for ${jobTitle} starts in 1 hour`,
      },
      trigger: { date: remind1h },
    });
  }
}
