import { Injectable, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, pingDatabase, prismaOptions } from '@booking/db';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super(prismaOptions());
  }

  async onModuleInit(): Promise<void> {
    await pingDatabase(this);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
