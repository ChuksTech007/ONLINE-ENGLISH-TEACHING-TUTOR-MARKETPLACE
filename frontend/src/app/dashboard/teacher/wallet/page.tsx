"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";
import type { SwychrPayment } from "@/lib/swychr";

type Wallet = { balance: string; totalPurchased: string; totalDeducted: string };

export default function TeacherWalletPage() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [fee, setFee] = useState("2.00");
  const [payments, setPayments] = useState<SwychrPayment[]>([]);

  useEffect(() => {
    api<Wallet>("/wallets/me").then(setWallet).catch(() => undefined);
    api<{ contactFee: string }>("/settings/public").then((d) => setFee(d.contactFee)).catch(() => undefined);
    api<SwychrPayment[]>("/payments/me").then(setPayments).catch(() => undefined);
  }, []);

  const balance = Number(wallet?.balance ?? 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl text-navy">Advertising credit balance</h1>
        <p className="mt-2 max-w-2xl text-sm text-navy/70">
          Current student-contact fee: ${fee}. You are charged once per new student. Directory views and follow-up messages are free.
        </p>
      </div>
      {wallet && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-[1.6rem] bg-navy p-6 text-cream">
            <div className="text-sm text-gold">Available credits</div>
            <div className="mt-2 font-display text-4xl">${wallet.balance}</div>
            {balance <= 0 && <p className="mt-3 text-xs text-gold">New chargeable enquiries are paused until you recharge.</p>}
          </div>
          <div className="rounded-[1.6rem] bg-white p-6 shadow-sm">
            <div className="text-sm text-navy/50">Purchased</div>
            <div className="mt-2 font-display text-3xl text-navy">${wallet.totalPurchased}</div>
          </div>
          <div className="rounded-[1.6rem] bg-white p-6 shadow-sm">
            <div className="text-sm text-navy/50">Deducted</div>
            <div className="mt-2 font-display text-3xl text-navy">${wallet.totalDeducted}</div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/teacher/recharge" className="btn-primary">
          Recharge account
        </Link>
        <Link href="/dashboard/teacher/history" className="btn-soft">
          View contact history
        </Link>
      </div>
      {payments.length > 0 && (
        <div className="overflow-x-auto rounded-[1.6rem] bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-navy/10 text-navy/50">
                <th className="p-4">When</th>
                <th>Kind</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((row) => (
                <tr key={row.id} className="border-b border-navy/5">
                  <td className="p-4">{new Date(row.createdAt).toLocaleString()}</td>
                  <td>
                    <StatusBadge value={row.kind} />
                  </td>
                  <td>${row.amountUsd}</td>
                  <td>
                    <StatusBadge value={row.status} />
                  </td>
                  <td className="pr-4 text-navy/70">{row.transactionId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
