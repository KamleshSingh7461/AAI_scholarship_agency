import { Module } from '@nestjs/common';
import { APP_CONFIG, CoreModule } from '@aci/nest-common';
import { config, type NotificationConfig } from './config';
import { PrismaService } from './prisma.service';
import { NotificationService } from './notification.service';
import { NotificationEvents } from './notification.events';
import { InternalNotificationController, NotificationController } from './notification.controller';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { WhatsAppAdminController } from './whatsapp-admin.controller';
import { CampaignsController, OptOutsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { AudienceService } from './audience.service';
import { AutomationsController, ContactsController } from './automations.controller';
import { AutomationsService } from './automations.service';
import { ContactsService } from './contacts.service';
import { InboxController } from './inbox.controller';
import { DeliveryGuardService } from './delivery-guard.service';
import { InboxService } from './inbox.service';
import { BotService } from './bot.service';
import { StaffPushService } from './staff-push.service';
import { RemindersController, RemindersService } from './reminders';
import { WaLimitService } from './wa-limit.service';
import { WhatsAppBotController } from './whatsapp-bot.controller';
import { RoutingService } from './routing.service';
import { WhatsAppAvailabilityController, WhatsAppRoutingController } from './routing.controller';
import { EMAIL_PROVIDER, SMS_PROVIDER, WHATSAPP_PROVIDER } from './providers/provider.types';
import { CountrySmsRouter } from './providers/sms-router';
import {
  ConsoleEmail,
  ConsoleSms,
  ConsoleWhatsApp,
  MetaWhatsApp,
  Msg91Sms,
  SmtpEmail,
  TwilioSms,
  TwilioWhatsApp,
} from './providers/providers';
import { StplSms } from './providers/stpl';

@Module({
  imports: [CoreModule.forRoot({ config, prisma: PrismaService })],
  controllers: [NotificationController, InternalNotificationController, WhatsAppWebhookController, WhatsAppAdminController, CampaignsController, OptOutsController, AutomationsController, ContactsController, InboxController, WhatsAppBotController, WhatsAppRoutingController, WhatsAppAvailabilityController, RemindersController],
  providers: [
    NotificationService,
    NotificationEvents,
    CampaignsService,
    AudienceService,
    AutomationsService,
    ContactsService,
    InboxService,
    BotService,
    RoutingService,
    DeliveryGuardService,
    WaLimitService,
    StaffPushService,
    RemindersService,
    {
      provide: SMS_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (c: NotificationConfig) => {
        const abroad = c.env.SMS_INTL_PROVIDER === 'twilio' ? new TwilioSms(c.env, c.env.COMPANY_BRAND_NAME) : null;
        if (c.env.SMS_PROVIDER === 'msg91') return new CountrySmsRouter(new Msg91Sms(c.env), abroad);
        if (c.env.SMS_PROVIDER === 'stpl') return new CountrySmsRouter(new StplSms(c.env), abroad);
        // Twilio (and the local console) already reach every country.
        return c.env.SMS_PROVIDER === 'twilio' ? new TwilioSms(c.env, c.env.COMPANY_BRAND_NAME) : new ConsoleSms();
      },
    },
    {
      provide: WHATSAPP_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (c: NotificationConfig) =>
        c.env.WHATSAPP_PROVIDER === 'meta'
          ? new MetaWhatsApp(c.env)
          : c.env.WHATSAPP_PROVIDER === 'twilio'
            ? new TwilioWhatsApp(c.env, c.env.COMPANY_BRAND_NAME)
            : new ConsoleWhatsApp(),
    },
    {
      provide: EMAIL_PROVIDER,
      inject: [APP_CONFIG],
      useFactory: (c: NotificationConfig) => (c.env.EMAIL_PROVIDER === 'smtp' ? new SmtpEmail(c.env) : new ConsoleEmail()),
    },
  ],
})
export class AppModule {}
