import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { IsArray, IsBase64, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { randomUUID, createHash } from 'node:crypto';
import { can, hasRole, Role, STAFF_ROLES, type Permission } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, Can, CONTACT_DOCUMENT_TYPES, CurrentUser, fetchUniversityScope, Internal, InternalHttpClient, isUniversityRep, PageQuery, Public, toPage, type AuthUser, type UniversityScope } from '@aci/nest-common';
import type { DocumentConfig } from './config';
import { PagesService } from './pages.service';
import { PrismaService } from './prisma.service';
import { ALLOWED_TYPES, StorageService, SYSTEM_TYPES } from './storage.service';
import type { Document } from './generated/prisma';

export const CATEGORIES = ['ATHLETE_DOCUMENT', 'AGREEMENT_SIGNED', 'MOU', 'UNIVERSITY_LETTER', 'REPORT', 'RECEIPT', 'RENEWAL_DOCUMENT', 'UNIVERSITY_MEDIA', 'OTHER'] as const;
/** Logos, cover photos and gallery images shown on public university pages (served by /api/v1/media/:id). */
export const PUBLIC_MEDIA = 'UNIVERSITY_MEDIA';
/** Categories an athlete may upload themselves. Everything else is staff/system only. */
const ATHLETE_UPLOADABLE = new Set(['ATHLETE_DOCUMENT', 'RENEWAL_DOCUMENT']);

class CreateUploadDto {
  @IsString()
  @Length(1, 200)
  fileName: string;

  @IsIn(Object.keys(ALLOWED_TYPES))
  mimeType: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  sizeBytes: number;

  @IsIn(CATEGORIES as unknown as string[])
  category: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  subType?: string;

  /** Staff uploading on behalf of an athlete. */
  @IsOptional()
  @IsUUID()
  ownerUserId?: string;
}

class ListQuery extends PageQuery {
  @IsOptional()
  @IsUUID()
  ownerUserId?: string;
  @IsOptional()
  @IsIn(CATEGORIES as unknown as string[])
  category?: string;
}

class InternalPageDto {
  @IsString()
  mimeType: string;
  @IsBase64()
  contentBase64: string;
  @IsInt()
  @Min(1)
  page: number;
}

class InternalStoreDto {
  @IsIn(CATEGORIES as unknown as string[])
  category: string;
  @IsOptional()
  @IsString()
  subType?: string;
  @IsOptional()
  @IsUUID()
  ownerUserId?: string;
  @IsString()
  @Length(1, 200)
  fileName: string;
  @IsString()
  mimeType: string;
  @IsBase64()
  contentBase64: string;
  @IsString()
  sourceService: string;
}

class ValidateDto {
  @IsArray()
  @IsUUID('all', { each: true })
  ids: string[];
  @IsOptional()
  @IsUUID()
  ownerUserId?: string;
}

export function view(d: Document) {
  return {
    id: d.id,
    ownerUserId: d.ownerUserId,
    category: d.category,
    subType: d.subType,
    fileName: d.fileName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    status: d.status,
    uploadedAt: d.uploadedAt,
    createdAt: d.createdAt,
  };
}

/** What somebody at a university may open, and the duty it takes. Always only for athletes and papers of their university. */
const REP_NEEDS: Record<string, Permission[]> = {
  ATHLETE_DOCUMENT: ['documents.personal'],
  RENEWAL_DOCUMENT: ['documents.personal'],
  AGREEMENT_SIGNED: ['agreements.read'],
  UNIVERSITY_LETTER: ['awards.record', 'awards.registration'],
  MOU: ['partnerships.read'],
};
/** And what they may upload */
const REP_UPLOAD: Record<string, Permission[]> = { UNIVERSITY_MEDIA: ['universities.profile'], UNIVERSITY_LETTER: ['awards.record', 'awards.registration'] };

/**
 * What staff need to open each kind of document. An athlete's own files (ID, date of birth, medical, marksheets) are for
 * the people who check them and nobody else. A category missing here is closed to staff.
 */
