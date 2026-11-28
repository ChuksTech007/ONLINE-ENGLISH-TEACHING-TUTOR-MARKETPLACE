"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { StatusBadge } from "@/components/StatusBadge";
import type { SwychrPayment } from "@/lib/swychr";

function ReturnView() {
  const params = useSearchParams();
  const { user, refresh } = useAuth();
  const tx = params.get("tx") || "";
  const ok = params.get("ok");
  const next = params.get("next");
  const [payment, setPayment] = useState<SwychrPayment | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tx) return;
    let cancelled = false;
    let attempts = 0;
    async function poll() {
      try {
        const row = await api<SwychrPayment>(`/payments/tx/${tx}`);
        if (cancelled) return;
        setPayment(row);
        if (row.status === "SUCCESSFUL") {
          await refresh();
          return;
        }
        if (["FAILED", "EXPIRED", "DECLINED", "REJECTED"].includes(row.status)) return;
        if (attempts < 15) {
          attempts += 1;
          window.setTimeout(poll, 2000);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this payment");
      }
    }
    poll();
    return () => {
      cancelled = true;
    };
  }, [tx, refresh]);

  const success = payment?.status === "SUCCESSFUL" || ok === "1";
  const failed = payment ? ["FAILED", "EXPIRED", "DECLINED", "REJECTED"].includes(payment.status) : ok === "0";
  const home =
    next && next.startsWith("/")
      ? next
      : user?.role === "TEACHER"
        ? "/dashboard/teacher/wallet"
        : user?.role === "ADMIN"
          ? "/dashboard/admin/finance"
          : "/dashboard/lessons";

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <p className="text-xs uppercase tracking-[0.18em] text-gold">SwyChr Connect</p>
      <h1 className="mt-2 font-display text-4xl text-navy">
        {success ? "Payment confirmed" : failed ? "Payment did not complete" : "Waiting for SwyChr"}
      </h1>
      <p className="mt-3 text-sm leading-7 text-navy/70">
        {success
          ? payment?.kind === "CREDIT_RECHARGE"
            ? "Advertising credits have been added to your wallet."
            : "The lesson payment is recorded. Merit keeps 10% and the teacher net is queued for payout."
          : failed
            ? "No credits or lesson payment were applied. You can try again from your dashboard."
            : "SwyChr is confirming this transaction. This page updates when the webhook arrives."}
      </p>
      {payment && (
        <div className="mt-8 rounded-[1.6rem] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="font-medium text-navy">{payment.description}</div>
            <StatusBadge value={payment.status} />
          </div>
          <p className="mt-3 text-sm text-navy/60">
            ${payment.amountUsd} · {payment.transactionId}
          </p>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
      <Link href={home} className="btn-primary mt-6">
        Continue
      </Link>
    </div>
  );
}

export default function SwychrReturnPage() {
  return (
    <Suspense>
      <ReturnView />
    </Suspense>
  );
}
