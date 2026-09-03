/**
 * @expo/vector-icons stand-in.
 *
 * The real icon sets need font loading that jsdom has nothing to do with, and
 * they render private-use-area glyphs that no assertion could sensibly match.
 * Each icon here renders a marked <span> carrying its name, so a test can say
 * "the chevron-up icon is showing" — the meaningful assertion — via
 * `getByTestId('icon-chevron-up')`.
 */
import React from 'react';

interface IconProps {
  name?: string;
  size?: number;
  color?: string;
  testID?: string;
  [key: string]: any;
}

function makeIconSet(family: string) {
  const Icon = ({ name, size, color, testID, style, ...rest }: IconProps) =>
    React.createElement('span', {
      ...rest,
      'data-testid': testID ?? `icon-${name}`,
      'data-icon-family': family,
      'data-icon-name': name,
      'data-icon-size': size,
      'data-icon-color': color,
    });
  Icon.displayName = family;
  Icon.font = {};
  Icon.loadFont = () => Promise.resolve();
  Icon.getImageSource = () => Promise.resolve(null);
  return Icon;
}

export const Ionicons = makeIconSet('Ionicons');
export const MaterialIcons = makeIconSet('MaterialIcons');
export const MaterialCommunityIcons = makeIconSet('MaterialCommunityIcons');
export const FontAwesome = makeIconSet('FontAwesome');
export const FontAwesome5 = makeIconSet('FontAwesome5');
export const FontAwesome6 = makeIconSet('FontAwesome6');
export const Feather = makeIconSet('Feather');
export const AntDesign = makeIconSet('AntDesign');
export const Entypo = makeIconSet('Entypo');
export const Octicons = makeIconSet('Octicons');
export const SimpleLineIcons = makeIconSet('SimpleLineIcons');
export const Fontisto = makeIconSet('Fontisto');
export const Foundation = makeIconSet('Foundation');
export const EvilIcons = makeIconSet('EvilIcons');
export const Zocial = makeIconSet('Zocial');

export const createIconSet = () => makeIconSet('Custom');
export const createIconSetFromFontello = () => makeIconSet('Custom');
export const createIconSetFromIcoMoon = () => makeIconSet('Custom');
