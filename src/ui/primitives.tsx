import Feather from '@expo/vector-icons/Feather';
import { type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text as RNText,
  type TextProps as RNTextProps,
  View,
  type ViewProps,
} from 'react-native';

import { type Colors, radius, space, type, type TypeVariant, useTheme } from './theme';

export type IconName = ComponentProps<typeof Feather>['name'];

type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'value' | 'critical' | 'onAccent';

function toneColor(colors: Colors, tone: Tone): string {
  switch (tone) {
    case 'muted':
      return colors.textMuted;
    case 'faint':
      return colors.textFaint;
    case 'accent':
      return colors.accent;
    case 'value':
      return colors.value;
    case 'critical':
      return colors.critical;
    case 'onAccent':
      return colors.onAccent;
    default:
      return colors.text;
  }
}

export interface TextProps extends RNTextProps {
  variant?: TypeVariant;
  tone?: Tone;
  align?: 'left' | 'center' | 'right';
  uppercase?: boolean;
}

export function Text({ variant = 'body', tone = 'default', align, uppercase, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        type[variant],
        { color: toneColor(colors, tone), textAlign: align },
        uppercase && { textTransform: 'uppercase' },
        style,
      ]}
    />
  );
}

export function Icon({ name, size = 20, tone = 'default' }: { name: IconName; size?: number; tone?: Tone }) {
  const { colors } = useTheme();
  return <Feather name={name} size={size} color={toneColor(colors, tone)} />;
}

type ButtonKind = 'primary' | 'secondary' | 'plain';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  kind?: ButtonKind;
  loading?: boolean;
  icon?: IconName;
  size?: 'large' | 'small';
}

export function Button({ label, kind = 'primary', loading, icon, size = 'large', disabled, ...rest }: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const fg = kind === 'primary' ? colors.onAccent : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(inactive), busy: Boolean(loading) }}
      disabled={inactive}
      hitSlop={kind === 'plain' ? 8 : undefined}
      style={({ pressed }) => [
        styles.button,
        size === 'small' && styles.buttonSmall,
        kind === 'primary' && { backgroundColor: pressed ? colors.accentPressed : colors.accent },
        kind === 'secondary' && {
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth * 2,
        },
        kind === 'plain' && styles.buttonPlain,
        kind === 'plain' && pressed && { opacity: 0.6 },
        disabled && !loading && { opacity: 0.45 },
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Feather name={icon} size={size === 'small' ? 16 : 18} color={fg} /> : null}
          <Text
            variant={size === 'small' || kind === 'plain' ? 'callout' : 'headline'}
            style={{ color: fg, fontWeight: '600' }}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.border : colors.surfaceMuted }]}
    >
      <Feather name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

export function Card({ style, children, muted, ...rest }: ViewProps & { muted?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      {...rest}
      style={[
        styles.card,
        { backgroundColor: muted ? colors.surfaceMuted : colors.surface, borderColor: colors.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Badge({
  label,
  tone = 'accent',
  icon,
}: {
  label: string;
  tone?: 'accent' | 'value' | 'critical' | 'neutral';
  icon?: IconName;
}) {
  const { colors } = useTheme();
  const map = {
    accent: [colors.accentSoft, colors.accent],
    value: [colors.valueSoft, colors.value],
    critical: [colors.criticalSoft, colors.critical],
    neutral: [colors.surfaceMuted, colors.textMuted],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Feather name={icon} size={12} color={fg} /> : null}
      <Text variant="eyebrow" style={{ color: fg }} uppercase>
        {label}
      </Text>
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: inset }} />;
}

export function Row({ children, gap = space.sm, style, ...rest }: ViewProps & { gap?: number }) {
  return (
    <View {...rest} style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>
      {children}
    </View>
  );
}

export function Stack({ children, gap = space.sm, style, ...rest }: ViewProps & { gap?: number }) {
  return (
    <View {...rest} style={[{ gap }, style]}>
      {children}
    </View>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Text variant="eyebrow" tone="faint" uppercase style={styles.sectionLabel}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { minHeight: 40, borderRadius: radius.md, paddingHorizontal: space.md },
  buttonPlain: { minHeight: 32, paddingHorizontal: 0, backgroundColor: 'transparent' },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  iconButton: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: space.xs,
    paddingVertical: 3,
  },
  sectionLabel: { marginTop: space.xl, marginBottom: space.xs, marginLeft: space.xxs },
});
