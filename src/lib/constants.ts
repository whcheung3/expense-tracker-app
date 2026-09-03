import { Account, User } from './types';

export const CURRENCY = 'CAD';

export const CATEGORY_META: Record<string, { icon: string; color: string; bg: string }> = {
  'Grocery': { icon: 'cart-outline', color: '#16A34A', bg: '#DCFCE7' },
  'Snack': { icon: 'cafe-outline', color: '#D97706', bg: '#FEF3C7' },
  'Lunch': { icon: 'fast-food-outline', color: '#EAB308', bg: '#FEF9C3' },
  'Dinner': { icon: 'restaurant-outline', color: '#EF4444', bg: '#FEE2E2' },
  'Phone': { icon: 'phone-portrait-outline', color: '#9333EA', bg: '#F3E8FF' },
  'Entertainment': { icon: 'film-outline', color: '#EC4899', bg: '#FCE7F3' },
  'Transport': { icon: 'bus-outline', color: '#2563EB', bg: '#DBEAFE' },
  'Gas': { icon: 'flame-outline', color: '#EA580C', bg: '#FFEDD5' },
  'Condo': { icon: 'business-outline', color: '#7C3AED', bg: '#EDE9FE' },
  'Hydro & Water': { icon: 'water-outline', color: '#0284C7', bg: '#E0F2FE' },
  'Car': { icon: 'car-outline', color: '#0D9488', bg: '#CCFBF1' },
  'Home': { icon: 'home-outline', color: '#65A30D', bg: '#ECFCCB' },
  'Bank': { icon: 'cash-outline', color: '#4F46E5', bg: '#EEF2FF' },
  'Travel': { icon: 'airplane-outline', color: '#0891B2', bg: '#CFFAFE' },
  'Clothes': { icon: 'shirt-outline', color: '#F97316', bg: '#FFEDD5' },
  'Electronic': { icon: 'laptop-outline', color: '#475569', bg: '#F1F5F9' },
  'Cosmetics': { icon: 'sparkles-outline', color: '#DB2777', bg: '#FCE7F3' },
  'Membership': { icon: 'card-outline', color: '#64748B', bg: '#F8FAFC' },
  'Other': { icon: 'grid-outline', color: '#64748B', bg: '#F1F5F9' },
};

export type CardThemeKey =
  | 'rbc_avion_vi'
  | 'scotia_passport_vi'
  | 'scotia_momentum_vi'
  | 'amex_marriott'
  | 'chequing'
  | 'scotiacard_debit'
  | 'rbc_debit'
  | 'tangerine_mc'
  | 'rbc_avion_plat'
  | 'rbc_ion_plus'
  | 'cibc_costco'
  | 'rogers_red_mc'
  | 'blank_white';

export interface CardMetadata {
  id: string;
  themeKey: CardThemeKey;
  cardName: string;
  bankName: string;
  owner?: string;
  cardType: 'VISA Infinite' | 'VISA Infinite+' | 'VISA Platinum' | 'VISA' | 'Mastercard' | 'AMEX' | 'Debit' | 'Cash' | 'Credit' | 'Custom' | (string & {});
  tierLabel?: string;
  network: 'visa' | 'mastercard' | 'amex' | 'interac';
  bgGradient: [string, string, string?];
  accentColor: string;
  textColor: string;
  subTextColor: string;
  patternType: 'avion_arcs' | 'scotia_concentric' | 'momentum_waves' | 'marriott_textured' | 'tangerine_minimal' | 'ion_neon' | 'costco_titanium' | 'rogers_red' | 'chequing_frosted';
}

export type CardThemeDefinition = Omit<CardMetadata, 'id' | 'owner'>;

