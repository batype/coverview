export function shippingFee(total: number, region: string) {
  if (region === 'remote') {
    return 25;
  }
  if (total >= 199) {
    return 0;
  }
  return 10;
}
