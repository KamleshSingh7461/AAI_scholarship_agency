import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { StorageService } from './storage.service';
import type { Document } from './generated/prisma';

const TIMEOUT_MS = 15_000;
/** Each drawing takes one processor core and up to a few hundred MB */
const AT_ONCE = 2;
const WAITING_MAX = 20;

interface Rendered {
  pages: number;
  image: Uint8Array | null;
}

/** Shows a stored file as pictures, one page at a time, so that the staff app never receives the file itself. */
@Injectable()
export class PagesService {
  private readonly logger = new Logger(PagesService.name);
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly storage: StorageService) {}

  page(d: Document, page: number) {
    return this.render(() => this.storage.getBuffer(d.storageKey), d.mimeType, page);
  }

  async render(load: () => Buffer | Promise<Buffer>, mimeType: string, page: number): Promise<{ pages: number; image: Buffer }> {
    if (this.waiting.length >= WAITING_MAX) throw new ServiceUnavailableException({ message: 'Many documents are being opened. Please try again in a moment.', code: 'BUSY' });
    if (this.running >= AT_ONCE) await new Promise<void>((go) => this.waiting.push(go));
    else this.running++;
    try {
      const r = await this.draw(await load(), mimeType, page);
      if (!r.image) throw new NotFoundException({ message: 'This document has no such page', code: 'NOT_FOUND' });
      return { pages: r.pages, image: Buffer.from(r.image) };
    } finally {
      // Hand the place to the next one, or give it back
      const next = this.waiting.shift();
      if (next) next();
      else this.running--;
    }
  }

  private draw(bytes: Buffer, mimeType: string, page: number): Promise<Rendered> {
    return new Promise((done, fail) => {
      const worker = new Worker(join(__dirname, 'render.worker.js'), { workerData: { bytes, mimeType, page }, resourceLimits: { maxOldGenerationSizeMb: 256 } });
      let answered = false;
      const unreadable = (why: string) => {
        answered = true;
        this.logger.warn(`page not drawn: ${why}`);
        fail(new BadRequestException({ message: 'This file cannot be shown here. Open it in the web portal.', code: 'NOT_SHOWABLE' }));
      };
      const timer = setTimeout(() => {
        unreadable('took too long');
        void worker.terminate();
      }, TIMEOUT_MS);
      worker.once('message', (m: Rendered | { error: string }) => {
        if ('error' in m) unreadable(m.error);
        else {
          answered = true;
          done(m);
        }
        void worker.terminate();
      });
      worker.once('error', (e) => unreadable(e.message));
      worker.once('exit', () => {
        clearTimeout(timer);
        if (!answered) unreadable('stopped');
      });
    });
  }
}
