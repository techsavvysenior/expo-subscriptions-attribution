import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ctaLabel, renewalTerms, savingsPercent } from '@/domain/plans';
import { useServices, useSubscription } from '@/state/AppServicesProvider';
import { BrandMark } from '@/ui/BrandMark';
import { NoticeBanner } from '@/ui/components';
import { Button, type IconName, Icon, IconButton, Row, Stack, Text } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

import { PlanOption } from './PlanOption';
import { TrialTimeline } from './TrialTimeline';

const FEATURES: readonly { icon: IconName; title: string; detail: string }[] = [
  { icon: 'grid', title: 'Every routine', detail: 'Walks, reviews and wind-downs, not just the basics.' },
  { icon: 'bar-chart-2', title: 'Streak insights', detail: 'See which days slip and why.' },
  { icon: 'smartphone', title: 'On every device', detail: 'One purchase covers your phone and tablet.' },
];

export function PaywallScreen({ onClose }: { onClose: () => void }) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { subscription, config } = useServices();
  const state = useSubscription();
  const [openedAt] = useState(() => Date.now());

  const plan = state.plans.find((p) => p.id === state.selectedPlanId) ?? null;
  const savings = useMemo(
    () => Object.fromEntries(state.plans.map((p) => [p.id, savingsPercent(p, state.plans)])),
    [state.plans],
  );

  // Close once access is granted, after the success notice has been seen.
  useEffect(() => {
    if (!state.isPro || state.busy) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    const t = setTimeout(onClose, 1400);
    return () => clearTimeout(t);
  }, [state.isPro, state.busy, onClose]);

  useEffect(() => () => subscription.dismissNotice(), [subscription]);

  const busy = state.busy !== null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <LinearGradient
        pointerEvents="none"
        colors={scheme === 'dark' ? ['#0F2C25', colors.background] : ['#DCEFE7', colors.background]}
        style={styles.glow}
      />
      <Row style={[styles.topBar, { paddingTop: insets.top + space.xs }]}>
        <IconButton icon="x" label="Close" onPress={onClose} />
        <View style={styles.flex} />
        <Button
          kind="plain"
          label="Restore"
          loading={state.busy === 'restore'}
          disabled={busy}
          onPress={() => void subscription.restore()}
        />
      </Row>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Stack gap={space.xs} style={styles.hero}>
          <View style={styles.mark}>
            <BrandMark size={52} />
          </View>
          <Text variant="eyebrow" tone="accent" uppercase>
            Cadence Pro
          </Text>
          <Text variant="display" accessibilityRole="header">
            Keep the streak going.
          </Text>
          <Text variant="body" tone="muted">
            Unlock every routine and see what keeps your week on track.
          </Text>
        </Stack>

        <Stack gap={space.md} style={styles.section}>
          {FEATURES.map((f) => (
            <Row key={f.title} gap={space.sm} style={styles.feature}>
              <View style={[styles.featureIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Icon name={f.icon} size={18} tone="accent" />
              </View>
              <View style={styles.flex}>
                <Text variant="headline">{f.title}</Text>
                <Text variant="footnote" tone="muted">
                  {f.detail}
                </Text>
              </View>
            </Row>
          ))}
        </Stack>

        {state.phase === 'loading' && state.plans.length === 0 ? (
          <View style={styles.loading} accessibilityLabel="Loading plans">
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}

        {state.phase === 'error' ? (
          <Stack gap={space.sm} style={styles.section}>
            <NoticeBanner kind="error" title="Plans did not load" message={state.loadError ?? 'Please try again.'} />
            <Button kind="secondary" label="Try again" onPress={() => void subscription.load()} />
          </Stack>
        ) : null}

        {state.plans.length > 0 ? (
          <Stack gap={space.sm} style={styles.section} accessibilityRole="radiogroup" accessibilityLabel="Plans">
            {state.plans.map((p) => (
              <PlanOption
                key={p.id}
                plan={p}
                selected={p.id === state.selectedPlanId}
                savings={savings[p.id] ?? null}
                disabled={busy}
                onSelect={() => subscription.select(p.id)}
              />
            ))}
          </Stack>
        ) : null}

        {plan?.trial ? (
          <View
            style={[styles.section, styles.timeline, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <TrialTimeline plan={plan} startsAt={openedAt} />
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: insets.bottom + space.sm,
            backgroundColor: colors.background,
            borderTopColor: colors.border,
          },
        ]}
      >
        {state.notice ? <NoticeBanner {...state.notice} onDismiss={() => subscription.dismissNotice()} /> : null}
        <Button
          testID="purchase"
          label={state.isPro ? 'You are on Pro' : ctaLabel(plan)}
          icon={state.isPro ? 'check' : undefined}
          loading={state.busy === 'purchase'}
          disabled={!plan || busy || state.isPro}
          onPress={() => void subscription.purchase()}
        />
        {plan ? (
          <Text variant="footnote" tone="faint" align="center" testID="renewal-terms">
            {renewalTerms(plan)}
          </Text>
        ) : null}
        <Row gap={space.lg} style={styles.links}>
          <Button kind="plain" label="Terms of Use" onPress={() => void WebBrowser.openBrowserAsync(config.termsUrl)} />
          <Button
            kind="plain"
            label="Privacy Policy"
            onPress={() => void WebBrowser.openBrowserAsync(config.privacyUrl)}
          />
        </Row>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 320 },
  topBar: { paddingHorizontal: space.lg, paddingBottom: space.xs },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xl, maxWidth: 560, width: '100%', alignSelf: 'center' },
  hero: { marginTop: space.sm },
  mark: { marginBottom: space.sm },
  section: { marginTop: space.xl },
  feature: { alignItems: 'flex-start' },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loading: { paddingVertical: space.xxl, alignItems: 'center' },
  timeline: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md },
  footer: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  links: { justifyContent: 'center' },
});
