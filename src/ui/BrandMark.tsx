import { StyleSheet, View } from 'react-native';

import { radius, useTheme } from './theme';

const HEIGHTS = [0.3, 0.48, 0.66, 0.42];

/** The Cadence mark, drawn with views so it stays crisp at any size. */
export function BrandMark({ size = 52 }: { size?: number }) {
  const { colors } = useTheme();
  const bar = size * 0.11;
  return (
    <View
      accessible={false}
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: size * 0.28,
          backgroundColor: colors.accent,
          gap: size * 0.05,
          paddingBottom: size * 0.2,
        },
      ]}
    >
      {HEIGHTS.map((h, i) => (
        <View
          key={i}
          style={{ width: bar, height: size * h * 0.9, borderRadius: radius.pill, backgroundColor: colors.onAccent }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
});
