"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { StatusBadge } from "@/components/StatusBadge";
import type { SwychrPayment } from "@/lib/swychr";

export default function SwychrSandboxPage() {
  const { transactionId } = useParams<{ transactionId: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [payment, setPayment] = useState<SwychrPayment | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    api<SwychrPayment>(`/payments/tx/${transactionId}`)
      .then((row) => {
        setPayment(row);
        if (row.mode === "live" && row.paymentUrl) {
          window.location.href = row.paymentUrl;
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Payment not found"));
  }, [loading, user, transactionId]);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await api(`/payments/${transactionId}/sandbox-complete`, { method: "POST" });
      const next = params.get("next");
      const qs = new URLSearchParams({ tx: transactionId, ok: "1" });
      if (next) qs.set("next", next);
      router.replace(`/pay/swychr/return?${qs.toString()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm sandbox payment");
      setBusy(false);
    }
  }

  if (!loading && !user) {
    const next = `/pay/swychr/${transactionId}`;
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-4xl text-navy">Log in to complete payment</h1>
        <p className="mt-3 text-navy/65">Use the same workspace you started this checkout from.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={`/login/teacher?next=${encodeURIComponent(next)}`} className="btn-primary">
            Teacher login
          </Link>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-soft">
            Student login
          </Link>
        </div>
      </div>
    );
  }

  if (error && !payment) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-4xl text-navy">Checkout unavailable</h1>
        <p className="mt-3 text-navy/65">{error}</p>
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24">
        <div className="skeleton h-64 rounded-[1.6rem]" />
      </div>
    );
  }

  const paid = payment.status === "SUCCESSFUL";

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <p className="text-xs uppercase tracking-[0.18em] text-gold">SwyChr Connect sandbox</p>
      <h1 className="mt-2 font-display text-4xl text-navy">Confirm this payment</h1>
      <p className="mt-3 text-sm leading-7 text-navy/70">
        No live SwyChr API key is configured, so Merit is simulating hosted checkout. Confirming here is the same
        confirmation step a SwyChr webhook will perform in production.
      </p>
      <div className="mt-8 rounded-[1.6rem] bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="font-medium text-navy">{payment.description}</div>
          <StatusBadge value={payment.status} />
        </div>
        <div className="mt-5 grid gap-3 text-sm">
          <div className="flex justify-between">
            <span className="text-navy/50">USD amount</span>
            <span className="text-navy">${payment.amountUsd}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-navy/50">Collected</span>
            <span className="text-navy">
              {payment.chargeAmount} {payment.chargeCurrency}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-navy/50">Method</span>
            <span className="text-navy">{payment.paymentMethod}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-navy/50">Reference</span>
            <span className="text-navy">{payment.transactionId}</span>
          </div>
        </div>
      </div>
      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
      {paid ? (
        <Link href={`/pay/swychr/return?tx=${encodeURIComponent(payment.transactionId)}&ok=1`} className="btn-primary mt-6">
          Continue
        </Link>
      ) : (
        <button className="btn-primary mt-6" disabled={busy} onClick={confirm}>
          {busy ? "Confirming…" : "Confirm sandbox payment"}
        </button>
      )}
    </div>
  );
}
