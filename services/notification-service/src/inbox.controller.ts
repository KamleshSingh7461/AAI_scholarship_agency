import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, Put, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsArray, IsBase64, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { API, Can, CurrentUser, PageQuery, type AuthUser } from '@aci/nest-common';
import { InboxService } from './inbox.service';
import { INBOX_STATUSES } from './inbox.util';

class InboxListQuery extends PageQuery {
  @IsOptional()
  @IsIn(['active', ...INBOX_STATUSES])
  status?: string;
  @IsOptional()
  @IsString()
  @MaxLength(40)
  assignee?: string;
  @IsOptional()
  @IsString()
  @MaxLength(40)
  tag?: string;
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  unread?: boolean;
  /** Chats that wait for an answer from the team, whoever has read them */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  unanswered?: boolean;
  /** Chats to return from the top (the list grows with "Load more"); overrides page/pageSize */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit?: number;
}

class GuardDto {
  /** One id per message, made by the phone or browser: sending it again does not send twice */
  @IsOptional()
  @IsUUID()
  clientId?: string;
  /** The newest message the sender had on screen */
  @IsOptional()
  @IsUUID()
  seenId?: string;
}

class SeenDto {
  @IsOptional()
  @IsUUID()
  messageId?: string;
}

class ReplyDto extends GuardDto {
  @IsString()
  @MaxLength(4096)
  body: string;
  /** Our message id of the message being answered (shown quoted on WhatsApp) */
  @IsOptional()
  @IsUUID()
  replyTo?: string;
}

class FileDto extends GuardDto {
  @IsBase64()
  @MaxLength(14_000_000)
  contentBase64: string;
  @IsString()
  @MaxLength(200)
  fileName: string;
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  caption?: string;
  @IsOptional()
  @IsUUID()
  replyTo?: string;
}

class ButtonValue {
  @IsInt()
  index: number;
  @IsString()
  @MaxLength(1500)
  value: string;
}

class TemplateDto extends GuardDto {
  @IsString()
  @MaxLength(512)
  templateName: string;
  @IsArray()
  @IsString({ each: true })
  @MaxLength(900, { each: true })
  body: string[];
  @IsOptional()
  @IsString()
  @MaxLength(60)
  header?: string;
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  headerLink?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ButtonValue)
  buttons?: ButtonValue[];
}

class StatusDto {
  @IsIn(INBOX_STATUSES)
  status: string;
}

class AssignDto {
  /** null to unassign */
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}

class TagsDto {
  @IsArray()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags: string[];
}

class BotDto {
  /** true: the auto-reply menu answers this chat again; false: pause it here */
  @IsBoolean()
  on: boolean;
}

class NoteDto {
  @IsString()
  @MaxLength(2000)
  body: string;
}

class StartDto {
  @IsString()
  @MaxLength(20)
  phone: string;
}

class QuickReplyDto {
  @IsString()
  @MaxLength(80)
  title: string;
  @IsString()
  @MaxLength(30)
  shortcut: string;
  @IsString()
  @MaxLength(4096)
  body: string;
}

/**
 * Staff WhatsApp inbox (admins and support agents): chats with people who write to our WhatsApp number.
 * Routes under /notifications/whatsapp/inbox.
 */
