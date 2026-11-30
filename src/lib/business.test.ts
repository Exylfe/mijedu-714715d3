import { describe, it, expect } from 'vitest';
import { canTrade, businessCampaignTransitions, splitRevenue, invoiceBalance } from './business';

describe('business rules', () => {
  it('only verified or partner businesses can trade', () => {
    expect(canTrade('pending_verification')).toBe(false);
    expect(canTrade('suspended')).toBe(false);
    expect(canTrade('rejected')).toBe(false);
    expect(canTrade('verified')).toBe(true);
    expect(canTrade('active_partner')).toBe(true);
  });
  it('businesses cannot approve their own campaigns', () => {
    expect(businessCampaignTransitions('draft')).toEqual(['submitted', 'cancelled']);
    expect(businessCampaignTransitions('under_review')).toEqual(['cancelled']);
    expect(businessCampaignTransitions('active')).toEqual([]);
    expect(businessCampaignTransitions('draft')).not.toContain('approved');
  });
  it('revenue split keeps gross = costs + students + MIJEDU', () => {
    const s = splitRevenue(100000, 20, 30);
    expect(s).toEqual({ operating: 20000, student: 30000, mijedu: 50000 });
  });
  it('invoice balance counts only confirmed payments and never goes negative', () => {
    expect(invoiceBalance(50000, [20000])).toBe(30000);
    expect(invoiceBalance(50000, [30000, 30000])).toBe(0);
  });
});
