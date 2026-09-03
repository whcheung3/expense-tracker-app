/**
 * The card face is almost entirely vector art, so the only things worth
 * asserting are the ones a refactor of the SVG cannot silently break: which of
 * the three faces (standard / AMEX / cash) got picked for a theme, the brand
 * wordmarks that branch on `themeKey`, and the cardholder name. The artwork
 * itself is deliberately not snapshotted.
 */
import React from 'react';
import { render, screen } from '@harness/test-utils';
import { CreditCardMockup } from '@/components/CreditCardMockup';
import { getCardMetadata, CARD_THEMES, type CardMetadata } from '@/lib/constants';
import {
  ACCOUNT_RACHEL_AVION,
  ACCOUNT_RACHEL_CASH,
  ACCOUNT_RACHEL_CHEQUING,
  ACCOUNT_SAM_AVION,
  ACCOUNT_SAM_CASH,
  ACCOUNT_SAM_CHEQUING,
  ACCOUNT_SAM_PASSPORT,
  ACCOUNT_SAM_TANGERINE,
  USER_RACHEL,
  USER_SAM,
} from '@harness/fixtures';

/** Builds a CardMetadata straight from a theme, bypassing the account heuristics. */
function cardFromTheme(themeKey: keyof typeof CARD_THEMES, overrides: Partial<CardMetadata> = {}) {
  return {
    ...CARD_THEMES[themeKey],
    id: `card-${themeKey}`,
    ...overrides,
  } as CardMetadata;
}

