import { colors, typography, spacing, radii, shadows } from '../../src/theme';

describe('theme', () => {
  it('exports terracotta accent color', () => {
    expect(colors.accent).toBe('#c86e4b');
  });

  it('exports warm off-white background', () => {
    expect(colors.background).toBe('#fdf6f0');
  });

  it('exports career switch purple', () => {
    expect(colors.careerSwitch).toBe('#7c6faa');
  });

  it('exports primary text color', () => {
    expect(colors.text.primary).toBe('#1a1207');
  });

  it('exports all status colors', () => {
    expect(colors.status.interview).toBe('#2d7a4f');
    expect(colors.status.offer).toBe('#7c6faa');
    expect(colors.status.rejected).toBe('#d97264');
  });

  it('exports spacing scale', () => {
    expect(spacing[4]).toBe(16);
    expect(spacing[8]).toBe(32);
  });

  it('exports border radius values', () => {
    expect(radii.card).toBe(16);
    expect(radii.pill).toBe(999);
  });

  it('exports shadow definitions', () => {
    expect(shadows.card.shadowColor).toBe('#000');
    expect(shadows.card.elevation).toBe(3);
  });
});
