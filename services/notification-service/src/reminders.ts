import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Injectable, Logger, NotFoundException, type OnApplicationBootstrap, type OnApplicationShutdown, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { STAFF_ROLES } from '@aci/contracts';
import { API, CurrentUser, Roles, type AuthUser } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { StaffPushService } from './staff-push.service';

const TICK_MS = 30_000;
const MAX_OPEN = 200;
const YEAR = 366 * 86_400_000;
/** Finished reminders can name an athlete, so they are not kept for long. */
const KEEP_DONE_MS = 30 * 86_400_000;

class ReminderDto {
  @IsString() @MinLength(1) @MaxLength(300) note: string;
  @IsISO8601({ strict: true }) dueAt: string;
  /** What it is about, so the app can open it */
  @IsOptional() @IsIn(['CHAT', 'ATHLETE', 'REQUEST']) about?: string;
  @ValidateIf((d: ReminderDto) => !!d.about) @IsUUID() aboutId?: string;
  @IsOptional() @IsString() @MaxLength(120) label?: string;
}
class ReminderChangeDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(300) note?: string;
  @IsOptional() @IsISO8601({ strict: true }) dueAt?: string;
  @IsOptional() @IsBoolean() done?: boolean;
}

/** Follow-ups staff set for themselves. Nobody else sees them. */
@Injectable()
export class RemindersService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RemindersService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: StaffPushService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick().catch((e: Error) => this.logger.warn(`Reminders failed: ${e.message}`)), TICK_MS);
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  private when(dueAt: string): Date {
    const d = new Date(dueAt);
    if (d.getTime() < Date.now() - 60_000) throw new BadRequestException('Choose a time in the future');
    if (d.getTime() > Date.now() + YEAR) throw new BadRequestException('Choose a time within one year');
    return d;
  }

  private text(note: string): string {
    const t = note.trim();
    if (!t) throw new BadRequestException('Write what to do');
    return t;
  }

  async list(u: AuthUser) {
    const [open, done] = await Promise.all([
      this.prisma.staffReminder.findMany({ where: { userId: u.id, doneAt: null }, orderBy: { dueAt: 'asc' }, take: MAX_OPEN }),
      this.prisma.staffReminder.findMany({ where: { userId: u.id, doneAt: { not: null } }, orderBy: { doneAt: 'desc' }, take: 20 }),
    ]);
    return { open, done };
  }

  async create(dto: ReminderDto, u: AuthUser) {
    if ((await this.prisma.staffReminder.count({ where: { userId: u.id, doneAt: null } })) >= MAX_OPEN) throw new BadRequestException(`You have ${MAX_OPEN} open reminders. Finish some first.`);
    return this.prisma.staffReminder.create({
      data: { userId: u.id, note: this.text(dto.note), dueAt: this.when(dto.dueAt), about: dto.about ?? null, aboutId: dto.about ? dto.aboutId : null, label: dto.about ? dto.label?.trim() || null : null },
    });
  }

  private async own(id: string, u: AuthUser) {
    const r = await this.prisma.staffReminder.findFirst({ where: { id, userId: u.id } });
    if (!r) throw new NotFoundException('Reminder not found');
    return r;
  }

  async change(id: string, dto: ReminderChangeDto, u: AuthUser) {
    const r = await this.own(id, u);
    return this.prisma.staffReminder.update({
      where: { id },
      data: {
        ...(dto.note !== undefined ? { note: this.text(dto.note) } : {}),
        // A new time means a new message
        ...(dto.dueAt !== undefined ? { dueAt: this.when(dto.dueAt), pushedAt: null } : {}),
        ...(dto.done !== undefined ? { doneAt: dto.done ? (r.doneAt ?? new Date()) : null } : {}),
      },
    });
  }

  async remove(id: string, u: AuthUser) {
    await this.own(id, u);
    await this.prisma.staffReminder.delete({ where: { id } });
  }

  private async tick(now = new Date()) {
    const due = await this.prisma.staffReminder.findMany({ where: { doneAt: null, pushedAt: null, dueAt: { lte: now } }, select: { id: true, userId: true }, take: 200 });
    const people = new Set<string>();
    // Marked before sending, so that two running copies never send the same one twice
    for (const r of due) if ((await this.prisma.staffReminder.updateMany({ where: { id: r.id, pushedAt: null }, data: { pushedAt: now } })).count) people.add(r.userId);
    if (people.size) await this.push.push('REMINDER', [...people]);
    await this.prisma.staffReminder.deleteMany({ where: { doneAt: { lt: new Date(now.getTime() - KEEP_DONE_MS) } } });
  }
}

@ApiTags('notifications')
@Roles(...STAFF_ROLES)
@Controller(`${API}/notifications/reminders`)
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.reminders.list(u);
  }

  @Post()
  create(@Body() dto: ReminderDto, @CurrentUser() u: AuthUser) {
    return this.reminders.create(dto, u);
  }

  @Patch(':id')
  change(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReminderChangeDto, @CurrentUser() u: AuthUser) {
    return this.reminders.change(id, dto, u);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.reminders.remove(id, u);
  }
}
