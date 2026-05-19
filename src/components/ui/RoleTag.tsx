import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors, typography, spacing, radii } from '../../theme';

interface RoleTagProps {
  label: string;
  selected: boolean;
  variant?: 'default' | 'careerSwitch';
  onPress: () => void;
}

export function RoleTag({ label, selected, variant = 'default', onPress }: RoleTagProps) {
  const isSwitch = variant === 'careerSwitch';
  return (
    <TouchableOpacity
      style={[
        styles.tag,
        selected && !isSwitch && styles.selectedDefault,
        selected && isSwitch && styles.selectedSwitch,
        !selected && !isSwitch && styles.unselectedDefault,
        !selected && isSwitch && styles.unselectedSwitch,
      ]}
      onPress={onPress}
    >
      <Text style={[
        styles.text,
        selected && !isSwitch && styles.textSelectedDefault,
        selected && isSwitch && styles.textSelectedSwitch,
        !selected && !isSwitch && styles.textUnselectedDefault,
        !selected && isSwitch && styles.textUnselectedSwitch,
      ]}>
        {label}{selected ? ' ✓' : ''}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderWidth: 1,
  },
  text: { fontFamily: typography.sansMedium, fontSize: 13 },
  selectedDefault: { backgroundColor: colors.accent, borderColor: colors.accent },
  textSelectedDefault: { color: colors.text.onAccent },
  unselectedDefault: { backgroundColor: colors.accentLight, borderColor: colors.accentBorder },
  textUnselectedDefault: { color: colors.accent },
  selectedSwitch: { backgroundColor: colors.careerSwitch, borderColor: colors.careerSwitch },
  textSelectedSwitch: { color: colors.text.onAccent },
  unselectedSwitch: { backgroundColor: colors.careerSwitchLight, borderColor: colors.careerSwitchBorder },
  textUnselectedSwitch: { color: colors.careerSwitch },
});
