export type SwychrCountry = { code: string; name: string; currency: string };

export type SwychrConfig = {
  live: boolean;
  processorFeePercent: number;
  countries: SwychrCountry[];
  defaultCountry: string;
};

export type SwychrPayment = {
  id: string;
  kind: "CREDIT_RECHARGE" | "LESSON_COLLECTION";
  status: string;
  mode: string;
  transactionId: string;
  paymentUrl?: string | null;
  checkoutUrl?: string;
  amountUsd: string;
  chargeAmount: string;
  chargeCurrency: string;
  countryCode: string;
  paymentMethod: string;
  description: string;
  platformFeeUsd: string;
  teacherNetUsd: string;
  payoutStatus: string;
  credited: boolean;
  lessonId?: string | null;
  paidAt?: string | null;
  createdAt: string;
  payer?: string;
  email?: string;
  role?: string;
};

export type SwychrCheckoutValues = {
  countryCode: string;
  mobile: string;
  paymentMethod: "MOBILE" | "CRYPTO";
};

export function digitsOnly(value: string) {
  return value.replace(/[^\d]/g, "");
}
