import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, typography } from '../../src/theme';

export default function SwipeScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ fontFamily: typography.serif, fontSize: 28, color: colors.text.primary, fontStyle: 'italic' }}>
          jobber
        </Text>
        <Text style={{ fontFamily: typography.sans, fontSize: 14, color: colors.text.secondary, marginTop: 8 }}>
          Swipe screen — coming soon
        </Text>
      </View>
    </SafeAreaView>
  );
}
