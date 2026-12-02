import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CoreModule } from '@aci/nest-common';
import { config } from './config';
import { PrismaService } from './prisma.service';
import { AttributionService } from './attribution.service';
import { TrackingService } from './tracking.service';
import { MarketingEvents } from './marketing.events';
import { ReportsService } from './reports.service';
import { LinksController, MarketingReportsController, TrackingController } from './marketing.controller';

@Module({
  imports: [CoreModule.forRoot({ config, prisma: PrismaService }), ScheduleModule.forRoot()],
  controllers: [TrackingController, LinksController, MarketingReportsController],
  providers: [AttributionService, TrackingService, MarketingEvents, ReportsService],
})
export class AppModule {}
