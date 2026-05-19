export const colors = {
  background: '#fdf6f0',
  surface: '#ffffff',
  border: '#f3e8e0',
  accent: '#c86e4b',
  accentLight: '#fdeee7',
  accentBorder: '#f3c9bc',
  careerSwitch: '#7c6faa',
  careerSwitchLight: '#f3ecfe',
  careerSwitchBorder: '#ddd0f5',
  text: {
    primary: '#1a1207',
    secondary: '#92745e',
    muted: '#b8a99a',
    onAccent: '#ffffff',
  },
  status: {
    applied: '#3b5bdb',
    appliedLight: '#e8f0fe',
    interview: '#2d7a4f',
    interviewLight: '#edf7f0',
    offer: '#7c6faa',
    offerLight: '#f3ecfe',
    rejected: '#d97264',
    rejectedLight: '#fdf0ee',
  },
  dark: '#1a1207',
  overlay: 'rgba(0,0,0,0.35)',
};

export const typography = {
  serif: 'Georgia',
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansBold: 'DMSans_700Bold',
};

export const spacing: Record<number, number> = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  card: 16,
  phone: 36,
  pill: 999,
};

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  elevated: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
};
