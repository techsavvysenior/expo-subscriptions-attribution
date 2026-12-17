import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useServices } from '@/state/AppServicesProvider';
import { Button, type IconName, Icon, Row, Stack, Text } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

const POINTS: readonly { icon: IconName; text: string }[] = [
  {
    icon: 'bar-chart',
    text: 'We learn which of our ads brought you here, so we stop paying for the ones that do not work.',
  },
  { icon: 'eye-off', text: 'Your routines, notes and streaks never leave the app for advertising.' },
  { icon: 'sliders', text: 'Cadence works the same either way, and you can change this in Settings at any time.' },
];

/**
 * Shown right before the system App Tracking Transparency alert.
 *
 * Apple's Human Interface Guidelines allow a screen like this with one action
 * only, the one that shows the system alert, titled with a word like
 * "Continue" and never "Allow". The real choice happens in the system alert.
 */
export function PrivacyPromptScreen({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { attribution } = useServices();
  const [asking, setAsking] = useState(false);

  async function next() {
    setAsking(true);
    try {
      await attribution.requestTracking();
    } finally {
      setAsking(false);
      onDone();
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.mark, { backgroundColor: colors.accentSoft }]}>
          <Icon name="shield" size={28} tone="accent" />
        </View>
        <Stack gap={space.xs}>
          <Text variant="title" accessibilityRole="header">
            A quick question about ads
          </Text>
          <Text variant="body" tone="muted">
            Next, iOS will ask whether Cadence may track activity across other companies&apos; apps and websites. Here
            is what that means for you.
          </Text>
        </Stack>
        <Stack gap={space.md} style={styles.points}>
          {POINTS.map((p) => (
            <Row key={p.icon} gap={space.sm} style={styles.point}>
              <Icon name={p.icon} size={18} tone="accent" />
              <Text variant="callout" style={styles.flex}>
                {p.text}
              </Text>
            </Row>
          ))}
        </Stack>
      </ScrollView>
      <Stack gap={space.xs} style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button testID="att-continue" label="Continue" loading={asking} onPress={() => void next()} />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: {
    padding: space.xl,
    paddingTop: space.xxxl,
    gap: space.xl,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  mark: { width: 64, height: 64, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center' },
  points: { marginTop: space.xs },
  point: { alignItems: 'flex-start' },
  footer: { paddingHorizontal: space.xl, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
