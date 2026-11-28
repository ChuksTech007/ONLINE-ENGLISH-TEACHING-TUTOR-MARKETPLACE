import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';

export type CreateLinkInput = {
  countryCode: string;
  transactionId: string;
  mobile: string;
  amount: number;
  name?: string;
  email?: string;
  description?: string;
  paymentMethod?: 'MOBILE' | 'CRYPTO';
  callbackUrl: string;
  failedCallbackUrl: string;
};

export type CreateLinkResult = {
  paymentLink: string;
  transactionId: string;
  swychrReference?: string;
  id?: string;
};

@Injectable()
export class SwychrClient {
  private readonly logger = new Logger(SwychrClient.name);

  constructor(private config: ConfigService) {}

  liveEnabled() {
    return Boolean(this.config.get<string>('SWYCHR_API_KEY')?.trim());
  }

  baseUrl() {
    return (
      this.config.get<string>('SWYCHR_API_BASE')?.replace(/\/$/, '') ||
      'https://api.accountpe.com/api/payin'
    );
  }

  async createPaymentLink(input: CreateLinkInput): Promise<CreateLinkResult> {
    const body: Record<string, unknown> = {
      country_code: input.countryCode,
      transaction_id: input.transactionId,
      mobile: input.mobile.replace(/\s+/g, ''),
      amount: input.amount,
      name: input.name,
      email: input.email,
      description: input.description,
      pass_digital_charge: false,
      callback_url: input.callbackUrl,
      failed_callback_url: input.failedCallbackUrl,
    };
    if (input.paymentMethod === 'CRYPTO') body.payment_method = 'CRYPTO';

    const data = await this.request<{
      data?: {
        id?: string | number;
        payment_link?: string;
        transaction_id?: string;
        swychr_reference?: string;
      };
      message?: string;
    }>('/create_payment_links', body);

    const link = data.data?.payment_link;
    if (!link) {
      throw new Error(data.message || 'SwyChr did not return a payment link');
    }
    return {
      paymentLink: link,
      transactionId: data.data?.transaction_id || input.transactionId,
      swychrReference: data.data?.swychr_reference,
      id: data.data?.id != null ? String(data.data.id) : undefined,
    };
  }

  async paymentLinkStatus(transactionId: string) {
    return this.request<Record<string, unknown>>('/payment_link_status', {
      transaction_id: transactionId,
    });
  }

  verifyWebhook(rawBody: Buffer | string, timestamp: string, signature: string) {
    const secret = this.config.get<string>('SWYCHR_WEBHOOK_HASH') || '';
    if (!secret) return !this.liveEnabled();
    if (!timestamp || !signature) return false;
    const age = Math.abs(Date.now() / 1000 - Number(timestamp));
    if (!Number.isFinite(Number(timestamp)) || age > 300) return false;
    const raw = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    const expected = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
    try {
      return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
    } catch {
      return false;
    }
  }

  private async request<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const key = this.config.get<string>('SWYCHR_API_KEY')?.trim();
    if (!key) throw new Error('SWYCHR_API_KEY is not configured');
    const url = `${this.baseUrl()}${path}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Key': key,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { message?: string; status?: number };
    if (!res.ok) {
      this.logger.warn(`SwyChr ${path} ${res.status}: ${JSON.stringify(data)}`);
      throw new Error(data.message || `SwyChr request failed (${res.status})`);
    }
    return data;
  }
}
