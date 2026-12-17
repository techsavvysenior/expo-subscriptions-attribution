import { Pressable, StyleSheet, View } from 'react-native';

import { billingSuffix, type Plan, planSubtitle, weeklyPriceLabel } from '@/domain/plans';
import { Badge, Row, Text } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

export function PlanOption({
  plan,
  selected,
  savings,
  disabled,
  onSelect,
}: {
  plan: Plan;
  selected: boolean;
  savings: number | null;
  disabled?: boolean;
  onSelect: () => void;
}) {
  const { colors } = useTheme();
  const weekly = plan.billingPeriod && plan.billingPeriod.unit !== 'week' ? weeklyPriceLabel(plan) : null;
  const suffix = billingSuffix(plan);
  const a11y = [plan.title, `${plan.priceLabel}${suffix === 'once' ? ' one time' : ''}`, planSubtitle(plan)];
  if (savings) a11y.push(`save ${savings} percent`);

  return (
    <Pressable
      testID={`plan-${plan.id}`}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={a11y.join(', ')}
      disabled={disabled}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          borderColor: selected ? colors.accent : colors.border,
        },
        pressed && !selected && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={[styles.radio, { borderColor: selected ? colors.accent : colors.textFaint }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: colors.accent }]} /> : null}
      </View>
      <View style={styles.body}>
        <Row gap={space.xs}>
          <Text variant="headline">{plan.title}</Text>
          {savings ? <Badge label={`Save ${savings}%`} tone="value" /> : null}
        </Row>
        <Text variant="footnote" tone="muted">
          {planSubtitle(plan)}
        </Text>
      </View>
      <View style={styles.price}>
        <Text variant="headline">
          {plan.priceLabel}
          <Text variant="footnote" tone="muted">
            {suffix === 'once' ? '' : ` ${suffix}`}
          </Text>
        </Text>
        {weekly ? (
          <Text variant="footnote" tone="faint">
            {weekly}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
    paddingVertical: space.md - 2,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  body: { flex: 1, gap: 2 },
  price: { alignItems: 'flex-end', gap: 2 },
});
