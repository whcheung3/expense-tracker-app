import React from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect, Defs, LinearGradient, Stop } from 'react-native-svg';

interface TabulateLogoProps {
  size?: number;
}

/**
 * Tabulate Official Brand Logo
 * Concept: The Intersecting Sheet Tabs (Variation 3-A)
 * Metaphor: Google Sheets / Excel Active Sheet Tab with Layered Column Stem forming "T"
 */
export function TabulateLogo({ size = 36 }: TabulateLogoProps) {
  return (
    <View
      className="items-center justify-center rounded-2xl shadow-xs overflow-hidden"
      style={{ width: size, height: size, backgroundColor: '#090D16' }}
    >
      <Svg width={size * 0.78} height={size * 0.78} viewBox="0 0 32 32" fill="none">
        <Defs>
          <LinearGradient id="topTabGrad" x1="4" y1="4" x2="28" y2="12" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.8" stopColor="#F1F5F9" />
            <Stop offset="1" stopColor="#E2E8F0" />
          </LinearGradient>
          <LinearGradient id="stemTabGrad" x1="12" y1="12" x2="20" y2="28" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#E2E8F0" />
            <Stop offset="1" stopColor="#CBD5E1" />
          </LinearGradient>
        </Defs>

        {/* 1. Top Horizontal Sheet Tab with classic Google Sheet folder-tab shoulders */}
        <Path
          d="M 4 11 C 4 7.2 6.5 5 10 5 L 22 5 C 25.5 5 28 7.2 28 11 L 28 12.5 L 4 12.5 Z"
          fill="url(#topTabGrad)"
        />

        {/* 2. Micro Green Active Tab Accent Line */}
        <Rect x="7.5" y="7.5" width="17" height="1.6" rx="0.8" fill="#10B981" />

        {/* 3. Vertical Column Tab (Sliding down from behind with clean shadow) */}
        <Path
          d="M 12.5 13.8 L 19.5 13.8 L 19.5 24.5 C 19.5 26.5 18 28 16 28 C 14 28 12.5 26.5 12.5 24.5 Z"
          fill="url(#stemTabGrad)"
        />

        {/* 4. Tab Intersection Negative Space Shadow Line */}
        <Rect x="12" y="12.5" width="8" height="1.2" fill="#090D16" fillOpacity="0.4" />
      </Svg>
    </View>
  );
}
