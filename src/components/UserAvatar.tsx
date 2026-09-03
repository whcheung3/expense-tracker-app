import React from 'react';
import { View, Text } from 'react-native';
import { HOUSEHOLD_AVATAR } from '../lib/constants';

interface UserAvatarProps {
  name: string;
  /** Household position, which picks the colour. See HOUSEHOLD_AVATAR. */
  variant: 'me' | 'partner';
  size?: number;
}

/** Circular initial badge, coloured by household position so a user keeps the
 *  same colour on every screen. */
export function UserAvatar({ name, variant, size = 24 }: UserAvatarProps) {
  const palette = HOUSEHOLD_AVATAR[variant];

  return (
    <View
      className="rounded-full items-center justify-center overflow-hidden"
      style={{
        width: size,
        height: size,
        backgroundColor: palette.bg,
        borderWidth: 1,
        borderColor: palette.ring,
      }}
    >
      <Text
        className="font-black text-center select-none"
        style={{
          color: palette.text,
          fontSize: Math.round(size * 0.46),
          lineHeight: size,
          textAlign: 'center',
          includeFontPadding: false,
          marginTop: -0.5,
        } as any}
      >
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}
