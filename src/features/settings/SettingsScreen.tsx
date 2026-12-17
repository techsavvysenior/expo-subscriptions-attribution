import Constants from 'expo-constants';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { settingsCopy, type TrackingStatus } from '@/domain/consent';
import { summarize, type Tone } from '@/domain/entitlement';
import type { DemoScenario } from '@/services/purchases/demo';
import { useNow } from '@/lib/useNow';
import { useAttribution, useServices, useSubscription } from '@/state/AppServicesProvider';
import { ListGroup, ListRow, NoticeBanner, Segmented } from '@/ui/components';
import { Badge, Button, Card, IconButton, Row, SectionLabel, Stack, Text } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

const TRACKING_LABEL: Record<TrackingStatus, string> = {
  authorized: 'Allowed',
  denied: 'Off',
  restricted: 'Restricted',
  'not-determined': 'Not asked',
  unavailable: 'Not used',
};

const SCENARIOS: readonly { value: DemoScenario; label: string }[] = [
  { value: 'success', label: 'Succeeds' },
  { value: 'cancel', label: 'Cancels' },
  { value: 'fail', label: 'Fails' },
  { value: 'pending', label: 'Ask to Buy' },
];

const BADGE_TONE: Record<Tone, 'accent' | 'value' | 'critical' | 'neutral'> = {
  positive: 'accent',
  attention: 'value',
  critical: 'critical',
  neutral: 'neutral',
};

export interface SettingsScreenProps {
  onClose: () => void;
  onOpenPaywall: () => void;
  onOpenPrivacyPrompt: () => void;
  now?: number;
}

