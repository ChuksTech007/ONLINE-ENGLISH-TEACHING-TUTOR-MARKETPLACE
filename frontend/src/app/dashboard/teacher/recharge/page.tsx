"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { SwychrCheckoutFields } from "@/components/SwychrCheckoutFields";
import { digitsOnly, type SwychrCheckoutValues, type SwychrConfig, type SwychrPayment } from "@/lib/swychr";

const PRESETS = [5, 10, 20, 50];

function RechargeForm() {
  const params = useSearchParams();
  const { user } = useAuth();
  const [fee, setFee] = useState("2.00");
  const [custom, setCustom] = useState("5");
  const [selected, setSelected] = useState<number | "custom">(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [balance, setBalance] = useState<string | null>(null);
  const [config, setConfig] = useState<SwychrConfig | null>(null);
  const [checkout, setCheckout] = useState<SwychrCheckoutValues>({
    countryCode: "CM",
    mobile: "",
    paymentMethod: "MOBILE",
  });

  useEffect(() => {
    api<{ contactFee: string }>("/settings/public").then((d) => setFee(d.contactFee)).catch(() => undefined);
    api<{ balance: string }>("/wallets/me").then((d) => setBalance(d.balance)).catch(() => undefined);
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
  }, [user?.phone]);

  async function buy(amount: number) {
    setBusy(true);
    setError("");
    try {
      const payment = await api<SwychrPayment>("/payments/recharge", {
        method: "POST",
        body: JSON.stringify({
          amount,
          countryCode: checkout.countryCode,
          mobile: digitsOnly(checkout.mobile),
          paymentMethod: checkout.paymentMethod,
          returnTo: params.get("next") || undefined,
        }),
      });
      const url = payment.checkoutUrl || payment.paymentUrl;
      if (!url) throw new Error("SwyChr did not return a checkout link");
      const next = params.get("next");
      if (url.startsWith("/") && next) {
        const target = new URL(url, window.location.origin);
        target.searchParams.set("next", next);
        window.location.href = target.toString();
        return;
      }
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recharge failed");
      setBusy(false);
    }
  }

  const amount = selected === "custom" ? Number(custom) : selected;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-gold">Advertising credits</p>
        <h1 className="mt-2 font-display text-3xl text-navy">Recharge your account</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-navy/70">
          Prepaid student-contact credits. Minimum top-up is $5. A fee of ${fee} is deducted when a new student contacts you.
          Repeat messages from that student are free. Credits are added only after SwyChr confirms payment.
        </p>
      </div>
      {balance && (
        <div className="rounded-[1.6rem] bg-navy p-6 text-cream">
          <div className="text-sm text-gold">Current balance</div>
          <div className="mt-2 font-display text-4xl">${balance}</div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-5">
        {PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setSelected(value)}
            className={`rounded-[1.4rem] p-5 text-left ${selected === value ? "bg-navy text-cream" : "bg-white text-navy shadow-sm"}`}
          >
            <div className="text-sm opacity-70">Preset</div>
            <div className="mt-1 font-display text-3xl">${value}</div>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSelected("custom")}
          className={`rounded-[1.4rem] p-5 text-left ${selected === "custom" ? "bg-navy text-cream" : "bg-white text-navy shadow-sm"}`}
        >
          <div className="text-sm opacity-70">Custom</div>
          <div className="mt-1 font-display text-2xl">Your amount</div>
        </button>
      </div>
      {selected === "custom" && (
        <div>
          <label className="label">Custom amount (USD, minimum 5)</label>
          <input className="field max-w-xs" type="number" min={5} step="1" value={custom} onChange={(e) => setCustom(e.target.value)} />
        </div>
      )}
      <div className="rounded-[1.6rem] bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl text-navy">Pay with SwyChr Connect</h2>
        <p className="mt-1 text-sm text-navy/60">
          {config?.live
            ? "You will complete payment on SwyChr’s hosted checkout."
            : "Sandbox mode is on until a SwyChr API key is configured. Confirm the checkout on Merit and credits still wait for that confirmation."}
        </p>
        <div className="mt-5">
          <SwychrCheckoutFields config={config} value={checkout} onChange={setCheckout} />
        </div>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        className="btn-primary"
        disabled={busy || !Number.isFinite(amount) || amount < 5 || digitsOnly(checkout.mobile).length < 8}
        onClick={() => buy(amount)}
      >
        {busy ? "Opening SwyChr…" : `Pay $${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"} with SwyChr`}
      </button>
    </div>
  );
}

export default function RechargePage() {
  return (
    <Suspense>
      <RechargeForm />
    </Suspense>
  );
}