export const CARD_THEMES: Record<CardThemeKey, CardThemeDefinition> = {
  'rbc_avion_vi': {
    themeKey: 'rbc_avion_vi',
    cardName: 'Avion Visa Infinite',
    bankName: 'RBC Royal Bank',
    cardType: 'VISA Infinite',
    network: 'visa',
    bgGradient: ['#0B192C', '#1E3E62', '#001F3F'],
    accentColor: '#F59E0B',
    textColor: '#FFFFFF',
    subTextColor: '#94A3B8',
    patternType: 'avion_arcs',
  },
  'scotia_passport_vi': {
    themeKey: 'scotia_passport_vi',
    cardName: 'Passport Visa Infinite+',
    bankName: 'Scotiabank',
    cardType: 'VISA Infinite+',
    network: 'visa',
    bgGradient: ['#121214', '#1E1E24', '#0A0A0C'],
    accentColor: '#DC2626',
    textColor: '#FFFFFF',
    subTextColor: '#A1A1AA',
    patternType: 'scotia_concentric',
  },
  'scotia_momentum_vi': {
    themeKey: 'scotia_momentum_vi',
    cardName: 'Momentum Visa Infinite+',
    bankName: 'Scotiabank',
    cardType: 'VISA Infinite+',
    network: 'visa',
    bgGradient: ['#181A20', '#252932', '#0F1115'],
    accentColor: '#EF4444',
    textColor: '#FFFFFF',
    subTextColor: '#94A3B8',
    patternType: 'momentum_waves',
  },
  'amex_marriott': {
    themeKey: 'amex_marriott',
    cardName: 'Marriott Bonvoy',
    bankName: 'American Express',
    cardType: 'AMEX',
    network: 'amex',
    bgGradient: ['#2D3543', '#222834', '#181D26'],
    accentColor: '#D4AF37',
    textColor: '#FFFFFF',
    subTextColor: '#94A3B8',
    patternType: 'marriott_textured',
  },
  'scotiacard_debit': {
    themeKey: 'scotiacard_debit',
    cardName: 'ScotiaCard Debit',
    bankName: 'Scotiabank',
    cardType: 'Debit',
    network: 'interac',
    bgGradient: ['#E31837', '#D61827', '#B91C1C'],
    accentColor: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FECDD3',
    patternType: 'scotia_concentric',
  },
  'chequing': {
    themeKey: 'chequing',
    cardName: 'RBC Royal Bank Debit Card',
    bankName: 'RBC Royal Bank',
    cardType: 'Debit',
    network: 'interac',
    bgGradient: ['#024794', '#0A306C', '#061F48'],
    accentColor: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#93C5FD',
    patternType: 'avion_arcs',
  },
  'rbc_debit': {
    themeKey: 'rbc_debit',
    cardName: 'RBC Royal Bank Debit Card',
    bankName: 'RBC Royal Bank',
    cardType: 'Debit',
    network: 'interac',
    bgGradient: ['#024794', '#0A306C', '#061F48'],
    accentColor: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#93C5FD',
    patternType: 'avion_arcs',
  },
  'tangerine_mc': {
    themeKey: 'tangerine_mc',
    cardName: 'Money-Back Mastercard',
    bankName: 'Tangerine',
    cardType: 'Mastercard',
    network: 'mastercard',
    bgGradient: ['#F35C00', '#EA580C', '#C2410C'],
    accentColor: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FED7AA',
    patternType: 'tangerine_minimal',
  },
  'rbc_avion_plat': {
    themeKey: 'rbc_avion_plat',
    cardName: 'Avion Visa Platinum',
    bankName: 'RBC Royal Bank',
    cardType: 'VISA Platinum',
    network: 'visa',
    bgGradient: ['#3A3E45', '#2C3037', '#1F2228'],
    accentColor: '#FBBF24',
    textColor: '#FFFFFF',
    subTextColor: '#94A3B8',
    patternType: 'avion_arcs',
  },
  'rbc_ion_plus': {
    themeKey: 'rbc_ion_plus',
    cardName: 'ION+ Visa',
    bankName: 'RBC Royal Bank',
    cardType: 'VISA',
    network: 'visa',
    bgGradient: ['#E2E6EC', '#CBD3DE', '#9AA6B5'],
    accentColor: '#1E3A8A',
    textColor: '#0F172A',
    subTextColor: '#475569',
    patternType: 'ion_neon',
  },
  'cibc_costco': {
    themeKey: 'cibc_costco',
    cardName: 'Costco Mastercard',
    bankName: 'CIBC Bank',
    cardType: 'Mastercard',
    network: 'mastercard',
    bgGradient: ['#1F242D', '#14181F', '#0D0F14'],
    accentColor: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#94A3B8',
    patternType: 'costco_titanium',
  },
  'rogers_red_mc': {
    themeKey: 'rogers_red_mc',
    cardName: 'Rogers Red Mastercard',
    bankName: 'Rogers Bank',
    cardType: 'Mastercard',
    network: 'mastercard',
    bgGradient: ['#B91C1C', '#991B1B', '#7F1D1D'],
    accentColor: '#FFFFFF',
    textColor: '#FFFFFF',
    subTextColor: '#FECACA',
    patternType: 'rogers_red',
  },
  'blank_white': {
    themeKey: 'blank_white',
    cardName: 'Cash',
    bankName: 'Cash',
    cardType: 'Cash',
    network: 'interac',
    bgGradient: ['#059669', '#047857', '#065F46'],
    accentColor: '#34D399',
    textColor: '#FFFFFF',
    subTextColor: '#A7F3D0',
    patternType: 'chequing_frosted',
  },
};

