import { bootstrapService } from '@aci/nest-common';
import { AppModule } from './app.module';
import { config } from './config';

// rawBody: partner API requests are signed over the exact request bytes (partner-sign.ts).
void bootstrapService(AppModule, { config, title: 'marketing service', jsonLimit: '32kb', rawBody: true });
