import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SwychrPaymentKind, SwychrPaymentStatus, WalletTxType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WalletsService } from '../wallets/wallets.service';
import { NotificationsService } from '../notifications/notifications.service';
import { publicReference } from '../common/utils/ids';
import { moneyString } from '../common/utils/money';
import { countryByCode, normalizeMobile, SWYCHR_COUNTRIES, usdToLocal } from './swychr.countries';
import { SwychrClient } from './swychr.client';

const STATUS_MAP: Record<string, SwychrPaymentStatus> = {
  pending: SwychrPaymentStatus.PENDING,
  processing: SwychrPaymentStatus.PROCESSING,
  successful: SwychrPaymentStatus.SUCCESSFUL,
  failed: SwychrPaymentStatus.FAILED,
  expired: SwychrPaymentStatus.EXPIRED,
  declined: SwychrPaymentStatus.DECLINED,
  rejected: SwychrPaymentStatus.REJECTED,
  refunded: SwychrPaymentStatus.REFUNDED,
  '0': SwychrPaymentStatus.PENDING,
  '1': SwychrPaymentStatus.SUCCESSFUL,
  '2': SwychrPaymentStatus.FAILED,
  '3': SwychrPaymentStatus.EXPIRED,
  '4': SwychrPaymentStatus.PROCESSING,
  '5': SwychrPaymentStatus.DECLINED,
  '6': SwychrPaymentStatus.REJECTED,
};

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService,
    private wallets: WalletsService,
    private notifications: NotificationsService,
    private swychr: SwychrClient,
    private config: ConfigService,
  ) {}

  configured() {
    return {
      live: this.swychr.liveEnabled(),
      processorFeePercent: 10,
      countries: SWYCHR_COUNTRIES,
      defaultCountry: this.config.get('SWYCHR_DEFAULT_COUNTRY') || 'CM',
    };
  }

  async listMine(userId: string) {
    const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
    const rows = await this.prisma.swychrPayment.findMany({
      where: teacher ? { OR: [{ userId }, { teacherId: teacher.id }] } : { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => this.serialize(row));
  }

  async adminList() {
    const rows = await this.prisma.swychrPayment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        user: { select: { firstName: true, lastName: true, email: true, role: true } },
      },
    });
    return rows.map((row) => ({
      ...this.serialize(row),
      payer: `${row.user.firstName} ${row.user.lastName}`,
      email: row.user.email,
      role: row.user.role,
    }));
  }

  async getByTransaction(transactionId: string, userId?: string) {
    const row = await this.prisma.swychrPayment.findUnique({ where: { transactionId } });
    if (!row) throw new NotFoundException('Payment not found');
    if (userId && row.userId !== userId) {
      const teacher = await this.prisma.teacherProfile.findUnique({ where: { userId } });
      if (!teacher || teacher.id !== row.teacherId) throw new ForbiddenException();
    }
    return this.serialize(row);
  }

  async startCreditRecharge(params: {
    userId: string;
    amountUsd: number;
    countryCode: string;
    mobile: string;
    paymentMethod?: 'MOBILE' | 'CRYPTO';
    packageId?: string;
    returnTo?: string;
  }) {
    if (!Number.isFinite(params.amountUsd) || params.amountUsd < 5) {
      throw new BadRequestException('Minimum advertising credit purchase is $5');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: params.userId },
      include: { teacherProfile: true },
    });
    if (!user?.teacherProfile) throw new ForbiddenException('Teacher account required');
    const country = countryByCode(params.countryCode) || countryByCode(this.config.get('SWYCHR_DEFAULT_COUNTRY') || 'CM');
    if (!country) throw new BadRequestException('Unsupported collection country');
    const mobile = normalizeMobile(params.mobile || user.phone || '');
    if (mobile.length < 8) throw new BadRequestException('A mobile number is required for SwyChr checkout');

    const method = params.paymentMethod === 'CRYPTO' ? 'CRYPTO' : 'MOBILE';
    const chargeCurrency = method === 'CRYPTO' ? 'USD' : country.currency;
    const chargeAmount = method === 'CRYPTO' ? Number(params.amountUsd.toFixed(2)) : usdToLocal(params.amountUsd, chargeCurrency);
    const transactionId = publicReference('cr');
    const description = params.packageId
      ? `Merit advertising credits (${params.packageId})`
      : `Merit advertising credits $${params.amountUsd.toFixed(2)}`;
    const returnTo = params.returnTo?.startsWith('/') ? params.returnTo : null;

    const created = await this.prisma.swychrPayment.create({
      data: {
        kind: SwychrPaymentKind.CREDIT_RECHARGE,
        transactionId,
        amountUsd: new Prisma.Decimal(params.amountUsd.toFixed(2)),
        chargeAmount: new Prisma.Decimal(chargeAmount.toFixed(2)),
        chargeCurrency,
        countryCode: country.code,
        paymentMethod: method,
        mobile,
        description,
        userId: user.id,
        teacherId: user.teacherProfile.id,
        metadata: { packageId: params.packageId || null, returnTo },
      },
    });

    return this.attachCheckout(created, {
      name: `${user.firstName} ${user.lastName}`,
      email: user.email,
    });
  }

  async startLessonCollection(params: {
    userId: string;
    lessonId: string;
    amountUsd: number;
    countryCode: string;
    mobile: string;
    paymentMethod?: 'MOBILE' | 'CRYPTO';
  }) {
    if (!Number.isFinite(params.amountUsd) || params.amountUsd < 1) {
      throw new BadRequestException('Enter a lesson amount of at least $1');
    }
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: params.lessonId },
      include: {
        student: { include: { user: true } },
        teacher: { include: { user: true } },
      },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    if (lesson.student.userId !== params.userId) throw new ForbiddenException('Only the student can pay this lesson');

    const methods = Array.isArray(lesson.teacher.paymentMethods)
      ? (lesson.teacher.paymentMethods as { type?: string }[])
      : [];
    const processor = methods.some((m) => m.type === 'MERIT_PROCESSOR');
    if (!processor) {
      throw new BadRequestException('This teacher collects lesson fees directly. Use the payment method on their profile.');
    }

    const existing = await this.prisma.swychrPayment.findFirst({
      where: { lessonId: lesson.id, kind: 'LESSON_COLLECTION', status: 'SUCCESSFUL' },
    });
    if (existing) throw new BadRequestException('This lesson is already paid through Merit');

    const user = lesson.student.user;
    const country = countryByCode(params.countryCode) || countryByCode(this.config.get('SWYCHR_DEFAULT_COUNTRY') || 'CM');
    if (!country) throw new BadRequestException('Unsupported collection country');
    const mobile = normalizeMobile(params.mobile || user.phone || '');
    if (mobile.length < 8) throw new BadRequestException('A mobile number is required for SwyChr checkout');

    const method = params.paymentMethod === 'CRYPTO' ? 'CRYPTO' : 'MOBILE';
    const fee = Number((params.amountUsd * 0.1).toFixed(2));
    const net = Number((params.amountUsd - fee).toFixed(2));
    const transactionId = publicReference('ls');
    const chargeCurrency = method === 'CRYPTO' ? 'USD' : country.currency;
    const chargeAmount = method === 'CRYPTO' ? Number(params.amountUsd.toFixed(2)) : usdToLocal(params.amountUsd, chargeCurrency);

    const created = await this.prisma.swychrPayment.create({
      data: {
        kind: SwychrPaymentKind.LESSON_COLLECTION,
        transactionId,
        amountUsd: new Prisma.Decimal(params.amountUsd.toFixed(2)),
        chargeAmount: new Prisma.Decimal(chargeAmount.toFixed(2)),
        chargeCurrency,
        countryCode: country.code,
        paymentMethod: method,
        mobile,
        description: `Lesson with ${lesson.teacher.user.firstName}: ${lesson.title}`,
        userId: user.id,
        teacherId: lesson.teacherId,
        lessonId: lesson.id,
        platformFeeUsd: new Prisma.Decimal(fee.toFixed(2)),
        teacherNetUsd: new Prisma.Decimal(net.toFixed(2)),
        payoutStatus: 'PENDING',
      },
    });

    return this.attachCheckout(created, {
      name: `${user.firstName} ${user.lastName}`,
      email: user.email,
    });
  }

  async sandboxComplete(userId: string, transactionId: string) {
    const row = await this.prisma.swychrPayment.findUnique({ where: { transactionId } });
    if (!row) throw new NotFoundException('Payment not found');
    if (row.userId !== userId) throw new ForbiddenException();
    if (row.mode !== 'sandbox') throw new BadRequestException('Live SwyChr payments cannot be completed in sandbox');
    return this.fulfill(row.transactionId, SwychrPaymentStatus.SUCCESSFUL, { source: 'sandbox' });
  }

  async handleWebhook(rawBody: Buffer, timestamp: string, signature: string) {
    if (!this.swychr.verifyWebhook(rawBody, timestamp, signature)) {
      throw new ForbiddenException('Invalid SwyChr webhook signature');
    }
    const payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
    const nested = payload.data as { data?: { attributes?: Record<string, unknown> } } | Record<string, unknown> | undefined;
    const attrs = {
      ...payload,
      ...(nested && typeof nested === 'object' ? nested : {}),
      ...((nested as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes || {}),
    } as Record<string, unknown>;
    const transactionId = String(attrs.transaction_id || payload.transaction_id || '');
    if (!transactionId) throw new BadRequestException('Missing transaction_id');
    const status = this.normalizeStatus(attrs.status);
    return this.fulfill(transactionId, status, attrs);
  }

  async markPayout(adminId: string, paymentId: string) {
    const row = await this.prisma.swychrPayment.findUnique({ where: { id: paymentId } });
    if (!row) throw new NotFoundException('Payment not found');
    if (row.kind !== 'LESSON_COLLECTION' || row.status !== 'SUCCESSFUL') {
      throw new BadRequestException('Only collected lesson payments can be marked paid out');
    }
    const updated = await this.prisma.swychrPayment.update({
      where: { id: row.id },
      data: { payoutStatus: 'PAID_OUT' },
    });
    await this.prisma.adminAuditLog.create({
      data: {
        adminId,
        action: 'SWYCHR_PAYOUT_MARKED',
        entityType: 'SwychrPayment',
        entityId: row.id,
        reason: `Teacher net $${moneyString(row.teacherNetUsd)} marked paid out`,
      },
    });
    return this.serialize(updated);
  }

  private async attachCheckout(
    row: Prisma.SwychrPaymentGetPayload<object>,
    payer: { name: string; email: string },
  ) {
    const frontend = (this.config.get('FRONTEND_URL') || 'http://localhost:3000').replace(/\/$/, '');
    const meta = (row.metadata || {}) as { returnTo?: string | null };
    const next = meta.returnTo?.startsWith('/') ? `&next=${encodeURIComponent(meta.returnTo)}` : '';
    const callbackUrl = `${frontend}/pay/swychr/return?tx=${encodeURIComponent(row.transactionId)}&ok=1${next}`;
    const failedCallbackUrl = `${frontend}/pay/swychr/return?tx=${encodeURIComponent(row.transactionId)}&ok=0${next}`;

    if (!this.swychr.liveEnabled()) {
      const paymentUrl = `${frontend}/pay/swychr/${row.transactionId}`;
      const updated = await this.prisma.swychrPayment.update({
        where: { id: row.id },
        data: { mode: 'sandbox', paymentUrl },
      });
      return { ...this.serialize(updated), checkoutUrl: paymentUrl };
    }

    try {
      const link = await this.swychr.createPaymentLink({
        countryCode: row.countryCode,
        transactionId: row.transactionId,
        mobile: row.mobile,
        amount: Number(row.chargeAmount),
        name: payer.name,
        email: payer.email,
        description: row.description,
        paymentMethod: row.paymentMethod === 'CRYPTO' ? 'CRYPTO' : 'MOBILE',
        callbackUrl,
        failedCallbackUrl,
      });
      const updated = await this.prisma.swychrPayment.update({
        where: { id: row.id },
        data: {
          mode: 'live',
          paymentUrl: link.paymentLink,
          swychrReference: link.swychrReference,
          swychrLinkId: link.id,
        },
      });
      return { ...this.serialize(updated), checkoutUrl: link.paymentLink };
    } catch (err) {
      await this.prisma.swychrPayment.update({
        where: { id: row.id },
        data: { status: SwychrPaymentStatus.FAILED },
      });
      throw new BadRequestException(err instanceof Error ? err.message : 'Could not create SwyChr payment link');
    }
  }

  async fulfill(transactionId: string, status: SwychrPaymentStatus, raw?: unknown) {
    const row = await this.prisma.swychrPayment.findUnique({ where: { transactionId } });
    if (!row) throw new NotFoundException('Payment not found');
    if (row.credited) return this.serialize(row);

    const paid = status === SwychrPaymentStatus.SUCCESSFUL;
    const metadata = raw ? (JSON.parse(JSON.stringify(raw)) as Prisma.InputJsonValue) : row.metadata || undefined;

    if (!paid) {
      const updated = await this.prisma.swychrPayment.update({
        where: { id: row.id },
        data: { status, metadata },
      });
      return this.serialize(updated);
    }

    const claimed = await this.prisma.swychrPayment.updateMany({
      where: { id: row.id, credited: false },
      data: { status, metadata, paidAt: new Date() },
    });
    if (claimed.count === 0) {
      const current = await this.prisma.swychrPayment.findUnique({ where: { id: row.id } });
      return this.serialize(current!);
    }

    try {
      if (row.kind === SwychrPaymentKind.CREDIT_RECHARGE && row.teacherId) {
        await this.wallets.creditWallet({
          teacherId: row.teacherId,
          amount: row.amountUsd,
          type: WalletTxType.PURCHASE,
          description: `SwyChr recharge ${row.transactionId}`,
          metadata: {
            provider: 'swychr',
            transactionId: row.transactionId,
            mode: row.mode,
          },
        });
        await this.notifications.create({
          userId: row.userId,
          type: 'WALLET_RECHARGE',
          title: 'Advertising credits added',
          body: `SwyChr confirmed $${moneyString(row.amountUsd)} advertising credits.`,
          link: '/dashboard/teacher/wallet',
        });
      }

      if (row.kind === SwychrPaymentKind.LESSON_COLLECTION && row.teacherId) {
        const teacher = await this.prisma.teacherProfile.findUnique({ where: { id: row.teacherId } });
        if (teacher) {
          await this.notifications.create({
            userId: teacher.userId,
            type: 'LESSON_PAYMENT',
            title: 'Lesson payment received',
            body: `A student paid $${moneyString(row.amountUsd)} through Merit (10% processing). Net for you: $${moneyString(row.teacherNetUsd)}.`,
            link: '/dashboard/teacher/payments',
          });
        }
        await this.notifications.create({
          userId: row.userId,
          type: 'LESSON_PAYMENT',
          title: 'Lesson payment confirmed',
          body: `SwyChr confirmed your $${moneyString(row.amountUsd)} lesson payment.`,
          link: '/dashboard/lessons',
        });
      }

      const credited = await this.prisma.swychrPayment.update({
        where: { id: row.id },
        data: { credited: true },
      });
      return this.serialize(credited);
    } catch (err) {
      await this.prisma.swychrPayment.update({
        where: { id: row.id },
        data: { credited: false },
      });
      throw err;
    }
  }

  private normalizeStatus(value: unknown) {
    const key = String(value ?? '').toLowerCase();
    return STATUS_MAP[key] || SwychrPaymentStatus.PROCESSING;
  }

  private serialize(row: Prisma.SwychrPaymentGetPayload<object>) {
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      mode: row.mode,
      transactionId: row.transactionId,
      paymentUrl: row.paymentUrl,
      amountUsd: moneyString(row.amountUsd),
      chargeAmount: moneyString(row.chargeAmount),
      chargeCurrency: row.chargeCurrency,
      countryCode: row.countryCode,
      paymentMethod: row.paymentMethod,
      description: row.description,
      platformFeeUsd: moneyString(row.platformFeeUsd),
      teacherNetUsd: moneyString(row.teacherNetUsd),
      payoutStatus: row.payoutStatus,
      credited: row.credited,
      lessonId: row.lessonId,
      paidAt: row.paidAt,
      createdAt: row.createdAt,
    };
  }
}
