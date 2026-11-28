const tones: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-800",
  PENDING: "bg-gold-soft text-navy",
  PENDING_REVIEW: "bg-gold-soft text-navy",
  REJECTED: "bg-red-50 text-red-800",
  SUSPENDED: "bg-red-50 text-red-800",
  SCHEDULED: "bg-sky-50 text-sky-900",
  COMPLETED: "bg-emerald-50 text-emerald-800",
  CANCELLED: "bg-navy/10 text-navy/60",
  REQUESTED: "bg-gold-soft text-navy",
  CONTACTED: "bg-navy/8 text-navy",
  DISCUSSION: "bg-sky-50 text-sky-900",
  TRIAL_SCHEDULED: "bg-gold-soft text-navy",
  ENROLLED: "bg-emerald-50 text-emerald-800",
  CLOSED: "bg-navy/10 text-navy/60",
  PURCHASE: "bg-emerald-50 text-emerald-800",
  DEDUCTION: "bg-gold-soft text-navy",
  ADMIN_CREDIT: "bg-sky-50 text-sky-900",
  REFUND: "bg-emerald-50 text-emerald-800",
  FEATURED: "bg-gold text-navy",
  OPEN: "bg-emerald-50 text-emerald-800",
  SUCCESSFUL: "bg-emerald-50 text-emerald-800",
  PROCESSING: "bg-sky-50 text-sky-900",
  FAILED: "bg-red-50 text-red-800",
  EXPIRED: "bg-navy/10 text-navy/60",
  DECLINED: "bg-red-50 text-red-800",
  REFUNDED: "bg-gold-soft text-navy",
  CREDIT_RECHARGE: "bg-navy/8 text-navy",
  LESSON_COLLECTION: "bg-gold-soft text-navy",
  PAID_OUT: "bg-emerald-50 text-emerald-800",
  PAID: "bg-emerald-50 text-emerald-800",
  NONE: "bg-navy/10 text-navy/60",
};

export function StatusBadge({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-medium capitalize ${
        tones[value] || "bg-cream text-navy"
      }`}
    >
      {value.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}
