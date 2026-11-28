"use client";

import type { SwychrCheckoutValues, SwychrConfig } from "@/lib/swychr";

export function SwychrCheckoutFields({
  config,
  value,
  onChange,
}: {
  config: SwychrConfig | null;
  value: SwychrCheckoutValues;
  onChange: (next: SwychrCheckoutValues) => void;
}) {
  const country = config?.countries.find((row) => row.code === value.countryCode);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div>
        <label className="label">Collection country</label>
        <select
          className="field"
          value={value.countryCode}
          onChange={(e) => onChange({ ...value, countryCode: e.target.value })}
        >
          {(config?.countries || []).map((row) => (
            <option key={row.code} value={row.code}>
              {row.name} ({row.currency})
            </option>
          ))}
        </select>
        {country && (
          <p className="mt-1 text-xs text-navy/50">
            Mobile money is collected in {country.currency}. Crypto checkout is credited in USD.
          </p>
        )}
      </div>
      <div>
        <label className="label">Mobile number</label>
        <input
          className="field"
          inputMode="tel"
          autoComplete="tel"
          placeholder="2376xxxxxxx"
          value={value.mobile}
          onChange={(e) => onChange({ ...value, mobile: e.target.value })}
        />
      </div>
      <div className="md:col-span-2">
        <label className="label">Payment method</label>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {(
            [
              { id: "MOBILE", title: "Mobile money", body: "Pay in the selected country currency through SwyChr." },
              { id: "CRYPTO", title: "USDT / crypto", body: "SwyChr converts crypto and credits the USD amount." },
            ] as const
          ).map((method) => (
            <button
              key={method.id}
              type="button"
              onClick={() => onChange({ ...value, paymentMethod: method.id })}
              className={`rounded-[1.2rem] p-4 text-left ${
                value.paymentMethod === method.id ? "bg-navy text-cream" : "bg-cream text-navy"
              }`}
            >
              <div className="font-medium">{method.title}</div>
              <p className={`mt-1 text-sm ${value.paymentMethod === method.id ? "text-cream/70" : "text-navy/60"}`}>
                {method.body}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
