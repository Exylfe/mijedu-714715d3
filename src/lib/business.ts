import type { Database } from '@/integrations/supabase/types';

export type BusinessStatus = Database['public']['Enums']['business_status'];
export type CampaignStatus = Database['public']['Enums']['campaign_status'];
export type EventStatus = Database['public']['Enums']['event_status'];
export type InvoiceStatus = Database['public']['Enums']['invoice_status'];
export type PartnershipStatus = Database['public']['Enums']['partnership_status'];
export type ContractStatus = Database['public']['Enums']['contract_status'];

export const INDUSTRIES = [
  'Telecommunications', 'Banking & financial services', 'Retail & supermarkets', 'Food & beverages',
  'Technology & electronics', 'Education & training', 'Media house', 'Entertainment', 'Transportation', 'Other',
] as const;

export const AD_PRODUCT_TYPES = [
  { value: 'billboard', label: 'In-app billboard' },
  { value: 'sponsored_content', label: 'Sponsored content' },
  { value: 'tribe_sponsorship', label: 'Tribe sponsorship' },
  { value: 'campaign_sponsorship', label: 'Campaign sponsorship' },
  { value: 'campus', label: 'Campus advertising' },
] as const;

export const EVENT_TYPES = [
  'Campus show', 'Concert / entertainment', 'Sports competition', 'Product launch', 'Brand activation',
  'Student competition', 'Educational workshop', 'Sponsored campus tour',
] as const;

export const CONTRACT_TYPES = [
  { value: 'partnership', label: 'Partnership agreement' },
  { value: 'advertising', label: 'Advertising agreement' },
  { value: 'sponsorship', label: 'Sponsorship agreement' },
  { value: 'event_sponsorship', label: 'Event sponsorship agreement' },
] as const;

export const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
] as const;

export const CAMPAIGN_STATUSES: CampaignStatus[] = ['draft','submitted','under_review','quotation_pending','awaiting_payment','approved','scheduled','active','paused','completed','rejected','cancelled'];
export const EVENT_STATUSES: EventStatus[] = ['submitted','under_review','quotation_pending','awaiting_payment','approved','scheduled','completed','rejected','cancelled'];
export const BUSINESS_STATUSES: BusinessStatus[] = ['pending_verification','verified','partnership_pending','active_partner','suspended','rejected'];

export const statusLabel = (s: string | null | undefined) =>
  (s ?? '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';
export const statusTone = (s: string | null | undefined): Tone => {
  switch (s) {
    case 'verified': case 'active_partner': case 'active': case 'approved': case 'paid': case 'confirmed':
    case 'accepted': case 'signed': case 'completed': case 'scheduled':
      return 'success';
    case 'pending_verification': case 'partnership_pending': case 'submitted': case 'under_review':
    case 'quotation_pending': case 'awaiting_payment': case 'applied': case 'issued': case 'pending':
    case 'partially_paid': case 'sent': case 'paused':
      return 'warning';
    case 'suspended': case 'rejected': case 'cancelled': case 'declined': case 'void': case 'overdue':
    case 'terminated': case 'expired':
      return 'danger';
    case 'draft':
      return 'neutral';
    default:
      return 'info';
  }
};

/** Commercial actions (campaigns, events, partnership applications) need a verified business. */
export const canTrade = (s: BusinessStatus | null | undefined) =>
  s === 'verified' || s === 'partnership_pending' || s === 'active_partner';

/** Mirrors the database guard: statuses a business may move its own campaign to. */
export const businessCampaignTransitions = (from: CampaignStatus): CampaignStatus[] => {
  if (from === 'draft') return ['submitted', 'cancelled'];
  if (['submitted', 'under_review', 'quotation_pending', 'awaiting_payment'].includes(from)) return ['cancelled'];
  return [];
};

export const formatMoney = (amount: number | string | null | undefined, currency = 'MWK') => {
  if (amount === null || amount === undefined || amount === '') return '—';
  const n = Number(amount);
  if (Number.isNaN(n)) return '—';
  return `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

export const formatDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Split of gross campaign revenue by a revenue-share policy (matches admin_allocate_campaign_revenue). */
export const splitRevenue = (gross: number, operatingPct: number, studentPct: number) => {
  const round = (v: number) => Math.round(v * 100) / 100;
  const operating = round((gross * operatingPct) / 100);
  const student = round((gross * studentPct) / 100);
  return { operating, student, mijedu: round(gross - operating - student) };
};

export const invoiceBalance = (amount: number, confirmedPayments: number[]) =>
  Math.max(0, Math.round((amount - confirmedPayments.reduce((a, b) => a + b, 0)) * 100) / 100);
