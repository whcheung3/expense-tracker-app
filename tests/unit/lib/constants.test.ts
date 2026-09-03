/**
 * `getCardMetadata` is the only real logic in constants.ts: it resolves a
 * card's visual theme from the DB row, and falls back to a chain of substring
 * checks on the account name whenever `theme_key` was never populated. That
 * chain is order-dependent and undocumented, so every branch is pinned here —
 * quirks included — to make a rewrite of it safe.
 *
 * The data tables below it are pinned too: they are cross-referenced by name
 * from several screens, so a rename in one place has to fail here rather than
 * render a blank icon in production.
 */
import {
  CARD_THEMES,
  CATEGORY_META,
  QUICK_FILTERS,
  USER_CARDS,
  getCardMetadata,
  type CardThemeKey,
} from '@/lib/constants';
import type { Account, User } from '@/lib/types';
import { USER_RACHEL, USER_SAM } from '@harness/fixtures';

/**
 * A minimal DB row. `theme_key` defaults to null so a test opts *in* to the
 * DB-driven path; everything else defaults to the shape init.sql produces.
 */
function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'account-under-test',
    user_id: USER_SAM.id,
    name: 'Some Card',
    type: 'credit',
    bank_name: null,
    theme_key: null,
    card_type: null,
    network: null,
    sort_order: 0,
    is_default: false,
    created_at: '2021-08-01T00:00:00.000Z',
    ...overrides,
  };
}

/** The heuristic keys off `user.name.includes('ra')`, not off any user id. */
const USER_WITH_RA: User = { ...USER_RACHEL, name: 'Brad' };

describe('getCardMetadata — theme_key from the database', () => {
  it('uses the stored theme_key even when the card name points at a different theme', () => {
    const account = makeAccount({ name: 'CIBC Costco Mastercard', theme_key: 'rbc_avion_vi' });

    const meta = getCardMetadata(account, USER_SAM);

    expect(meta.themeKey).toBe('rbc_avion_vi');
    expect(meta.bgGradient).toEqual(CARD_THEMES.rbc_avion_vi.bgGradient);
    expect(meta.patternType).toBe('avion_arcs');
  });

  it('carries the account id and the owner name through to the metadata', () => {
    const meta = getCardMetadata(
      makeAccount({ id: 'account-rachel-ion', theme_key: 'rbc_ion_plus' }),
      USER_RACHEL
    );

    expect(meta.id).toBe('account-rachel-ion');
    expect(meta.owner).toBe('Rachel');
  });

  it('leaves the owner undefined when no user is supplied', () => {
    expect(getCardMetadata(makeAccount({ theme_key: 'rbc_ion_plus' })).owner).toBeUndefined();
  });

  it('falls back to the blank_white palette for an unknown theme_key instead of crashing', () => {
    const meta = getCardMetadata(makeAccount({ name: 'Legacy Card', theme_key: 'no_such_theme' }));

    // The unknown key is echoed back verbatim, but every visual field comes
    // from blank_white — a theme deleted from CARD_THEMES must not blank the UI.
    expect(meta.themeKey).toBe('no_such_theme');
    expect(meta.bgGradient).toEqual(CARD_THEMES.blank_white.bgGradient);
    expect(meta.accentColor).toBe(CARD_THEMES.blank_white.accentColor);
    expect(meta.patternType).toBe(CARD_THEMES.blank_white.patternType);
    expect(meta.network).toBe(CARD_THEMES.blank_white.network);
  });

  it('runs the name heuristic when theme_key is an empty string', () => {
    // A blank column is as good as unset: `'' || null` collapses to null.
    const meta = getCardMetadata(makeAccount({ name: 'Rogers Red Mastercard', theme_key: '' }));

    expect(meta.themeKey).toBe('rogers_red_mc');
  });
});