@ApiTags('notifications')
@Can('inbox.use')
@Controller(`${API}/notifications/whatsapp/inbox`)
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get()
  list(@Query() q: InboxListQuery, @CurrentUser() u: AuthUser) {
    const { q: text, status, assignee, tag, unread, unanswered } = q;
    return this.inbox.list({ q: text, status, assignee, tag, unread, unanswered, skip: q.limit ? 0 : q.skip, pageSize: q.limit ?? q.pageSize }, u);
  }

  @Get('counts')
  counts(@CurrentUser() u: AuthUser) {
    return this.inbox.counts(u);
  }

  @Get('kpis')
  kpis(@CurrentUser() u: AuthUser) {
    return this.inbox.kpis(u);
  }

  @Get('staff')
  staff() {
    return this.inbox.staff();
  }

  /** Approved templates, for writing first or after the 24-hour window has closed. */
  @Get('templates')
  templates() {
    return this.inbox.templates();
  }

  @Get('quick-replies')
  quickReplies() {
    return this.inbox.quickReplies();
  }

  @Can('inbox.manage')
  @Post('quick-replies')
  createQuickReply(@Body() dto: QuickReplyDto, @CurrentUser() u: AuthUser) {
    return this.inbox.saveQuickReply(null, dto, u);
  }

  @Can('inbox.manage')
  @Put('quick-replies/:qid')
  updateQuickReply(@Param('qid', ParseUUIDPipe) qid: string, @Body() dto: QuickReplyDto, @CurrentUser() u: AuthUser) {
    return this.inbox.saveQuickReply(qid, dto, u);
  }

  @Can('inbox.manage')
  @Delete('quick-replies/:qid')
  deleteQuickReply(@Param('qid', ParseUUIDPipe) qid: string, @CurrentUser() u: AuthUser) {
    return this.inbox.deleteQuickReply(qid, u);
  }

  /** Opens (or finds) the chat with a number, so staff can write first with a template. */
  @Post('start')
  start(@Body() dto: StartDto, @CurrentUser() u: AuthUser) {
    return this.inbox.start(dto.phone, u);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.inbox.get(id, u);
  }

  @Get(':id/timeline')
  timeline(@Param('id', ParseUUIDPipe) id: string) {
    return this.inbox.timeline(id);
  }

  @Get(':id/athlete')
  athlete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.inbox.athlete(id, u).then((a) => a ?? { none: true });
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.inbox.history(id);
  }

  @Post(':id/seen')
  @HttpCode(200)
  seen(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SeenDto, @CurrentUser() u: AuthUser) {
    return this.inbox.seen(id, u, dto?.messageId);
  }

  @Post(':id/reply')
  reply(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplyDto, @CurrentUser() u: AuthUser) {
    return this.inbox.reply(id, dto.body, dto.replyTo, u, dto);
  }

  @Post(':id/file')
  file(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FileDto, @CurrentUser() u: AuthUser) {
    return this.inbox.replyFile(id, dto, u, dto);
  }

  @Post(':id/template')
  template(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TemplateDto, @CurrentUser() u: AuthUser) {
    return this.inbox.replyTemplate(id, dto, u, dto);
  }

  @Post(':id/status')
  @HttpCode(200)
  status(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto, @CurrentUser() u: AuthUser) {
    return this.inbox.setStatus(id, dto.status, u);
  }

  @Post(':id/assign')
  @HttpCode(200)
  assign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignDto, @CurrentUser() u: AuthUser) {
    return this.inbox.assign(id, dto.assigneeId ?? null, u);
  }

  @Put(':id/tags')
  tags(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TagsDto, @CurrentUser() u: AuthUser) {
    return this.inbox.setTags(id, dto.tags, u);
  }

  @Post(':id/bot')
  @HttpCode(200)
  bot(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BotDto, @CurrentUser() u: AuthUser) {
    return this.inbox.setBot(id, dto.on, u);
  }

  @Post(':id/notes')
  note(@Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto, @CurrentUser() u: AuthUser) {
    return this.inbox.note(id, dto.body, u);
  }

  /** One page of an attached PDF or photo, as a picture. */
  @Get(':id/media/:messageId/pages/:n')
  async mediaPage(@Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string, @Param('n', ParseIntPipe) n: number, @CurrentUser() u: AuthUser, @Res() res: Response) {
    if (n < 1) throw new BadRequestException({ message: 'Pages start at 1', code: 'INVALID_PAGE' });
    const { pages, image } = await this.inbox.mediaPage(id, messageId, n, u);
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Pages': String(pages) }).send(image);
  }

  /** An attachment the person sent (photo, document, voice note), streamed from Meta. */
  @Get(':id/media/:messageId')
  async media(@Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string, @Query('as') as: string | undefined, @CurrentUser() u: AuthUser) {
    // as=caf: a voice message in a form that iPhones play
    const f = await this.inbox.media(id, messageId, u, { caf: as === 'caf' });
    return new StreamableFile(f.bytes, {
      type: f.mimeType,
      disposition: `inline; filename="${f.fileName.replace(/[^\w.\- ]+/g, '_')}"`,
    });
  }
}
