import { type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const APressable = Animated.createAnimatedComponent(Pressable);

/** Basıldığında hafifçe küçülen (yaylı animasyon) dokunulabilir alan */
export function PressableScale({
  children,
  style,
  haptic = false,
  scaleTo = 0.96,
  ...rest
}: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle>; haptic?: boolean; scaleTo?: number }) {
  const scale = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <APressable
      {...rest}
      onPressIn={(e) => {
        scale.value = withSpring(scaleTo, { damping: 15, stiffness: 300 });
        if (haptic) void Haptics.selectionAsync().catch(() => undefined);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, { damping: 12, stiffness: 250 });
        rest.onPressOut?.(e);
      }}
      style={[style, aStyle]}
    >
      {children}
    </APressable>
  );
}
