import React, { useState, useCallback } from 'react';
import { View, Pressable, Platform, StyleProp, ViewStyle, Insets } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PRESSABLE_CLASS, PRESSED_SCALE, PRESSED_FLAT } from '../lib/motion';

type AppPressableProps = {
  style?: StyleProp<ViewStyle>;
  className?: string;
  /** Set false on large surfaces (cards, list rows) where a scale nudge looks wrong. */
  scaleOnPress?: boolean;
  onPress?: (e?: any) => void;
  onPressIn?: (e?: any) => void;
  onPressOut?: (e?: any) => void;
  disabled?: boolean;
  /** Optional haptic feedback style on native iOS/Android */
  haptic?: boolean | 'light' | 'medium' | 'selection';
  hitSlop?: Insets | number;
  children?: React.ReactNode;
  [key: string]: any;
};

/**
 * Drop-in replacement for TouchableOpacity that eases into the pressed state
 * instead of hard-cutting opacity. Uses Pressable on native iOS/Android for native touch
 * interaction and a View with standard web handlers on Web.
 */
export function AppPressable({
  style,
  className,
  scaleOnPress = true,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  haptic = false,
  hitSlop,
  children,
  ...rest
}: AppPressableProps) {
  const [isPressed, setIsPressed] = useState(false);

  const handlePressIn = useCallback((e?: any) => {
    if (disabled) return;
    setIsPressed(true);
    if (Platform.OS !== 'web' && haptic) {
      try {
        if (haptic === 'selection') {
          Haptics.selectionAsync();
        } else if (haptic === 'medium') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } catch {}
    }
    onPressIn?.(e);
  }, [disabled, haptic, onPressIn]);

  const handlePressOut = useCallback((e?: any) => {
    setIsPressed(false);
    onPressOut?.(e);
  }, [onPressOut]);

  const handlePress = useCallback((e?: any) => {
    if (disabled) return;
    onPress?.(e);
  }, [disabled, onPress]);

  const pressedStyle = isPressed ? (scaleOnPress ? PRESSED_SCALE : PRESSED_FLAT) : undefined;

  if (Platform.OS !== 'web') {
    return (
      <Pressable
        {...rest}
        disabled={disabled}
        hitSlop={hitSlop}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        className={className ? `${className} ${PRESSABLE_CLASS}` : PRESSABLE_CLASS}
        style={({ pressed }) => [
          style,
          (pressed || isPressed) ? (scaleOnPress ? PRESSED_SCALE : PRESSED_FLAT) : undefined,
          disabled ? { opacity: 0.5 } : undefined,
        ]}
        accessibilityRole="button"
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View
      {...rest}
      className={className ? `${className} ${PRESSABLE_CLASS}` : PRESSABLE_CLASS}
      style={[style, pressedStyle, disabled ? { opacity: 0.5 } : undefined]}
      // @ts-ignore - web-only props
      onClick={handlePress}
      onMouseDown={handlePressIn}
      onMouseUp={handlePressOut}
      onMouseLeave={handlePressOut}
      role="button"
      tabIndex={disabled ? -1 : 0}
    >
      {children}
    </View>
  );
}
