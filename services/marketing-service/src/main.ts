import { bootstrapService } from '@aci/nest-common';
import { AppModule } from './app.module';
import { config } from './config';

void bootstrapService(AppModule, { config, title: 'marketing service', jsonLimit: '32kb' });