export function SettingsScreen({ onClose, onOpenPaywall, onOpenPrivacyPrompt, now: fixedNow }: SettingsScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const now = useNow(fixedNow);
  const { subscription, attribution, demo, config, purchases } = useServices();
  const state = useSubscription();
  const { tracking, records } = useAttribution();
  const [scenario, setScenario] = useState<DemoScenario>(demo?.getScenario() ?? 'success');

  const summary = summarize(state.entitlement, { now });
  const snapshot = state.entitlement.snapshot;

  function primaryAction() {
    switch (summary.action) {
      case 'upgrade':
        return onOpenPaywall();
      case 'resubscribe':
        // Renewal can only be turned back on from the store's own screen.
        return state.entitlement.status === 'cancelled' ? void subscription.manage() : onOpenPaywall();
      case 'manage':
      case 'fix_payment':
        return void subscription.manage();
    }
  }

  const actionLabel = {
    upgrade: 'See plans',
    resubscribe: state.entitlement.status === 'cancelled' ? 'Turn renewal back on' : 'Resubscribe',
    manage: 'Manage subscription',
    fix_payment: 'Update payment method',
  }[summary.action];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Row style={[styles.topBar, { paddingTop: insets.top + space.xs }]}>
        <Text variant="headline" style={styles.flex} accessibilityRole="header">
          Settings
        </Text>
        <IconButton icon="x" label="Close" onPress={onClose} />
      </Row>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
        <Card testID="subscription-card" style={styles.statusCard}>
          <Row>
            <Text variant="title" style={styles.flex}>
              {summary.title}
            </Text>
            {snapshot?.isSandbox ? <Badge label="Sandbox" tone="neutral" /> : null}
            {summary.tone === 'critical' || summary.tone === 'attention' ? (
              <Badge
                label={summary.tone === 'critical' ? 'Action needed' : 'Renewal off'}
                tone={BADGE_TONE[summary.tone]}
              />
            ) : null}
          </Row>
          <Text variant="callout" tone="muted">
            {summary.detail}
          </Text>
          <Button
            testID="subscription-action"
            kind={summary.action === 'manage' ? 'secondary' : 'primary'}
            size="small"
            label={actionLabel}
            onPress={primaryAction}
          />
        </Card>

        {state.notice ? (
          <View style={styles.notice}>
            <NoticeBanner {...state.notice} onDismiss={() => subscription.dismissNotice()} />
          </View>
        ) : null}

        <SectionLabel>Purchases</SectionLabel>
        <ListGroup>
          <ListRow
            testID="restore"
            icon="refresh-cw"
            title={state.busy === 'restore' ? 'Restoring…' : 'Restore purchases'}
            detail="Bring back Pro after reinstalling or on a new device"
            onPress={state.busy ? undefined : () => void subscription.restore()}
          />
          <ListRow
            icon="credit-card"
            title="Manage subscription"
            detail={config.revenueCatApiKey ? 'Opens your store account' : 'Turns renewal off in the demo store'}
            accessory="external"
            onPress={() => void subscription.manage()}
            last
          />
        </ListGroup>

        <SectionLabel>Privacy</SectionLabel>
        <ListGroup>
          <ListRow
            testID="tracking-row"
            icon="shield"
            title="Ad measurement"
            detail={settingsCopy(tracking)}
            value={TRACKING_LABEL[tracking]}
            onPress={
              tracking === 'not-determined'
                ? onOpenPrivacyPrompt
                : tracking === 'unavailable'
                  ? undefined
                  : () => void attribution.openSettings()
            }
            last
          />
        </ListGroup>

        <SectionLabel>Measurement</SectionLabel>
        <ListGroup>
          <ListRow
            icon="send"
            title="Purchase events"
            detail={
              config.purchaseEventsChannel === 'server'
                ? 'Sent to Meta by the server, so trial conversions and renewals are counted too'
                : 'Logged to Meta from this device'
            }
            value={config.purchaseEventsChannel === 'server' ? 'Server' : 'Device'}
            last={records.length === 0}
          />
          {records.map((r, i) => (
            <ListRow
              key={`${r.eventId}-${r.at}`}
              icon={r.sent ? 'check' : 'copy'}
              title={`${r.name} · ${r.value.toFixed(2)} ${r.currency}`}
              detail={r.sent ? r.eventId : `${r.eventId} (duplicate, not sent again)`}
              last={i === records.length - 1}
            />
          ))}
        </ListGroup>

        {demo ? (
          <>
            <SectionLabel>Demo store</SectionLabel>
            <Card>
              <Stack gap={space.sm}>
                <Text variant="footnote" tone="muted">
                  No store keys are set, so purchases run against an in-memory store. Pick what the next purchase does.
                </Text>
                <Segmented
                  label="Next purchase"
                  options={SCENARIOS}
                  value={scenario}
                  onChange={(next) => {
                    demo.setScenario(next);
                    setScenario(next);
                  }}
                />
                <Row gap={space.xs} style={styles.wrap}>
                  <Button
                    size="small"
                    kind="secondary"
                    label="Approve Ask to Buy"
                    onPress={() => demo.approvePending()}
                  />
                  <Button
                    size="small"
                    kind="secondary"
                    label="Billing issue"
                    disabled={!snapshot?.isActive}
                    onPress={() => snapshot && demo.pushSnapshot({ ...snapshot, billingIssueAt: Date.now() })}
                  />
                  <Button
                    size="small"
                    kind="secondary"
                    label="Refund"
                    disabled={!snapshot?.isActive}
                    onPress={() => snapshot && demo.pushSnapshot({ ...snapshot, refundedAt: Date.now() })}
                  />
                  <Button size="small" kind="secondary" label="Reset" onPress={() => demo.pushSnapshot(null)} />
                </Row>
              </Stack>
            </Card>
          </>
        ) : null}

        <Text variant="footnote" tone="faint" align="center" style={styles.version}>
          Cadence {Constants.expoConfig?.version ?? ''} · {purchases.kind === 'demo' ? 'Demo store' : 'RevenueCat'}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  topBar: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  content: { paddingHorizontal: space.lg, maxWidth: 640, width: '100%', alignSelf: 'center' },
  statusCard: { gap: space.sm },
  notice: { marginTop: space.md },
  wrap: { flexWrap: 'wrap' },
  version: { marginTop: space.xl },
});
