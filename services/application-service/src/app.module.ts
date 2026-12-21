import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CoreModule } from '@aci/nest-common';
import { config } from './config';
import { PrismaService } from './prisma.service';
import { Clients } from './clients';
import { ApplicationStateMachine } from './state-machine';
import { ApplicationService } from './application.service';
import { AwardService } from './award.service';
import { InvoiceService } from './invoice.service';
import { InternalUniversityRequestsController, MyUniversityRequestsController, ReceivedRequestsController, StaffUniversityRequestsController, UniversityRequestService } from './university-requests';
import { LifecycleService } from './lifecycle.service';
import { ApplicationEventHandlers } from './event.handlers';
import { InternalUniversityScopeController, MyApplicationsController, StaffApplicationsController } from './applications.controller';
import { InternalAwardsController, MyAwardsController, RenewalsController, StaffAwardsController, TaxInvoicesController, InternalTaxInvoicesController } from './awards.controller';

@Module({
  imports: [CoreModule.forRoot({ config, prisma: PrismaService }), ScheduleModule.forRoot()],
  // "mine" controllers first so /applications/mine and /awards/mine are not captured by /:id
  // University requests too: /applications/mine/university-requests and /applications/university-requests come before /:id
  controllers: [
    MyUniversityRequestsController,
    StaffUniversityRequestsController,
    ReceivedRequestsController,
    InternalUniversityRequestsController,
    MyApplicationsController,
    StaffApplicationsController,
    MyAwardsController,
    RenewalsController,
    TaxInvoicesController,
    InternalTaxInvoicesController,
    StaffAwardsController,
    InternalAwardsController,
    InternalUniversityScopeController,
  ],
  providers: [Clients, ApplicationStateMachine, ApplicationService, UniversityRequestService, AwardService, InvoiceService, LifecycleService, ApplicationEventHandlers],
})
export class AppModule {}
