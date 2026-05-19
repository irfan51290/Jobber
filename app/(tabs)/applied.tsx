import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, typography } from '../../src/theme';

export default function AppliedScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ fontFamily: typography.sans, fontSize: 16, color: colors.text.secondary }}>
          Applications — coming soon
        </Text>
      </View>
    </SafeAreaView>
  );
}
