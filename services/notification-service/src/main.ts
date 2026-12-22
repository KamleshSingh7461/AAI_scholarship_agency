import { bootstrapService } from '@aci/nest-common';
import { AppModule } from './app.module';
import { config } from './config';

// jsonLimit: staff send photos and PDFs of up to 10 MB in chats, as base64.
// rawBody: Meta signs webhook calls over the exact request bytes (X-Hub-Signature-256).
void bootstrapService(AppModule, { config, title: 'notification service', rawBody: true, jsonLimit: '15mb' });
