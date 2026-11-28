import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { IsIn, IsNumber, IsOptional, IsString, Length, Min, MinLength } from 'class-validator';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PaymentsService } from './payments.service';

class RechargeDto {
  @IsOptional()
  @IsNumber()
  @Min(5)
  amount?: number;

  @IsOptional()
  @IsString()
  packageId?: string;

  @IsString()
  @Length(2, 2)
  countryCode: string;

  @IsString()
  @MinLength(8)
  mobile: string;

  @IsOptional()
  @IsIn(['MOBILE', 'CRYPTO'])
  paymentMethod?: 'MOBILE' | 'CRYPTO';

  @IsOptional()
  @IsString()
  returnTo?: string;
}

class LessonPayDto {
  @IsString()
  lessonId: string;

  @IsNumber()
  @Min(1)
  amount: number;

  @IsString()
  @Length(2, 2)
  countryCode: string;

  @IsString()
  @MinLength(8)
  mobile: string;

  @IsOptional()
  @IsIn(['MOBILE', 'CRYPTO'])
  paymentMethod?: 'MOBILE' | 'CRYPTO';
}

@Controller('payments')
export class PaymentsController {
  constructor(private payments: PaymentsService) {}

  @Get('swychr/config')
  config() {
    return this.payments.configured();
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  mine(@CurrentUser() user: { id: string }) {
    return this.payments.listMine(user.id);
  }

  @Get('tx/:transactionId')
  @UseGuards(JwtAuthGuard)
  one(@CurrentUser() user: { id: string }, @Param('transactionId') transactionId: string) {
    return this.payments.getByTransaction(transactionId, user.id);
  }

  @Post('recharge')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TEACHER)
  recharge(@CurrentUser() user: { id: string }, @Body() dto: RechargeDto) {
    return this.payments.startCreditRecharge({
      userId: user.id,
      amountUsd: dto.amount ?? 0,
      countryCode: dto.countryCode,
      mobile: dto.mobile,
      paymentMethod: dto.paymentMethod,
      packageId: dto.packageId,
      returnTo: dto.returnTo,
    });
  }

  @Post('lesson')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT)
  lesson(@CurrentUser() user: { id: string }, @Body() dto: LessonPayDto) {
    return this.payments.startLessonCollection({
      userId: user.id,
      lessonId: dto.lessonId,
      amountUsd: dto.amount,
      countryCode: dto.countryCode,
      mobile: dto.mobile,
      paymentMethod: dto.paymentMethod,
    });
  }

  @Post('swychr/webhook')
  @SkipThrottle()
  @HttpCode(200)
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-webhook-timestamp') timestamp: string,
    @Headers('x-webhook-signature-v2') signature: string,
  ) {
    const raw = req.rawBody;
    if (!raw) throw new ForbiddenException('Missing raw webhook body');
    return this.payments.handleWebhook(Buffer.isBuffer(raw) ? raw : Buffer.from(raw), timestamp || '', signature || '');
  }

  @Post(':transactionId/sandbox-complete')
  @UseGuards(JwtAuthGuard)
  sandbox(@CurrentUser() user: { id: string }, @Param('transactionId') transactionId: string) {
    return this.payments.sandboxComplete(user.id, transactionId);
  }
}

@Controller('admin/payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminPaymentsController {
  constructor(private payments: PaymentsService) {}

  @Get()
  list() {
    return this.payments.adminList();
  }

  @Post(':id/mark-paid-out')
  mark(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.payments.markPayout(user.id, id);
  }
}