const STAFF_READ: Record<string, Permission> = {
  ATHLETE_DOCUMENT: 'documents.personal',
  RENEWAL_DOCUMENT: 'documents.personal',
  OTHER: 'documents.personal',
  AGREEMENT_SIGNED: 'agreements.read',
  UNIVERSITY_LETTER: 'applications.read',
  MOU: 'partnerships.read',
  RECEIPT: 'payments.read',
  REPORT: 'reports.read',
};

/** What staff need to upload each kind. The rest is only created by the system. */
const STAFF_UPLOAD: Record<string, Permission[]> = {
  ATHLETE_DOCUMENT: ['documents.personal'],
  RENEWAL_DOCUMENT: ['documents.personal'],
  OTHER: ['documents.personal'],
  UNIVERSITY_LETTER: ['awards.record', 'awards.registration', 'partnerships.manage'],
  MOU: ['partnerships.manage'],
  [PUBLIC_MEDIA]: ['catalogue.edit'],
};

const isStaffUser = (u: AuthUser) => hasRole(u, ...STAFF_ROLES);
const staffMayRead = (u: AuthUser, category: string) => category === PUBLIC_MEDIA || (!!STAFF_READ[category] && can(u, STAFF_READ[category]));

@ApiTags('documents')
@Controller(`${API}/documents`)
export class DocumentsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: DocumentConfig,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
    private readonly pages: PagesService,
  ) {}

  private async canRead(u: AuthUser, d: Document): Promise<boolean> {
    if (d.ownerUserId && d.ownerUserId === u.id) return true;
    if (isStaffUser(u)) return staffMayRead(u, d.category);
    if (isUniversityRep(u)) {
      if (d.category === PUBLIC_MEDIA) return true;
      const needs = REP_NEEDS[d.category];
      if (!needs || !can(u, ...needs)) return false;
      if (d.category === 'UNIVERSITY_LETTER' && d.uploadedById === u.id) return true;
      if (d.category === 'MOU') return !!u.universityId && (await this.http.get<string[]>('university', `/internal/universities/${u.universityId}/documents`)).includes(d.id);
      // The athlete's agreement with us: it holds their admin fee
      if (d.category === 'AGREEMENT_SIGNED' && d.subType?.startsWith('AGENCY')) return false;
      const scope = await fetchUniversityScope(this.http, u);
      // An athlete can also have papers with another university, so everything but their own documents is matched by file.
      // Files with the athlete's address (ID, address proof) and the signed agreements, which name their address, phone and
      // email: only once the scholarship at this university is awarded. Until then the university reaches them through us.
      const contacts = !!d.ownerUserId && (scope.contactUserIds ?? []).includes(d.ownerUserId);
      if (d.category === 'ATHLETE_DOCUMENT') return !!d.ownerUserId && scope.athleteUserIds.includes(d.ownerUserId) && (contacts || !CONTACT_DOCUMENT_TYPES.includes(d.subType ?? ''));
      if (d.category === 'AGREEMENT_SIGNED' && d.ownerUserId && !contacts) return false;
      return scope.documentIds.includes(d.id) || (!!d.ownerUserId && d.category === 'AGREEMENT_SIGNED' && (await this.agreements(scope)).includes(d.id));
    }
    return false;
  }

  /** The signing service knows a signed agreement first; yearly ones only it knows. */
  private agreements(scope: UniversityScope) {
    return this.http.post<string[]>('esign', '/internal/envelopes/signed-documents', { awardIds: scope.awardIds, awardYearIds: scope.awardYearIds });
  }

  private async getReadable(id: string, u: AuthUser): Promise<Document> {
    const d = await this.prisma.document.findUnique({ where: { id } });
    if (!d || d.status === 'DELETED') throw new NotFoundException({ message: 'Document not found', code: 'NOT_FOUND' });
    if (u.phoneNotApproved && STAFF_READ[d.category] === 'documents.personal' && can({ roles: u.roles }, 'documents.personal')) {
      throw new ForbiddenException({ message: 'An admin has to approve this phone for ID checks first', code: 'PHONE_NOT_APPROVED' });
    }
    if (!(await this.canRead(u, d))) throw new ForbiddenException({ message: 'You cannot access this document', code: 'FORBIDDEN' });
    return d;
  }

  /** Step 1 of an upload: returns a presigned POST the browser sends the file to directly. */
  @Post('uploads')
  async createUpload(@Body() dto: CreateUploadDto, @CurrentUser() u: AuthUser) {
    const isStaff = isStaffUser(u);
    // Pictures for its own page, and the letters it decides with
    const repUpload = isUniversityRep(u) && !!REP_UPLOAD[dto.category] && can(u, ...REP_UPLOAD[dto.category]);
    if (isStaff && !can(u, ...(STAFF_UPLOAD[dto.category] ?? []))) {
      throw new ForbiddenException({ message: 'You cannot upload this kind of document', code: 'FORBIDDEN' });
    }
    if (!isStaff && !repUpload && !ATHLETE_UPLOADABLE.has(dto.category)) {
      throw new ForbiddenException({ message: 'You cannot upload this kind of document', code: 'FORBIDDEN' });
    }
    if (dto.category === PUBLIC_MEDIA && !dto.mimeType.startsWith('image/')) {
      throw new BadRequestException({ message: 'Only JPG, PNG or WebP images can be used here', code: 'IMAGE_REQUIRED' });
    }
    if (repUpload) dto.ownerUserId = undefined;
    if (dto.ownerUserId && !isStaff && dto.ownerUserId !== u.id) {
      throw new ForbiddenException({ message: 'You can only upload your own documents', code: 'FORBIDDEN' });
    }
    const maxBytes = this.config.env.DOCUMENT_MAX_UPLOAD_MB * 1024 * 1024;
    if (dto.sizeBytes > maxBytes) {
      throw new BadRequestException({ message: `Files must be under ${this.config.env.DOCUMENT_MAX_UPLOAD_MB} MB`, code: 'FILE_TOO_LARGE' });
    }
    const owner = dto.ownerUserId ?? (isStaff || repUpload ? null : u.id);
    const id = randomUUID();
    const ext = ALLOWED_TYPES[dto.mimeType].ext;
    const key = `${dto.category.toLowerCase()}/${owner ?? 'system'}/${new Date().getUTCFullYear()}/${id}.${ext}`;
    const doc = await this.prisma.document.create({
      data: {
        id,
        ownerUserId: owner,
        uploadedById: u.id,
        category: dto.category,
        subType: dto.subType,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
        storageKey: key,
      },
    });
    const upload = await this.storage.presignUpload(key, dto.mimeType, maxBytes);
    return { document: view(doc), upload, maxBytes };
  }

  /** Step 2: verifies the object really landed and is what it claims to be. */
  @Post(':id/complete')
  @HttpCode(200)
  async complete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const d = await this.prisma.document.findUnique({ where: { id } });
    if (!d || d.uploadedById !== u.id) throw new NotFoundException({ message: 'Upload not found', code: 'NOT_FOUND' });
    if (d.status === 'AVAILABLE') return view(d);
    const head = await this.storage.head(d.storageKey);
    if (!head) throw new BadRequestException({ message: 'The file has not been uploaded yet', code: 'UPLOAD_MISSING' });
    const bytes = await this.storage.readHead(d.storageKey, 16);
    const okType = ALLOWED_TYPES[d.mimeType]?.magic(bytes);
    if (!okType) {
      await this.storage.delete(d.storageKey).catch(() => undefined);
      const rejected = await this.prisma.document.update({ where: { id }, data: { status: 'REJECTED', rejectReason: 'File content does not match its type' } });
      throw new BadRequestException({ message: 'The file appears to be corrupted or is not a real PDF/image', code: 'INVALID_FILE', document: view(rejected) });
    }
    const updated = await this.prisma.document.update({
      where: { id },
      data: { status: 'AVAILABLE', sizeBytes: Number(head.ContentLength ?? d.sizeBytes), uploadedAt: new Date() },
    });
    return view(updated);
  }

  @Get()
  async list(@Query() q: ListQuery, @CurrentUser() u: AuthUser) {
    const isStaff = isStaffUser(u);
    const owner = isStaff ? q.ownerUserId : u.id;
    const readable = isStaff ? CATEGORIES.filter((c) => staffMayRead(u, c)) : [...CATEGORIES];
    const where = {
      status: 'AVAILABLE',
      ...(owner ? { ownerUserId: owner } : {}),
      category: { in: q.category ? readable.filter((c) => c === q.category) : readable },
    };
    const [items, total] = await Promise.all([
      this.prisma.document.findMany({ where, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.document.count({ where }),
    ]);
    return toPage(items.map(view), total, q);
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return view(await this.getReadable(id, u));
  }

  @Get(':id/url')
  async url(@Param('id', ParseUUIDPipe) id: string, @Query('inline') inline: string | undefined, @CurrentUser() u: AuthUser) {
    const d = await this.getReadable(id, u);
    if (d.status !== 'AVAILABLE') throw new BadRequestException({ message: 'Document is not available', code: 'NOT_AVAILABLE' });
    // On a phone an ID is only shown page by page, never handed over as a file
    if (u.staffApp && STAFF_READ[d.category] === 'documents.personal') throw new ForbiddenException({ message: 'This document can only be viewed in the app', code: 'VIEW_ONLY' });
    const expiresIn = 300;
    if (d.ownerUserId !== u.id) await this.audit.log(u, { action: 'document.view', entityType: 'Document', entityId: id });
    return { url: await this.storage.presignDownload(d.storageKey, d.fileName, inline === '1' || inline === 'true', expiresIn), expiresIn };
  }

  /** One page as a picture, for the staff app. Every opening is recorded; turning pages within 10 minutes is the same opening. */
  @Get(':id/pages/:n')
  async page(@Param('id', ParseUUIDPipe) id: string, @Param('n', ParseIntPipe) n: number, @CurrentUser() u: AuthUser, @Res() res: Response) {
    const d = await this.getReadable(id, u);
    if (d.status !== 'AVAILABLE') throw new BadRequestException({ message: 'Document is not available', code: 'NOT_AVAILABLE' });
    if (n < 1) throw new BadRequestException({ message: 'Pages start at 1', code: 'INVALID_PAGE' });
    const { pages, image } = await this.pages.page(d, n);
    const recent = { actorId: u.id, action: 'document.view', entityType: 'Document', entityId: id, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } };
    if (d.ownerUserId !== u.id && (n === 1 || !(await this.prisma.auditLog.count({ where: recent })))) await this.audit.log(u, { action: 'document.view', entityType: 'Document', entityId: id });
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Pages': String(pages) }).send(image);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const d = await this.getReadable(id, u);
    if (d.ownerUserId !== u.id && !can(u, 'documents.delete')) {
      throw new ForbiddenException({ message: 'You cannot delete this document', code: 'FORBIDDEN' });
    }
    // Signed agreements and MoUs are legal records: never deletable through the API.
    if (['AGREEMENT_SIGNED', 'MOU', 'UNIVERSITY_LETTER', 'RECEIPT'].includes(d.category)) {
      throw new ForbiddenException({ message: 'This document is a legal record and cannot be deleted', code: 'IMMUTABLE' });
    }
    await this.prisma.document.update({ where: { id }, data: { status: 'DELETED', deletedAt: new Date() } });
    await this.audit.log(u, { action: 'document.delete', entityType: 'Document', entityId: id, before: view(d) });
  }
}

