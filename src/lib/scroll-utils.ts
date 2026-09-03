import { Platform } from 'react-native';
import type { RefObject } from 'react';
import type { ScrollView } from 'react-native';

/**
 * Scrolls a ScrollView to the top, handling both native and web platforms.
 */
export function scrollToTop(ref?: RefObject<ScrollView | null> | { current: ScrollView | null } | null) {
  ref?.current?.scrollTo({ y: 0, animated: false });
  if (Platform.OS === 'web') {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }
}
