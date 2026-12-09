// Faollik grafiklari davrlari (kunlarda) — server va klientda bir xil.
export const ACTIVITY_PERIODS = [7, 30, 90, 365] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];