/**
 * Resolves full visual CardMetadata from a DB Account record.
 * Prioritizes DB columns (`theme_key`, `bank_name`, `card_type`, `network`),
 * with intelligent heuristic fallback if DB columns haven't been populated yet.
 */
export function getCardMetadata(account: Account, user?: User | null): CardMetadata {
  let themeKey = (account.theme_key as CardThemeKey) || null;

  if (!themeKey) {
    const name = (account.name || '').toLowerCase().trim();
    if (name.includes('avion')) {
      if (name.includes('plat') || (user && user.name.toLowerCase().includes('ra'))) {
        themeKey = 'rbc_avion_plat';
      } else {
        themeKey = 'rbc_avion_vi';
      }
    } else if (name.includes('marriott') || name.includes('bonvoy') || name.includes('amex')) {
      themeKey = 'amex_marriott';
    } else if (name.includes('costco') || name.includes('cibc')) {
      themeKey = 'cibc_costco';
    } else if (name.includes('rogers')) {
      themeKey = 'rogers_red_mc';
    } else if (name.includes('passport')) {
      themeKey = 'scotia_passport_vi';
    } else if (name.includes('momentum')) {
      themeKey = 'scotia_momentum_vi';
    } else if (name.includes('ion')) {
      themeKey = 'rbc_ion_plus';
    } else if (name.includes('tangerine') || name.includes('money back') || name.includes('money-back')) {
      themeKey = 'tangerine_mc';
    } else if (name.includes('rbc') && (name.includes('debit') || name.includes('chequing'))) {
      themeKey = 'rbc_debit';
    } else if (name.includes('scotia') && (name.includes('debit') || name.includes('chequing'))) {
      themeKey = 'scotiacard_debit';
    } else if (name.includes('cash')) {
      themeKey = 'blank_white';
    } else if (name.includes('chequing') || name.includes('debit')) {
      themeKey = (user && user.name.toLowerCase().includes('ra')) ? 'rbc_debit' : 'scotiacard_debit';
    } else {
      themeKey = 'blank_white';
    }
  }

  const baseTheme = CARD_THEMES[themeKey] || CARD_THEMES['blank_white'];
  const isCash = (account.name || '').toLowerCase().trim() === 'cash' || (themeKey === 'blank_white' && (account.name || '').toLowerCase().includes('cash'));

  // Format account type for caption (e.g. 'credit' -> 'Credit', 'debit' -> 'Debit')
  const typeCaption = isCash
    ? 'Cash'
    : account.type
      ? account.type.charAt(0).toUpperCase() + account.type.slice(1)
      : (account.card_type || baseTheme.cardType || 'Credit');

  return {
    id: account.id,
    themeKey: themeKey,
    cardName: account.name || baseTheme.cardName,
    bankName: isCash ? 'Cash' : typeCaption,
    owner: user?.name || undefined,
    cardType: isCash ? 'Cash' : (typeCaption as any),
    network: (account.network as any) || baseTheme.network,
    bgGradient: baseTheme.bgGradient,
    accentColor: baseTheme.accentColor,
    textColor: baseTheme.textColor,
    subTextColor: baseTheme.subTextColor,
    patternType: baseTheme.patternType,
  };
}

