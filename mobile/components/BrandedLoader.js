import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Image, StyleSheet, Text, View } from "react-native";

const COLORS = ["#f47721", "#135a75", "#f47721", "#135a75", "#f47721", "#135a75"];

/** Reusable mobile loader. Only the decorative ring rotates; the logo stays still. */
export default function BrandedLoader({ label = "Loading…", compact = false, size }) {
  const ringSize = size || (compact ? 48 : 128);
  const badgeSize = ringSize * 0.34;
  const rotation = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let animation;
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((enabled) => {
      if (mounted) setReduceMotion(Boolean(enabled));
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReduceMotion);
    if (!reduceMotion) {
      animation = Animated.loop(Animated.timing(rotation, {
        toValue: 1,
        duration: 7200,
        useNativeDriver: true,
        isInteraction: false,
      }));
      animation.start();
    } else {
      rotation.stopAnimation();
      rotation.setValue(0);
    }
    return () => {
      mounted = false;
      animation?.stop();
      subscription?.remove?.();
    };
  }, [reduceMotion, rotation]);

  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const segmentWidth = ringSize * 0.29;
  const radius = ringSize * 0.39;
  const segments = COLORS.map((color, index) => {
    const angle = index * 60 - 90;
    const radians = angle * Math.PI / 180;
    return {
      color,
      left: ringSize / 2 + Math.cos(radians) * radius - segmentWidth / 2,
      top: ringSize / 2 + Math.sin(radians) * radius - 3,
      angle: angle + 90,
    };
  });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label || "Loading"}
      style={[styles.wrap, compact ? styles.compactWrap : styles.fullWrap]}
    >
      <View style={{ width: ringSize, height: ringSize, alignItems: "center", justifyContent: "center", position: "relative" }}>
        <Animated.View style={{ position: "absolute", left: 0, top: 0, width: ringSize, height: ringSize, transform: [{ rotate: spin }] }}>
          {segments.map((segment, index) => (
            <View
              key={index}
              style={{
                position: "absolute",
                left: segment.left,
                top: segment.top,
                width: segmentWidth,
                height: 6,
                borderRadius: 4,
                backgroundColor: segment.color,
                transform: [{ rotate: `${segment.angle}deg` }],
              }}
            />
          ))}
        </Animated.View>
        <View style={[styles.logoBadge, { position: "absolute", left: (ringSize - badgeSize) / 2, top: (ringSize - badgeSize) / 2, width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2 }]}>
          <Image source={require("../assets/jss-emblem.png")} style={styles.logo} resizeMode="contain" />
        </View>
      </View>
      {label ? <Text style={[styles.label, compact && styles.compactLabel]}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  fullWrap: { flex: 1, backgroundColor: "#0b1722", gap: 15 },
  compactWrap: { alignSelf: "stretch", paddingVertical: 12, gap: 6 },
  logoBadge: { alignItems: "center", justifyContent: "center", backgroundColor: "#fff", overflow: "hidden", zIndex: 1 },
  logo: { width: "100%", height: "100%" },
  label: { color: "#b8c7d4", fontSize: 12, fontWeight: "700", letterSpacing: 0.2 },
  compactLabel: { fontSize: 10 },
});
