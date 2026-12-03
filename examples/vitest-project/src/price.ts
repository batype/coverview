export function finalPrice(amount: number, isMember = false) {
  if (amount < 0) {
    throw new Error('金额不能为负数');
  }
  if (isMember) {
    return Math.round(amount * 0.9);
  }
  return amount;
}

export function couponDiscount(code: string) {
  if (code === 'WELCOME') {
    return 20;
  }
  return 0;
}
