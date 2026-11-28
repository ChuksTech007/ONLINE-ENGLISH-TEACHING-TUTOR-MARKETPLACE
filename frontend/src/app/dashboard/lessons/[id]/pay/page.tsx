"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SwychrCheckoutFields } from "@/components/SwychrCheckoutFields";
import { digitsOnly, type SwychrCheckoutValues, type SwychrConfig, type SwychrPayment } from "@/lib/swychr";

type Lesson = {
  id: string;
  title: string;
  startAt: string;
  meritProcessor: boolean;
  paidThroughMerit: boolean;
  hourlyRate: string;
  paymentMethods: { type?: string; details?: string }[];
  teacher: { firstName: string; lastName: string };
};

export default function LessonPayPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [amount, setAmount] = useState("20");
  const [config, setConfig] = useState<SwychrConfig | null>(null);
  const [checkout, setCheckout] = useState<SwychrCheckoutValues>({
    countryCode: "CM",
    mobile: "",
    paymentMethod: "MOBILE",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Lesson>(`/lessons/${id}`)
      .then((row) => {
        setLesson(row);
        const rate = Number(row.hourlyRate);
        if (Number.isFinite(rate) && rate >= 1) setAmount(rate.toFixed(2));
      })
      .catch(() => setError("Lesson not found"));
    api<SwychrConfig>("/payments/swychr/config")
      .then((data) => {
        setConfig(data);
        setCheckout((current) => ({
          ...current,
          countryCode: data.defaultCountry || current.countryCode,
          mobile: digitsOnly(user?.phone || current.mobile),
        }));
      })
      .catch(() => undefined);
  }, [id, user?.phone]);

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const payment = await api<SwychrPayment>("/payments/lesson", {
        method: "POST",
        body: JSON.stringify({
          lessonId: id,
          amount: Number(amount),
          countryCode: checkout.countryCode,
          mobile: digitsOnly(checkout.mobile),
          paymentMethod: checkout.paymentMethod,
        }),
      });
      const url = payment.checkoutUrl || payment.paymentUrl;
      if (!url) throw new Error("SwyChr did not return a checkout link");
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start payment");
      setBusy(false);
    }
  }

  if (error && !lesson) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl text-navy">Payment unavailable</h1>
        <p className="text-sm text-navy/65">{error}</p>
        <Link href="/dashboard/lessons" className="btn-soft">
          Back to lessons
        </Link>
      </div>
    );
  }

  if (!lesson) return <div className="skeleton h-64 rounded-[1.6rem]" />;

  if (!lesson.meritProcessor) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl text-navy">This teacher collects directly</h1>
        <p className="max-w-xl text-sm leading-7 text-navy/70">
          {lesson.teacher.firstName} has not opted into Merit’s 10% processor. Pay them using the method on their profile.
        </p>
        <ul className="rounded-[1.6rem] bg-white p-5 text-sm shadow-sm">
          {lesson.paymentMethods.length === 0 && <li className="text-navy/60">Payment details will be confirmed in messages.</li>}
          {lesson.paymentMethods.map((method) => (
            <li key={method.type} className="py-2">
              <span className="font-medium text-navy">{method.type}:</span> {method.details}
            </li>
          ))}
        </ul>
        <Link href="/dashboard/lessons" className="btn-soft">
          Back to lessons
        </Link>
      </div>
    );
  }

  if (lesson.paidThroughMerit) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl text-navy">Already paid</h1>
        <p className="text-sm text-navy/70">This lesson was already collected through SwyChr.</p>
        <Link href="/dashboard/lessons" className="btn-primary">
          Back to lessons
        </Link>
      </div>
    );
  }

  const usd = Number(amount);
  const fee = Number.isFinite(usd) ? (usd * 0.1).toFixed(2) : "0.00";
  const net = Number.isFinite(usd) ? (usd * 0.9).toFixed(2) : "0.00";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Optional Merit processor</p>
        <h1 className="mt-2 font-display text-3xl text-navy">Pay {lesson.teacher.firstName} through SwyChr</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-navy/70">
          {lesson.title} · {new Date(lesson.startAt).toLocaleString()}. Merit collects the full amount, keeps 10% processing, and
          records 90% as the teacher net for payout.
        </p>
      </div>
      <div>
        <label className="label">Lesson amount (USD)</label>
        <input className="field max-w-xs" type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[1.4rem] bg-white p-5 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-navy/45">Student pays</div>
          <div className="mt-2 font-display text-3xl text-navy">${Number.isFinite(usd) ? usd.toFixed(2) : "0.00"}</div>
        </div>
        <div className="rounded-[1.4rem] bg-white p-5 shadow-sm">
          <div className="text-xs uppercase tracking-wide text-navy/45">Merit 10%</div>
          <div className="mt-2 font-display text-3xl text-navy">${fee}</div>
        </div>
        <div className="rounded-[1.4rem] bg-navy p-5 text-cream">
          <div className="text-xs uppercase tracking-wide text-gold">Teacher net</div>
          <div className="mt-2 font-display text-3xl">${net}</div>
        </div>
      </div>
      <div className="rounded-[1.6rem] bg-white p-6 shadow-sm">
        <SwychrCheckoutFields config={config} value={checkout} onChange={setCheckout} />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          className="btn-primary"
          disabled={busy || !Number.isFinite(usd) || usd < 1 || digitsOnly(checkout.mobile).length < 8}
          onClick={pay}
        >
          {busy ? "Opening SwyChr…" : `Pay $${Number.isFinite(usd) ? usd.toFixed(2) : "0.00"}`}
        </button>
        <button className="btn-soft" type="button" onClick={() => router.push("/dashboard/lessons")}>
          Cancel
        </button>
      </div>
    </div>
  );
}
