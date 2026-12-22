import { Module } from '@nestjs/common';
import { CoreModule } from '@aci/nest-common';
import { config } from './config';
import { PrismaService } from './prisma.service';
import { PagesService } from './pages.service';
import { StorageService } from './storage.service';
import { DocumentsAdminController, DocumentsController, InternalDocumentsController, PublicMediaController } from './documents.controller';

@Module({
  imports: [CoreModule.forRoot({ config, prisma: PrismaService })],
  // Admin controller first so /documents/admin/* is not captured by /documents/:id
  controllers: [DocumentsAdminController, DocumentsController, InternalDocumentsController, PublicMediaController],
  providers: [StorageService, PagesService],
})
export class AppModule {}
