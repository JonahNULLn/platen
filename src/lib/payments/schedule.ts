/**
 * How an invoice's payment schedule turns into dollar amounts. Pure (no DB, no
 * imports) so PrintDeck and the Pay Site run the exact same math; v0.1 has a
 * copy in Pay Site/src/lib/payments/schedule.ts. Keep the two identical.
 *
 * The rule: percentage installments are taken of the order WITHOUT shipping and
 * the tax on shipping, and shipping plus its tax lands on the last installment.
 * That way a deposit never includes part of a shipping estimate that isn't final.
 * Every amount is rounded to the cent and the last installment takes whatever
 * is left, so the schedule always adds up to the invoice total exactly.
 */

export type ScheduleInstallment = {
  mode: "percent" | "fixed";
  /** Percent (0–100) when mode is "percent"; dollars when "fixed". */
  value: number;
};

/** The invoice fields the split needs (all dollars; taxRate is a decimal). */
export type ScheduleMoney = {
  total: number;
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  isTaxExempt: boolean;
};

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Split the total into the goods part (items after discount, plus their tax)
 * and the shipping part (shipping plus its tax). The shipping part is whatever
 * the goods part leaves, so the two always add back to the total exactly, and
 * any one-cent rounding difference in the invoice's tax lands on shipping.
 */
export function splitTotal(money: ScheduleMoney): { goods: number; shipping: number } {
  const taxableBase = round2(money.subtotal - money.discountAmount);
  const goodsTax = money.isTaxExempt ? 0 : round2(taxableBase * money.taxRate);
  const goods = Math.min(round2(taxableBase + goodsTax), money.total);
  return { goods, shipping: round2(money.total - goods) };
}

/** Dollar amount of each installment, in order. */
export function installmentAmounts(
  installments: ScheduleInstallment[],
  money: ScheduleMoney,
): number[] {
  if (installments.length === 0) return [];
  const { goods, shipping } = splitTotal(money);
  const amounts = installments.map((inst) =>
    inst.mode === "percent" ? round2((goods * inst.value) / 100) : round2(inst.value),
  );
  const last = amounts.length - 1;

  const allPercent = installments.every((i) => i.mode === "percent");
  const percentSum = installments.reduce((sum, i) => sum + i.value, 0);
  if (allPercent && Math.abs(percentSum - 100) < 0.0001) {
    // A complete schedule: the last installment is the remainder, which is its
    // share of the goods plus all of the shipping, with no cent lost or gained.
    const before = amounts.slice(0, last).reduce((sum, a) => sum + a, 0);
    amounts[last] = round2(money.total - before);
  } else {
    // An incomplete or fixed-amount schedule can't be forced to sum to the
    // total, but shipping still belongs on the last installment.
    amounts[last] = round2((amounts[last] ?? 0) + shipping);
  }
  return amounts;
}
