import { bootstrapService } from '@aci/nest-common';
import { AppModule } from './app.module';
import { config } from './config';

// rawBody: Meta signs webhook calls over the exact request bytes (X-Hub-Signature-256).
void bootstrapService(AppModule, { config, title: 'notification service', rawBody: true });
