import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';

const lights = [
  ['aqua', 175, 100, '#39F6FF'], ['violet', 400, 175, '#9850FF'],
  ['rose', 325, 400, '#FF559B'], ['peach', 100, 325, '#FFB078'],
];

function Aurora({ turn }) {
  const styles = useStyles();
  return (
    <Animated.View style={[styles.lights, {
      transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
    }]}>
      <Svg width="100%" height="100%" viewBox="0 0 500 500">
        <Defs>
          {lights.map(([id, x, y, color]) => (
            <RadialGradient key={id} id={id} cx={x} cy={y} r={205} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={color} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {lights.map(([id]) => <Rect key={id} width={500} height={500} fill={`url(#${id})`} />)}
      </Svg>
    </Animated.View>
  );
}

// Home keeps this mounted for one continuous online session, including after dismissal.
export default function HelmetConnectedPopup() {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const progress = useRef(new Animated.Value(0)).current;
  const turn = useRef(new Animated.Value(0)).current;
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const glow = Animated.timing(turn, {
      toValue: 1, duration: 3400, easing: Easing.linear, useNativeDriver: true,
    });
    glow.start();
    const animation = Animated.sequence([
      Animated.spring(progress, { toValue: 1, damping: 18, stiffness: 170, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(progress, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => {
      if (finished) setDismissed(true);
    });
    return () => {
      animation.stop();
      glow.stop();
    };
  }, [progress, turn]);

  if (dismissed) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessible
      accessibilityLabel="SafeRide Helmet connected"
      accessibilityLiveRegion="polite"
      style={[styles.card, {
        opacity: progress.interpolate({ inputRange: [0, 0.65], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [240, 0] }) },
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }) },
        ],
      }]}
    >
      <View style={styles.rim}>
        <Aurora turn={turn} />
        <View style={styles.panel}>
          <View style={styles.icon}>
            <MaterialIcons name="sports-motorsports" size={52} color={colors.primary} />
            <View style={styles.check}>
              <MaterialIcons name="check" size={16} color="#fff" />
            </View>
          </View>
          <Text style={styles.title}>SafeRide Helmet</Text>
          <Text style={styles.status}>Connected</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  card: {
    position: 'absolute', bottom: 16, alignSelf: 'center', width: '92%', maxWidth: 400,
    backgroundColor: '#6085FF', borderRadius: 44, ...shadow,
    shadowColor: '#735AFF', shadowOpacity: 0.36, shadowRadius: 16, elevation: 10,
  },
  rim: { overflow: 'hidden', borderRadius: 44, borderCurve: 'continuous', padding: 4 },
  lights: {
    position: 'absolute', width: 500, height: 500, left: '50%', top: '50%',
    marginLeft: -250, marginTop: -250,
  },
  panel: {
    alignItems: 'center', backgroundColor: theme.dark ? theme.colors.surfaceLowest : 'rgba(255,255,255,0.93)', borderRadius: 40,
    borderCurve: 'continuous', paddingVertical: 20,
  },
  icon: {
    width: 78, height: 78, borderRadius: 39, backgroundColor: theme.colors.surfaceContainer,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  check: {
    position: 'absolute', bottom: 0, right: 0, backgroundColor: '#087C59',
    width: 27, height: 27, borderRadius: 14, borderWidth: 3, borderColor: theme.colors.surfaceLowest,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontFamily: fonts.manropeBold, fontSize: 20, color: theme.colors.primary },
  status: { fontFamily: fonts.manropeSemi, fontSize: 15, marginTop: 3, color: theme.dark ? theme.colors.success : '#087C59' },
}));