describe('getCardMetadata — the account-name heuristic', () => {
  const SINGLE_KEYWORD_CASES: Array<{ name: string; expected: CardThemeKey }> = [
    { name: 'Marriott Bonvoy', expected: 'amex_marriott' },
    { name: 'Bonvoy Elite Card', expected: 'amex_marriott' },
    { name: 'Amex Gold Rewards', expected: 'amex_marriott' },
    { name: 'Costco Mastercard', expected: 'cibc_costco' },
    { name: 'CIBC Dividend Card', expected: 'cibc_costco' },
    { name: 'Rogers Red Mastercard', expected: 'rogers_red_mc' },
    { name: 'Passport Visa Infinite+', expected: 'scotia_passport_vi' },
    { name: 'Momentum Visa Infinite+', expected: 'scotia_momentum_vi' },
    { name: 'ION+ Visa', expected: 'rbc_ion_plus' },
    { name: 'Tangerine Mastercard', expected: 'tangerine_mc' },
    { name: 'Money Back Mastercard', expected: 'tangerine_mc' },
    { name: 'Money-Back Mastercard', expected: 'tangerine_mc' },
  ];

  it.each(SINGLE_KEYWORD_CASES)(
    'resolves a card named "$name" to the $expected theme',
    ({ name, expected }) => {
      expect(getCardMetadata(makeAccount({ name })).themeKey).toBe(expected);
    }
  );

  it('resolves a plain Avion to the Visa Infinite theme', () => {
    expect(getCardMetadata(makeAccount({ name: 'Avion Visa Infinite' })).themeKey).toBe(
      'rbc_avion_vi'
    );
  });

  it('resolves an Avion whose name says "Platinum" to the Platinum theme', () => {
    expect(getCardMetadata(makeAccount({ name: 'Avion Visa Platinum' })).themeKey).toBe(
      'rbc_avion_plat'
    );
  });

  it('gives Rachel the Platinum Avion even when the name says Infinite', () => {
    expect(getCardMetadata(makeAccount({ name: 'Avion Visa Infinite' }), USER_RACHEL).themeKey).toBe(
      'rbc_avion_plat'
    );
  });

  it('leaves Sam on the Infinite Avion', () => {
    expect(getCardMetadata(makeAccount({ name: 'Avion Visa Infinite' }), USER_SAM).themeKey).toBe(
      'rbc_avion_vi'
    );
  });

  it('treats any user whose name merely contains "ra" as the Platinum Avion owner', () => {
    // Documents the fragility rather than endorsing it: the check is a bare
    // substring test on the user's name, so "Brad" reads as "Rachel".
    expect(getCardMetadata(makeAccount({ name: 'Avion Visa Infinite' }), USER_WITH_RA).themeKey).toBe(
      'rbc_avion_plat'
    );
  });

  it('resolves an RBC debit card to the RBC debit theme', () => {
    expect(getCardMetadata(makeAccount({ name: 'RBC Royal Bank Debit Card' })).themeKey).toBe(
      'rbc_debit'
    );
  });

  it('resolves an RBC chequing account to the RBC debit theme', () => {
    expect(getCardMetadata(makeAccount({ name: 'RBC Chequing Account' })).themeKey).toBe('rbc_debit');
  });

  it('resolves a Scotia debit card to the ScotiaCard theme', () => {
    expect(getCardMetadata(makeAccount({ name: 'ScotiaCard Debit' })).themeKey).toBe(
      'scotiacard_debit'
    );
  });

  it('resolves a card named Cash to the blank_white theme', () => {
    expect(getCardMetadata(makeAccount({ name: 'Cash', type: 'cash' })).themeKey).toBe('blank_white');
  });

  it('falls back to the ScotiaCard theme for a bare chequing account with no user', () => {
    // Note the asymmetry with the `chequing` theme, which the heuristic never
    // reaches — a bare chequing account lands on ScotiaCard, not on `chequing`.
    expect(getCardMetadata(makeAccount({ name: 'Chequing Account', type: 'debit' })).themeKey).toBe(
      'scotiacard_debit'
    );
  });

  it('falls back to the RBC debit theme for a bare debit card owned by Rachel', () => {
    expect(
      getCardMetadata(makeAccount({ name: 'Debit Card', type: 'debit' }), USER_RACHEL).themeKey
    ).toBe('rbc_debit');
  });

  it('falls back to blank_white for a card name it does not recognise', () => {
    const meta = getCardMetadata(makeAccount({ name: 'Mystery Rewards Card' }));

    expect(meta.themeKey).toBe('blank_white');
    expect(meta.bgGradient).toEqual(CARD_THEMES.blank_white.bgGradient);
  });

  it('ignores casing and surrounding whitespace in the card name', () => {
    expect(getCardMetadata(makeAccount({ name: '   AVION VISA PLATINUM   ' })).themeKey).toBe(
      'rbc_avion_plat'
    );
    expect(getCardMetadata(makeAccount({ name: '\tTaNgErInE MasterCard ' })).themeKey).toBe(
      'tangerine_mc'
    );
  });

  it('matches an earlier branch first when a name contains two keywords', () => {
    // "rogers" is checked before "cash", so the Rogers theme wins outright.
    const meta = getCardMetadata(makeAccount({ name: 'Rogers Cash Back Mastercard' }));

    expect(meta.themeKey).toBe('rogers_red_mc');
    expect(meta.cardType).toBe('Credit');
  });

  it('matches "ion" anywhere in the name, even inside another word', () => {
    // Another documented fragility: the ION+ branch is a substring test, so an
    // unrelated card with "ion" in it inherits the ION+ theme.
    expect(getCardMetadata(makeAccount({ name: 'Fusion Rewards Visa' })).themeKey).toBe(
      'rbc_ion_plus'
    );
  });
});

