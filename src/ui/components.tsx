import Feather from '@expo/vector-icons/Feather';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type IconName, Icon, Row, Text } from './primitives';
import { radius, space, useTheme } from './theme';

export function NoticeBanner({
  kind,
  title,
  message,
  onDismiss,
}: {
  kind: 'success' | 'info' | 'error';
  title: string;
  message: string;
  onDismiss?: () => void;
}) {
  const { colors } = useTheme();
  const palette = {
    success: { bg: colors.accentSoft, fg: colors.accent, icon: 'check-circle' as const },
    info: { bg: colors.valueSoft, fg: colors.value, icon: 'clock' as const },
    error: { bg: colors.criticalSoft, fg: colors.critical, icon: 'alert-circle' as const },
  }[kind];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: palette.bg }]}
    >
      <Feather name={palette.icon} size={18} color={palette.fg} style={styles.noticeIcon} />
      <View style={styles.flex}>
        <Text variant="headline" style={{ color: palette.fg }}>
          {title}
        </Text>
        <Text variant="footnote" tone="muted">
          {message}
        </Text>
      </View>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDismiss} hitSlop={10}>
          <Feather name="x" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ListGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View>
  );
}

export function ListRow({
  icon,
  title,
  detail,
  value,
  onPress,
  destructive,
  accessory = onPress ? 'chevron' : 'none',
  last,
  testID,
}: {
  icon?: IconName;
  title: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  accessory?: 'chevron' | 'external' | 'none';
  last?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const content = (
    <Row gap={space.sm} style={styles.row}>
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: colors.surfaceMuted }]}>
          <Icon name={icon} size={16} tone={destructive ? 'critical' : 'muted'} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Text variant="body" tone={destructive ? 'critical' : 'default'}>
          {title}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="faint">
            {detail}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="callout" tone="faint">
          {value}
        </Text>
      ) : null}
      {accessory === 'chevron' ? <Icon name="chevron-right" size={18} tone="faint" /> : null}
      {accessory === 'external' ? <Icon name="arrow-up-right" size={16} tone="faint" /> : null}
    </Row>
  );
  const border = last ? null : (
    <View style={[styles.rowBorder, { backgroundColor: colors.border, marginLeft: icon ? 60 : space.md }]} />
  );
  if (!onPress) {
    return (
      <View testID={testID}>
        {content}
        {border}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => pressed && { backgroundColor: colors.surfaceMuted }}
    >
      {content}
      {border}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.segmented, { backgroundColor: colors.surfaceMuted }]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && [styles.segmentSelected, { backgroundColor: colors.surface }]]}
          >
            <Text
              variant="footnote"
              tone={selected ? 'default' : 'muted'}
              style={{ fontWeight: selected ? '600' : '400' }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    borderRadius: radius.md,
    padding: space.md,
  },
  noticeIcon: { marginTop: 2 },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 52 },
  rowIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  rowBorder: { height: StyleSheet.hairlineWidth },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 34, borderRadius: radius.sm - 1 },
  segmentSelected: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
});
