import { Controller, Headers, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { PaymentsService } from '@booking/payments';
import { PAYMENTS } from '../core/core.module';
import { PrismaService } from '../prisma/prisma.service';
import { BookingsService } from '../bookings/bookings.service';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

@Controller('payments')
export class PaymentsController {
  constructor(
    @Inject(PAYMENTS) private readonly payments: PaymentsService,
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
  ) {}

  @Post('webhook')
  async webhook(
    @Req() req: RawBodyRequest,
    @Headers('stripe-signature') signature: string,
    @Res() res: Response,
  ): Promise<void> {
    if (!this.payments.isEnabled()) {
      res.status(200).json({ ignored: true });
      return;
    }
    if (!req.rawBody || !signature) {
      res.status(400).send('Missing signature or body');
      return;
    }

    let parsed;
    try {
      parsed = this.payments.handleWebhook(req.rawBody, signature);
    } catch {
      res.status(400).send('Invalid signature');
      return;
    }

    // Recorded after the work, not before. If the work fails, the gateway delivers the event
    // again and must find it undone: a paid booking dropped here is one that then expires.
    // Two deliveries at once are harmless, confirmPaid does nothing the second time.
    const { eventId: id, type } = parsed;
    if (await this.prisma.stripeEvent.findUnique({ where: { id } })) {
      res.status(200).json({ duplicate: true });
      return;
    }
    if (parsed.isPaymentComplete && parsed.bookingId) {
      await this.bookings.confirmPaid(parsed.bookingId, parsed.paymentIntentId);
    }
    await this.prisma.stripeEvent.createMany({ data: [{ id, type }], skipDuplicates: true });
    res.status(200).json({ received: true });
  }
}