/**
 * Public images for university pages (logos, covers, galleries). Only UNIVERSITY_MEDIA documents are served;
 * the browser is redirected to a short-lived signed storage URL.
 */
@Controller(`${API}/media`)
@Public()
export class PublicMediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Get(':id')
  async media(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const d = await this.prisma.document.findUnique({ where: { id } });
    if (!d || d.category !== PUBLIC_MEDIA || d.status !== 'AVAILABLE') throw new NotFoundException({ message: 'Image not found', code: 'NOT_FOUND' });
    const url = await this.storage.presignDownload(d.storageKey, d.fileName, true, 3600);
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.redirect(302, url);
  }
}

@Controller('internal/documents')
@Internal()
export class InternalDocumentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly pages: PagesService,
  ) {}

  /** One page of a file that is kept somewhere else (a WhatsApp attachment), as a picture. */
  @Post('page')
  @HttpCode(200)
  async page(@Body() dto: InternalPageDto) {
    const { pages, image } = await this.pages.render(() => Buffer.from(dto.contentBase64, 'base64'), dto.mimeType, dto.page);
    return { pages, imageBase64: image.toString('base64') };
  }

  /** Services store generated files (signed agreements, receipts, reports). */
  @Post()
  async store(@Body() dto: InternalStoreDto) {
    if (!SYSTEM_TYPES.has(dto.mimeType)) throw new BadRequestException({ message: `Unsupported type ${dto.mimeType}` });
    const buf = Buffer.from(dto.contentBase64, 'base64');
    const id = randomUUID();
    const ext = dto.fileName.includes('.') ? dto.fileName.split('.').pop() : 'bin';
    const key = `${dto.category.toLowerCase()}/${dto.ownerUserId ?? 'system'}/${new Date().getUTCFullYear()}/${id}.${ext}`;
    await this.storage.put(key, buf, dto.mimeType);
    const doc = await this.prisma.document.create({
      data: {
        id,
        ownerUserId: dto.ownerUserId,
        category: dto.category,
        subType: dto.subType,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        sizeBytes: buf.length,
        storageKey: key,
        sha256: createHash('sha256').update(buf).digest('hex'),
        status: 'AVAILABLE',
        sourceService: dto.sourceService,
        uploadedAt: new Date(),
      },
    });
    return view(doc);
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return view(await this.prisma.document.findUniqueOrThrow({ where: { id } }));
  }

  @Get(':id/url')
  async url(@Param('id', ParseUUIDPipe) id: string) {
    const d = await this.prisma.document.findUniqueOrThrow({ where: { id } });
    return { url: await this.storage.presignDownload(d.storageKey, d.fileName, true, 900) };
  }

  @Get(':id/content')
  async content(@Param('id', ParseUUIDPipe) id: string) {
    const d = await this.prisma.document.findUniqueOrThrow({ where: { id } });
    const buf = await this.storage.getBuffer(d.storageKey);
    return { ...view(d), contentBase64: buf.toString('base64') };
  }

  /** When each staff member, whatever their role, last opened each of these documents, newest first (document.view in the audit log). */
  @Post('views')
  @HttpCode(200)
  async views(@Body() body: { ids: string[] }) {
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x) => typeof x === 'string').slice(0, 2000) : [];
    if (!ids.length) return [];
    const rows = await this.prisma.auditLog.findMany({
      where: { entityType: 'Document', entityId: { in: ids }, action: 'document.view', actorRole: { in: STAFF_ROLES } },
      distinct: ['entityId', 'actorId'],
      orderBy: { createdAt: 'desc' },
      select: { entityId: true, actorId: true, createdAt: true },
    });
    return rows.map((r) => ({ documentId: r.entityId, userId: r.actorId, at: r.createdAt }));
  }

  /** Checks that documents exist, are uploaded, and (optionally) belong to the given user. */
  @Post('validate')
  @HttpCode(200)
  async validate(@Body() dto: ValidateDto) {
    const docs = await this.prisma.document.findMany({ where: { id: { in: dto.ids } } });
    const byId = new Map(docs.map((d) => [d.id, d]));
    return dto.ids.map((id) => {
      const d = byId.get(id);
      const ok = !!d && d.status === 'AVAILABLE' && (!dto.ownerUserId || d.ownerUserId === dto.ownerUserId);
      return { id, ok, document: d ? { ...view(d), uploadedById: d.uploadedById } : null };
    });
  }
}

@ApiTags('documents')
@Controller(`${API}/documents/admin`)
@Can('athletes.verify')
export class DocumentsAdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stats')
  async stats() {
    const rows = await this.prisma.document.groupBy({ by: ['category', 'status'], _count: { _all: true } });
    return rows.map((r) => ({ category: r.category, status: r.status, count: r._count._all }));
  }
}
