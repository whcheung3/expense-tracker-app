import { Transaction, User } from './types';
import { resolveHousehold } from './household';
import { formatMoney } from './format';

export interface Settlement {
  me: User | null;
  partner: User | null;
  /** Total the partner is owed, i.e. the shared portion of what "me" paid for. */
  owedToMe: number;
  owedToPartner: number;
  /** Positive => "me" owes the partner. Negative => the partner owes "me". */
  net: number;
  debtor: User | null;
  creditor: User | null;
  message: string;
}

export function calculateSettlement(transactions: Transaction[], users: User[]): Settlement {
  const { me, partner } = resolveHousehold(users);

  const empty: Settlement = {
    me,
    partner,
    owedToMe: 0,
    owedToPartner: 0,
    net: 0,
    debtor: null,
    creditor: null,
    message: 'Users not loaded',
  };

  if (!me || !partner) return empty;

  let owedToMe = 0;
  let owedToPartner = 0;

  for (const txn of transactions) {
    // If owed_amount is 0, there's no split
    if (txn.owed_amount === 0) continue;

    // If owed_amount is null, default is 50/50
    const amountOwed = txn.owed_amount === null
      ? Number(txn.total_amount) / 2
      : Number(txn.owed_amount);

    if (txn.paid_by === partner.id) {
      owedToPartner += amountOwed;
    } else if (txn.paid_by === me.id) {
      owedToMe += amountOwed;
    }
  }

  const net = owedToPartner - owedToMe;

  let debtor: User | null = null;
  let creditor: User | null = null;
  let message = 'All settled up';

  if (net > 0) {
    debtor = me;
    creditor = partner;
    message = `${me.name} owes ${partner.name} $${formatMoney(net, 2)}`;
  } else if (net < 0) {
    debtor = partner;
    creditor = me;
    message = `${partner.name} owes ${me.name} $${formatMoney(Math.abs(net), 2)}`;
  }

  return { me, partner, owedToMe, owedToPartner, net, debtor, creditor, message };
}
