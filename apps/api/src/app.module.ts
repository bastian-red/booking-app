import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { throttlerOptions } from './common/throttle';
import { CoreModule } from './core/core.module';
import { RedisService } from './redis/redis.service';
import { AuthGuard } from './auth/auth.guard';
import { HostThrottlerGuard } from './auth/host-throttler.guard';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';
import { PublicController } from './public/public.controller';
import { EventTypesController } from './event-types/event-types.controller';
import { EventTypesService } from './event-types/event-types.service';
import { AvailabilityController } from './availability/availability.controller';
import { AvailabilityService } from './availability/availability.service';
import { BookingsController } from './bookings/bookings.controller';
import { BookingsService } from './bookings/bookings.service';
import { SlotsService } from './slots/slots.service';
import { PaymentsController } from './payments/payments.controller';

@Module({
  imports: [
    CoreModule,
    // Rate limiting backed by the existing Redis so limits are shared across
    // instances and survive restarts. common/throttle.ts has the budgets, and
    // auth/host-throttler.guard.ts who each request counts as.
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => throttlerOptions(redis.client),
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    PublicController,
    EventTypesController,
    AvailabilityController,
    BookingsController,
    PaymentsController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: HostThrottlerGuard },
    AuthGuard,
    AuthService,
    HealthService,
    EventTypesService,
    AvailabilityService,
    SlotsService,
    BookingsService,
  ],
})
export class AppModule {}
