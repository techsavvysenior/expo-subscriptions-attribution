import { StyleSheet, View } from 'react-native';

import type { Plan } from '@/domain/plans';
import { periodInDays } from '@/domain/period';
import { type IconName, Icon, Text } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

interface Step {
  icon: IconName;
  title: string;
  detail: string;
}

/**
 * The trial explained as dates, not fine print. Stores bill at the end of the
 * trial and need the cancellation at least 24 hours before renewal, so the
 * last safe day is shown as its own step.
 */
export function trialSteps(plan: Plan, startsAt: number, locale = 'en-US', timeZone?: string): Step[] | null {
  if (!plan.trial) return null;
  const days = periodInDays(plan.trial);
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone });
  const at = (d: number) => fmt.format(startsAt + d * 86_400_000);
  return [
    { icon: 'unlock', title: 'Today', detail: 'Every routine unlocks. No charge today.' },
    { icon: 'bell', title: at(days - 1), detail: 'Last day to cancel if Cadence is not for you.' },
    { icon: 'credit-card', title: at(days), detail: `Your plan starts at ${plan.priceLabel}.` },
  ];
}

export function TrialTimeline({ plan, startsAt }: { plan: Plan; startsAt: number }) {
  const { colors } = useTheme();
  const steps = trialSteps(plan, startsAt);
  if (!steps) return null;
  return (
    <View accessibilityLabel="How your free trial works" style={styles.wrap}>
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <View key={step.title} style={styles.step}>
            <View style={styles.rail}>
              <View style={[styles.node, { backgroundColor: i === 0 ? colors.accent : colors.surfaceMuted }]}>
                <Icon name={step.icon} size={14} tone={i === 0 ? 'onAccent' : 'muted'} />
              </View>
              {!last ? <View style={[styles.line, { backgroundColor: colors.border }]} /> : null}
            </View>
            <View style={[styles.copy, !last && styles.copyGap]}>
              <Text variant="headline">{step.title}</Text>
              <Text variant="footnote" tone="muted">
                {step.detail}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: space.xs },
  step: { flexDirection: 'row', gap: space.sm },
  rail: { alignItems: 'center', width: 28 },
  node: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, marginVertical: 4, borderRadius: 1 },
  copy: { flex: 1, paddingTop: 3 },
  copyGap: { paddingBottom: space.md },
});