describe('getCardMetadata — the cash special case', () => {
  it('labels an account named exactly "Cash" as Cash for both bank and card type', () => {
    const meta = getCardMetadata(makeAccount({ name: '  Cash  ', type: 'cash' }), USER_SAM);

    expect(meta.bankName).toBe('Cash');
    expect(meta.cardType).toBe('Cash');
    expect(meta.cardName).toBe('  Cash  ');
  });

  it('labels a blank_white card whose name merely contains "cash" as Cash', () => {
    const meta = getCardMetadata(makeAccount({ name: 'Petty Cash Jar', type: 'credit' }));

    expect(meta.themeKey).toBe('blank_white');
    expect(meta.bankName).toBe('Cash');
    expect(meta.cardType).toBe('Cash');
  });

  it('does not treat a themed card as cash just because its name contains "cash"', () => {
    const meta = getCardMetadata(
      makeAccount({ name: 'Cash Back Mastercard', theme_key: 'tangerine_mc', type: 'credit' })
    );

    expect(meta.bankName).toBe('Credit');
    expect(meta.cardType).toBe('Credit');
  });
});

describe('getCardMetadata — captions, names and network', () => {
  it('capitalises the account type into the card type caption', () => {
    expect(getCardMetadata(makeAccount({ type: 'credit', theme_key: 'rbc_avion_vi' })).cardType).toBe(
      'Credit'
    );
    expect(
      getCardMetadata(makeAccount({ type: 'debit', theme_key: 'scotiacard_debit' })).cardType
    ).toBe('Debit');
  });

  it('reports the capitalised account type as the bank name for a non-cash card', () => {
    // Deliberate pin of a quirk: `bankName` carries the account type, not the
    // issuing bank, so a screen that shows "RBC Royal Bank" cannot read it here.
    const meta = getCardMetadata(makeAccount({ type: 'credit', theme_key: 'rbc_avion_vi' }));

    expect(meta.bankName).toBe('Credit');
    expect(meta.bankName).not.toBe(CARD_THEMES.rbc_avion_vi.bankName);
  });

  it('keeps the account name as the card name when the row has one', () => {
    expect(
      getCardMetadata(makeAccount({ name: 'Avion Visa Infinite', theme_key: 'rbc_avion_vi' })).cardName
    ).toBe('Avion Visa Infinite');
  });

  it('borrows the theme card name when the account name is empty', () => {
    expect(getCardMetadata(makeAccount({ name: '', theme_key: 'rbc_avion_vi' })).cardName).toBe(
      CARD_THEMES.rbc_avion_vi.cardName
    );
  });

  it('survives a null account name by falling through to the blank_white theme', () => {
    // A row written before `name` was mandatory: the heuristic sees '' and the
    // card is still described, not crashed on — though it is not treated as cash.
    const meta = getCardMetadata(
      makeAccount({ name: null as unknown as string, type: 'credit' }),
      USER_SAM
    );

    expect(meta.themeKey).toBe('blank_white');
    expect(meta.cardName).toBe(CARD_THEMES.blank_white.cardName);
    expect(meta.cardType).toBe('Credit');
  });

  it('prefers the network stored on the row over the theme default', () => {
    const meta = getCardMetadata(makeAccount({ theme_key: 'rbc_avion_vi', network: 'amex' }));

    expect(meta.network).toBe('amex');
  });

  it("uses the theme's network when the row has none", () => {
    expect(getCardMetadata(makeAccount({ theme_key: 'rbc_avion_vi', network: null })).network).toBe(
      'visa'
    );
  });
});

describe('the constants data tables', () => {
  it('gives every category an icon, a colour and a background colour', () => {
    const hex = /^#[0-9A-Fa-f]{6}$/;

    const broken = Object.entries(CATEGORY_META)
      .filter(
        ([, meta]) =>
          !/^[a-z0-9-]+$/.test(meta.icon) || !hex.test(meta.color) || !hex.test(meta.bg)
      )
      .map(([name]) => name);

    expect(broken).toEqual([]);
  });

  it('backs every quick filter except "All" with a CATEGORY_META entry', () => {
    const missing = QUICK_FILTERS.filter((filter) => filter !== 'All' && !(filter in CATEGORY_META));

    expect(missing).toEqual([]);
  });

  it('opens the quick filters with "All" and lists no category twice', () => {
    expect(QUICK_FILTERS[0]).toBe('All');
    expect(new Set(QUICK_FILTERS).size).toBe(QUICK_FILTERS.length);
  });

  it('gives every card theme a themeKey identical to its own lookup key', () => {
    const declared = Object.entries(CARD_THEMES).map(([key, theme]) => [key, theme.themeKey]);

    expect(declared).toEqual(Object.keys(CARD_THEMES).map((key) => [key, key]));
  });

  it('points every USER_CARDS entry at a theme that exists', () => {
    const dangling = Object.entries(USER_CARDS)
      .filter(([, card]) => !(card.themeKey in CARD_THEMES))
      .map(([id, card]) => `${id} -> ${card.themeKey}`);

    expect(dangling).toEqual([]);
  });

  it('keys every USER_CARDS entry by its own id and names an owner', () => {
    const inconsistent = Object.entries(USER_CARDS)
      .filter(([id, card]) => card.id !== id || !card.owner)
      .map(([id]) => id);

    expect(inconsistent).toEqual([]);
  });
});