// Backward-compatibility lookup for existing code using USER_CARDS[cardId]
export const USER_CARDS: Record<string, CardMetadata> = {
  'sam_rbc_avion': { ...CARD_THEMES['rbc_avion_vi'], id: 'sam_rbc_avion', owner: 'Sam' },
  'sam_scotia_passport': { ...CARD_THEMES['scotia_passport_vi'], id: 'sam_scotia_passport', owner: 'Sam' },
  'sam_scotia_momentum': { ...CARD_THEMES['scotia_momentum_vi'], id: 'sam_scotia_momentum', owner: 'Sam' },
  'sam_amex_marriott': { ...CARD_THEMES['amex_marriott'], id: 'sam_amex_marriott', owner: 'Sam' },
  'sam_chequing': { ...CARD_THEMES['scotiacard_debit'], id: 'sam_chequing', owner: 'Sam' },
  'sam_tangerine': { ...CARD_THEMES['tangerine_mc'], id: 'sam_tangerine', owner: 'Sam' },
  'sam_cash': { ...CARD_THEMES['blank_white'], id: 'sam_cash', owner: 'Sam' },
  'rachel_rbc_avion_plat': { ...CARD_THEMES['rbc_avion_plat'], id: 'rachel_rbc_avion_plat', owner: 'Rachel' },
  'rachel_rbc_ion': { ...CARD_THEMES['rbc_ion_plus'], id: 'rachel_rbc_ion', owner: 'Rachel' },
  'rachel_amex_marriott': { ...CARD_THEMES['amex_marriott'], id: 'rachel_amex_marriott', owner: 'Rachel' },
  'rachel_cibc_costco': { ...CARD_THEMES['cibc_costco'], id: 'rachel_cibc_costco', owner: 'Rachel' },
  'rachel_chequing': { ...CARD_THEMES['rbc_debit'], id: 'rachel_chequing', owner: 'Rachel' },
  'rachel_rogers_red': { ...CARD_THEMES['rogers_red_mc'], id: 'rachel_rogers_red', owner: 'Rachel' },
  'rachel_cash': { ...CARD_THEMES['blank_white'], id: 'rachel_cash', owner: 'Rachel' },
};

