/**
 * Shared press feedback.
 *
 * TouchableOpacity defaults to activeOpacity 0.2, so every tap flashed a control
 * down to 20% opacity — a hard jump that also fought whatever transition the
 * element's own classes defined. Controls use AppPressable instead.
 *
 * The easing itself lives in global.css under `.app-pressable`, because
 * react-native-web drops the transition-* style keys when they are passed inline.
 * AppPressable tags every control with that class; only the pressed state below
 * is applied inline, using style keys react-native-web does support.
 */
export const PRESSABLE_CLASS = 'app-pressable';

/** Small nudge inward — reads as a press without moving the layout. */
export const PRESSED_SCALE = { transform: [{ scale: 0.975 }], opacity: 0.92 } as const;

/** For large surfaces (cards, rows) where a scale nudge looks wrong. */
export const PRESSED_FLAT = { opacity: 0.9 } as const;
