import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  bookingLookupSchema,
  createBookingSchema,
  slotsQuerySchema,
  type BookingDto,
  type BookingLookupInput,
  type CreateBookingInput,
  type SlotDto,
  type SlotsQuery,
} from '@booking/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EventTypesService } from '../event-types/event-types.service';
import { SlotsService } from '../slots/slots.service';
import { BookingsService } from '../bookings/bookings.service';

/**
 * Requests per minute for the two reads the web app makes on its server to render a guest's
 * page. An office of guests can share one address, and both are single lookups by id.
 */
export const PAGE_RATE_LIMIT = { default: { limit: 600, ttl: 60_000 } };

/** Unauthenticated endpoints used by guests booking through a public link. */
@Controller('public')
export class PublicController {
  constructor(
    private readonly eventTypes: EventTypesService,
    private readonly slots: SlotsService,
    private readonly bookings: BookingsService,
  ) {}

  @Throttle(PAGE_RATE_LIMIT)
  @Get('event-types/:id')
  getEventType(@Param('id') id: string) {
    return this.eventTypes.getPublic(id);
  }

  @Get('event-types/:id/slots')
  getSlots(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(slotsQuerySchema)) query: SlotsQuery,
  ): Promise<SlotDto[]> {
    return this.slots.getSlots(id, new Date(query.from), new Date(query.to), query.tz);
  }

  @Post('bookings')
  createBooking(
    @Body(new ZodValidationPipe(createBookingSchema)) body: CreateBookingInput,
  ): Promise<BookingDto> {
    return this.bookings.create(body);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(202)
  @Post('bookings/lookup')
  lookupBookings(
    @Body(new ZodValidationPipe(bookingLookupSchema)) body: BookingLookupInput,
  ): Promise<void> {
    return this.bookings.sendLinks(body.email);
  }

  @HttpCode(200)
  @Post('bookings/:id/cancel')
  cancelBooking(@Param('id') id: string): Promise<BookingDto> {
    return this.bookings.cancel(id);
  }

  @Throttle(PAGE_RATE_LIMIT)
  @Get('bookings/:id')
  getBooking(@Param('id') id: string): Promise<BookingDto> {
    return this.bookings.getById(id);
  }
}
