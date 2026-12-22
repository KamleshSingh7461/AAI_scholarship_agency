import { Module } from '@nestjs/common';
import { CoreModule } from '@aci/nest-common';
import { config } from './config';
import { PrismaService } from './prisma.service';
import { AccountDeletionController } from './account-deletion.controller';
import { AuditController } from './audit.controller';
import { AuthController } from './auth.controller';
import { InternalUsersController, UniversityTeamController, UsersController } from './users.controller';
import { InternalPhonesController, MyPhoneController, PhonesController } from './phones.controller';
import { PhonesService } from './phones.service';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

@Module({
  imports: [CoreModule.forRoot({ config, prisma: PrismaService })],
  controllers: [AuthController, AuditController, AccountDeletionController, UsersController, InternalUsersController, UniversityTeamController, MyPhoneController, PhonesController, InternalPhonesController],
  providers: [OtpService, TokenService, PhonesService],
})
export class AppModule {}
