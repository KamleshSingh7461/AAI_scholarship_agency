import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CoreModule } from '@aci/nest-common';
import { config } from './config';
import { PrismaService } from './prisma.service';
import { AttributionService } from './attribution.service';
import { TrackingService } from './tracking.service';
import { MarketingEvents } from './marketing.events';
import { ReportsService } from './reports.service';
import { CampaignNamesController, LinksController, ReferralCodesController, MarketingReportsController, TrackingController } from './marketing.controller';
import { MembershipService } from './membership.service';
import { RewardsService } from './rewards.service';
import { AthleteRewardsController, EmployeeReferralsController, InternalMembershipController, RewardsAdminController } from './rewards.controller';

@Module({
  imports: [CoreModule.forRoot({ config, prisma: PrismaService }), ScheduleModule.forRoot()],
  controllers: [
    TrackingController,
    LinksController,
    MarketingReportsController,
    CampaignNamesController,
    ReferralCodesController,
    AthleteRewardsController,
    EmployeeReferralsController,
    RewardsAdminController,
    InternalMembershipController,
  ],
  providers: [AttributionService, TrackingService, MarketingEvents, ReportsService, RewardsService, MembershipService],
})
export class AppModule {}
