import { describe, it, expect } from 'vitest';
import { finalPrice, couponDiscount } from '../src/price';
import { isValidEmail } from '../src/email';
describe('示例项目：刻意保留部分未覆盖场景', () => {
  it('普通用户按原价结算', () => expect(finalPrice(100)).toBe(100));
  it('欢迎优惠券减免', () => expect(couponDiscount('WELCOME')).toBe(20));
  it('校验正常邮箱', () => expect(isValidEmail('hello@example.com')).toBe(true));
  it('拒绝无效邮箱', () => expect(isValidEmail('invalid')).toBe(false));
});

it.skip('大额订单的人工审核流程', () => {});
it.todo('优惠券过期时拒绝结算');