export const ACCOUNT_META: Record<string, { bank: string; color: string; cardType: string; gradient: [string, string] }> = {
  'Chequing': { bank: 'RBC Royal Bank', color: '#0051A5', cardType: 'Debit', gradient: ['#FFFFFF', '#F1F5F9'] },
  'RBC Royal Bank Debit Card': { bank: 'RBC Royal Bank', color: '#0051A5', cardType: 'Debit', gradient: ['#FFFFFF', '#F1F5F9'] },
  'ScotiaCard Debit': { bank: 'Scotiabank', color: '#E31837', cardType: 'Debit', gradient: ['#E31837', '#B91C1C'] },
  'Avion': { bank: 'RBC Royal Bank', color: '#1E293B', cardType: 'VISA Infinite', gradient: ['#0B192C', '#1E3E62'] },
  'Avion Visa Infinite': { bank: 'RBC Royal Bank', color: '#1E293B', cardType: 'VISA Infinite', gradient: ['#0B192C', '#1E3E62'] },
  'RBC Avion Visa Infinite': { bank: 'RBC Royal Bank', color: '#1E293B', cardType: 'VISA Platinum', gradient: ['#3A3E45', '#1F2228'] },
  'Passport': { bank: 'Scotiabank', color: '#0F172A', cardType: 'VISA Infinite+', gradient: ['#121214', '#1E1E24'] },
  'Passport Visa Infinite+': { bank: 'Scotiabank', color: '#0F172A', cardType: 'VISA Infinite+', gradient: ['#121214', '#1E1E24'] },
  'Momentum': { bank: 'Scotiabank', color: '#DC2626', cardType: 'VISA Infinite+', gradient: ['#181A20', '#252932'] },
  'Momentum Visa Infinite+': { bank: 'Scotiabank', color: '#DC2626', cardType: 'VISA Infinite+', gradient: ['#181A20', '#252932'] },
  'Marriott': { bank: 'American Express', color: '#2D3543', cardType: 'AMEX', gradient: ['#2D3543', '#181D26'] },
  'Marriott Bonvoy': { bank: 'American Express', color: '#2D3543', cardType: 'AMEX', gradient: ['#2D3543', '#181D26'] },
  'Amex Marriott Bonvoy': { bank: 'American Express', color: '#2D3543', cardType: 'AMEX', gradient: ['#2D3543', '#181D26'] },
  'Tangerine': { bank: 'Tangerine', color: '#EA580C', cardType: 'Mastercard', gradient: ['#F35C00', '#C2410C'] },
  'Money-Back Mastercard': { bank: 'Tangerine', color: '#EA580C', cardType: 'Mastercard', gradient: ['#F35C00', '#C2410C'] },
  'ION+': { bank: 'RBC Royal Bank', color: '#1E3A8A', cardType: 'VISA', gradient: ['#CBD3DE', '#9AA6B5'] },
  'ION+ Visa': { bank: 'RBC Royal Bank', color: '#1E3A8A', cardType: 'VISA', gradient: ['#CBD3DE', '#9AA6B5'] },
  'Costco': { bank: 'CIBC Bank', color: '#1E293B', cardType: 'Mastercard', gradient: ['#1E293B', '#0F172A'] },
  'CIBC Costco Mastercard': { bank: 'CIBC Bank', color: '#1E293B', cardType: 'Mastercard', gradient: ['#1E293B', '#0F172A'] },
  'Rogers Red': { bank: 'Rogers Bank', color: '#DC2626', cardType: 'Mastercard', gradient: ['#DC2626', '#7F1D1D'] },
  'Rogers Mastercard': { bank: 'Rogers Bank', color: '#DC2626', cardType: 'Mastercard', gradient: ['#DC2626', '#7F1D1D'] },
  'Cash': { bank: 'Cash & Wallets', color: '#059669', cardType: 'Cash', gradient: ['#047857', '#065F46'] },
};

/**
 * Avatar colours for the two household positions. Both are picked from the tones
 * already in the app (the sidebar logo's amber, the dashboard's blue progress bar)
 * and are legible on the warm-cream background, on white cards, and on the
 * slate-900 selected pills.
 */
export const HOUSEHOLD_AVATAR: Record<'me' | 'partner', { bg: string; text: string; ring: string }> = {
  me: { bg: '#3B82F6', text: '#FFFFFF', ring: 'rgba(255, 255, 255, 0.35)' },
  partner: { bg: '#FBBF24', text: '#0F172A', ring: 'rgba(15, 23, 42, 0.12)' },
};

export const QUICK_FILTERS = [
  'All',
  'Grocery',
  'Lunch',
  'Dinner',
  'Entertainment',
  'Snack',
  'Gas',
  'Transport',
  'Condo',
  'Hydro & Water',
  'Travel',
  'Clothes',
  'Electronic',
  'Cosmetics',
  'Home',
  'Bank',
  'Membership',
  'Other',
];

