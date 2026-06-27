export const billingPlanNames = ["free", "team", "enterprise"] as const;

export type BillingPlanName = (typeof billingPlanNames)[number];