describe('CreditCardMockup', () => {
  describe('credit cards', () => {
    it('renders the RBC Avion Visa Infinite wordmarks for Sam’s primary credit card', () => {
      const card = getCardMetadata(ACCOUNT_SAM_AVION, USER_SAM);

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('AVION®')).toBeInTheDocument();
      expect(screen.getByText('RBC Avion Visa Infinite')).toBeInTheDocument();
      expect(screen.getByText('VISA')).toBeInTheDocument();
      expect(screen.getByText('Infinite')).toBeInTheDocument();
    });

    it('renders the Scotiabank Passport branding rather than the Avion branding', () => {
      const card = getCardMetadata(ACCOUNT_SAM_PASSPORT, USER_SAM);

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('Scotiabank®')).toBeInTheDocument();
      expect(screen.getByText('PASSPORT')).toBeInTheDocument();
      expect(screen.queryByText('AVION®')).not.toBeInTheDocument();
    });

    it('renders the Platinum tier under the VISA mark for the Avion Platinum theme', () => {
      const card = getCardMetadata(ACCOUNT_RACHEL_AVION, USER_RACHEL);

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('VISA')).toBeInTheDocument();
      expect(screen.getByText('Platinum')).toBeInTheDocument();
      expect(screen.queryByText('Infinite')).not.toBeInTheDocument();
    });

    it('falls back to the Tangerine theme for a card with no theme_key stored', () => {
      // The Tangerine fixture deliberately has theme_key null, so this exercises
      // getCardMetadata's name heuristic end-to-end into the rendered face.
      const card = getCardMetadata(ACCOUNT_SAM_TANGERINE, USER_SAM);

      render(<CreditCardMockup card={card} />);

      expect(card.themeKey).toBe('tangerine_mc');
      expect(screen.getByText('money-back')).toBeInTheDocument();
    });

    it('renders the AMEX face with its vertical ribbon for the Marriott theme', () => {
      const card = cardFromTheme('amex_marriott', { owner: 'Sam' });

      render(<CreditCardMockup card={card} />);

      // The wordmark appears twice — the vertical ribbon and the blue box.
      expect(screen.getAllByText('AMERICAN EXPRESS')).toHaveLength(2);
      expect(screen.getByText('MARRIOTT')).toBeInTheDocument();
      // The AMEX face has no masked card number at all.
      expect(screen.queryByText('•••• •••• •••• ••••')).not.toBeInTheDocument();
    });
  });

  describe('debit cards', () => {
    it('renders the ScotiaCard debit branding and the Interac mark', () => {
      const card = getCardMetadata(ACCOUNT_SAM_CHEQUING, USER_SAM);

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('ScotiaCard')).toBeInTheDocument();
      expect(screen.getByText('Interac')).toBeInTheDocument();
      expect(screen.queryByText('VISA')).not.toBeInTheDocument();
    });

    it('renders the RBC debit shield and Debit mark for Rachel’s chequing card', () => {
      const card = getCardMetadata(ACCOUNT_RACHEL_CHEQUING, USER_RACHEL);

      render(<CreditCardMockup card={card} />);

      expect(card.themeKey).toBe('rbc_debit');
      expect(screen.getByText('Debit')).toBeInTheDocument();
      // The RBC shield is drawn both top-left and top-right on this theme.
      expect(screen.getAllByText('RBC').length).toBeGreaterThan(0);
      expect(screen.getByText('Royal Bank of Canada')).toBeInTheDocument();
    });
  });

  describe('cash', () => {
    it('renders the cash face instead of a bank card for the blank_white theme', () => {
      const card = getCardMetadata(ACCOUNT_SAM_CASH, USER_SAM);

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('CASH')).toBeInTheDocument();
      expect(screen.getByText('Canadian Currency • CAD')).toBeInTheDocument();
      expect(screen.getByText('HOLDER')).toBeInTheDocument();
      expect(screen.getByText('CAD $')).toBeInTheDocument();
    });

    it('renders the cash face for a card merely named "Cash" on another theme', () => {
      // isCash also keys off the card name, so a mis-themed cash account still
      // gets the banknote face rather than a bank card face.
      const card = cardFromTheme('rbc_avion_vi', { cardName: 'Petty Cash' });

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('CASH')).toBeInTheDocument();
      expect(screen.queryByText('AVION®')).not.toBeInTheDocument();
    });
  });

  describe('the cardholder name', () => {
    it('shows the owner from the card metadata in upper case', () => {
      const card = getCardMetadata(ACCOUNT_RACHEL_AVION, USER_RACHEL);

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('RACHEL')).toBeInTheDocument();
    });

    it('prefers an explicit cardholderName over the card owner', () => {
      const card = getCardMetadata(ACCOUNT_SAM_AVION, USER_SAM);

      render(<CreditCardMockup card={card} cardholderName="jamie lee" />);

      expect(screen.getByText('JAMIE LEE')).toBeInTheDocument();
      expect(screen.queryByText('SAM')).not.toBeInTheDocument();
    });

    it('expands the legacy "RA" placeholder to RACHEL', () => {
      const card = getCardMetadata(ACCOUNT_RACHEL_CASH, USER_RACHEL);

      render(<CreditCardMockup card={card} cardholderName="RA" />);

      expect(screen.getByText('RACHEL')).toBeInTheDocument();
    });

    it('falls back to SAM when neither a cardholder nor an owner is supplied', () => {
      const card = cardFromTheme('rbc_avion_vi', { owner: undefined });

      render(<CreditCardMockup card={card} />);

      expect(screen.getByText('SAM')).toBeInTheDocument();
    });
  });

  describe('unknown themes', () => {
    it('still renders a standard card face for a theme key it has no artwork for', () => {
      const card = {
        ...CARD_THEMES['rbc_avion_vi'],
        id: 'card-unknown',
        themeKey: 'wildcat_rewards' as CardMetadata['themeKey'],
        cardName: 'Wildcat Rewards',
        bankName: 'Wildcat Bank',
        owner: 'Sam',
      } as CardMetadata;

      render(<CreditCardMockup card={card} />);

      // No brand block matches, but the shared chrome — masked digits, name and
      // the network mark driven by card.network — must still be there.
      expect(screen.getByText('•••• •••• •••• ••••')).toBeInTheDocument();
      expect(screen.getByText('SAM')).toBeInTheDocument();
      expect(screen.getByText('VISA')).toBeInTheDocument();
      expect(screen.queryByText('AVION®')).not.toBeInTheDocument();
    });

    it('renders without a crash when the theme is missing entirely', () => {
      const card = {
        id: 'card-themeless',
        themeKey: undefined as unknown as CardMetadata['themeKey'],
        cardName: 'Store Card',
        bankName: 'Credit',
        cardType: 'Credit',
        network: 'interac',
        bgGradient: ['#111111', '#222222'],
        accentColor: '#FFFFFF',
        textColor: '#FFFFFF',
        subTextColor: '#CCCCCC',
        patternType: 'chequing_frosted',
        owner: 'Sam',
      } as CardMetadata;

      render(<CreditCardMockup card={card} />);

      // themeKey defaults to 'chequing', which renders the card name/bank block.
      expect(screen.getByText('Store Card')).toBeInTheDocument();
      expect(screen.getByText('Credit')).toBeInTheDocument();
      expect(screen.getByText('SAM')).toBeInTheDocument();
    });
  });
});
