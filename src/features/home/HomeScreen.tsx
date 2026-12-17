import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { summarize } from '@/domain/entitlement';
import { periodInDays } from '@/domain/period';
import { useNow } from '@/lib/useNow';
import { useServices, useSubscription } from '@/state/AppServicesProvider';
import { Badge, Button, Card, Icon, IconButton, Row, SectionLabel, Stack, Text } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

import { type Routine, ROUTINES } from './routines';

export interface HomeScreenProps {
  onOpenPaywall: () => void;
  onOpenSettings: () => void;
  onOpenPrivacyPrompt: () => void;
  now?: number;
}

export function HomeScreen({ onOpenPaywall, onOpenSettings, onOpenPrivacyPrompt, now: fixedNow }: HomeScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(fixedNow);
  const { attribution } = useServices();
  const state = useSubscription();
  const [done, setDone] = useState<ReadonlySet<string>>(new Set(['morning']));

  const available = ROUTINES.filter((r) => state.isPro || !r.pro);
  const completed = available.filter((r) => done.has(r.id)).length;
  const progress = available.length ? completed / available.length : 0;
  const trialPlan = state.plans.find((p) => p.trial);

  function toggle(routine: Routine) {
    if (routine.pro && !state.isPro) {
      onOpenPaywall();
      return;
    }
    const finishing = !done.has(routine.id);
    setDone((prev) => {
      const next = new Set(prev);
      if (finishing) next.add(routine.id);
      else next.delete(routine.id);
      return next;
    });
    // Finishing a routine is the moment the app has earned a question.
    if (finishing && attribution.explainerDecision({ atValueMoment: true, inPurchaseFlow: false }).show) {
      setTimeout(onOpenPrivacyPrompt, 600);
    }
  }

  const dateLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(now);
  const summary = summarize(state.entitlement, { now });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl },
      ]}
    >
      <Row style={styles.header}>
        <View style={styles.flex}>
          <Text variant="eyebrow" tone="faint" uppercase>
            {dateLabel}
          </Text>
          <Text variant="display" accessibilityRole="header">
            Today
          </Text>
        </View>
        <IconButton icon="settings" label="Settings" onPress={onOpenSettings} />
      </Row>

      <Card style={styles.progressCard}>
        <Row>
          <View style={styles.flex}>
            <Text variant="headline">
              {completed} of {available.length} done
            </Text>
            <Text variant="footnote" tone="muted">
              {completed === available.length ? 'Full house. See you tomorrow.' : 'Small steps count. Keep going.'}
            </Text>
          </View>
          <Text variant="title" tone="accent">
            {Math.round(progress * 100)}%
          </Text>
        </Row>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: available.length, now: completed }}
          style={[styles.track, { backgroundColor: colors.surfaceMuted }]}
        >
          <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.accent }]} />
        </View>
      </Card>

      {state.isPro ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${summary.title}. ${summary.detail}`}
          onPress={onOpenSettings}
        >
          <Row style={[styles.proStrip, { backgroundColor: colors.accentSoft }]}>
            <Icon name="award" size={18} tone="accent" />
            <Text variant="callout" style={styles.flex}>
              <Text variant="callout" style={{ fontWeight: '600' }}>
                {summary.title}.{' '}
              </Text>
              {summary.detail}
            </Text>
            <Icon name="chevron-right" size={18} tone="faint" />
          </Row>
        </Pressable>
      ) : (
        <Card style={styles.upsell}>
          <Stack gap={space.xxs} style={styles.flex}>
            <Text variant="headline">Unlock every routine</Text>
            <Text variant="footnote" tone="muted">
              {trialPlan?.trial
                ? `Try Pro free for ${periodInDays(trialPlan.trial)} days. Cancel anytime.`
                : 'Walks, weekly reviews and wind-downs with Pro.'}
            </Text>
          </Stack>
          <Button testID="see-plans" size="small" label="See plans" onPress={onOpenPaywall} />
        </Card>
      )}

      <SectionLabel>Routines</SectionLabel>
      <Stack gap={space.xs}>
        {ROUTINES.map((routine) => {
          const locked = routine.pro && !state.isPro;
          const isDone = done.has(routine.id);
          return (
            <Pressable
              key={routine.id}
              testID={`routine-${routine.id}`}
              accessibilityRole={locked ? 'button' : 'checkbox'}
              accessibilityState={locked ? undefined : { checked: isDone }}
              accessibilityLabel={`${routine.title}, ${routine.minutes} minutes${locked ? ', requires Pro' : ''}`}
              onPress={() => toggle(routine)}
              style={({ pressed }) => [
                styles.routine,
                { backgroundColor: pressed ? colors.surfaceMuted : colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={[styles.routineIcon, { backgroundColor: isDone ? colors.accentSoft : colors.surfaceMuted }]}>
                <Icon name={routine.icon} size={20} tone={isDone ? 'accent' : locked ? 'faint' : 'muted'} />
              </View>
              <View style={styles.flex}>
                <Text variant="headline" tone={locked ? 'muted' : 'default'}>
                  {routine.title}
                </Text>
                <Text variant="footnote" tone="faint">
                  {routine.summary} · {routine.minutes} min
                </Text>
              </View>
              {locked ? (
                <Badge label="Pro" icon="lock" tone="neutral" />
              ) : (
                <View
                  style={[
                    styles.check,
                    isDone
                      ? { backgroundColor: colors.accent, borderColor: colors.accent }
                      : { borderColor: colors.border },
                  ]}
                >
                  {isDone ? <Icon name="check" size={16} tone="onAccent" /> : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </Stack>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: space.lg, gap: space.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
  header: { alignItems: 'flex-end', marginBottom: space.xs },
  progressCard: { gap: space.sm },
  track: { height: 8, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  proStrip: { borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  upsell: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  routine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.sm,
    paddingRight: space.md,
  },
  routineIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
