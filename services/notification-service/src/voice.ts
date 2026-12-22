/**
 * WhatsApp voice messages are Opus sound in an Ogg file, which iPhones cannot play. The same sound in Apple's CAF
 * container plays there. Only the wrapping changes: nothing is decoded, so nothing is lost.
 */
const RATE = 48_000;

/** Length of one Opus packet in samples, read from its first byte (RFC 6716, section 3.1). */
export function packetSamples(p: Buffer): number {
  const config = p[0] >> 3;
  const frame = config < 12 ? [480, 960, 1920, 2880][config & 3] : config < 16 ? [480, 960][config & 1] : [120, 240, 480, 960][config & 3];
  const frames = [1, 2, 2, (p[1] ?? 0) & 0x3f][p[0] & 3];
  return frame * frames;
}

function oggPackets(ogg: Buffer): { packets: Buffer[]; granule: number } {
  const packets: Buffer[] = [];
  let part: Buffer[] = [];
  let granule = 0;
  for (let at = 0; at + 27 <= ogg.length; ) {
    if (ogg.toString('latin1', at, at + 4) !== 'OggS') throw new Error('not an Ogg file');
    const g = ogg.readBigInt64LE(at + 6);
    if (g > 0n) granule = Number(g);
    const segments = ogg.subarray(at + 27, at + 27 + ogg[at + 26]);
    let from = at + 27 + segments.length;
    for (const size of segments) {
      part.push(ogg.subarray(from, from + size));
      from += size;
      // A piece of 255 bytes goes on in the next one, also over a page's end
      if (size < 255) {
        packets.push(Buffer.concat(part));
        part = [];
      }
    }
    at = from;
  }
  return { packets, granule };
}

const chunk = (type: string, body: Buffer) => {
  const head = Buffer.alloc(12);
  head.write(type, 0, 'latin1');
  head.writeBigInt64BE(BigInt(body.length), 4);
  return Buffer.concat([head, body]);
};
/** Whole numbers in 7-bit pieces, the highest first */
const varint = (n: number) => {
  const out = [n & 0x7f];
  for (let rest = Math.floor(n / 128); rest > 0; rest = Math.floor(rest / 128)) out.unshift((rest & 0x7f) | 0x80);
  return out;
};

export function oggOpusToCaf(ogg: Buffer): Buffer {
  const { packets, granule } = oggPackets(ogg);
  const [head, , ...sound] = packets;
  if (head?.toString('latin1', 0, 8) !== 'OpusHead' || head.length < 12) throw new Error('not Opus sound');
  const data = sound.filter((p) => p.length);
  if (!data.length) throw new Error('no sound');
  const channels = head[9];
  const skip = head.readUInt16LE(10);
  const lengths = data.map(packetSamples);
  const total = lengths.reduce((a, b) => a + b, 0);
  const even = lengths.every((l) => l === lengths[0]);
  const valid = Math.max(0, Math.min(total, granule || total) - skip);

  const desc = Buffer.alloc(32);
  desc.writeDoubleBE(RATE, 0);
  desc.write('opus', 8, 'latin1');
  desc.writeUInt32BE(even ? lengths[0] : 0, 20);
  desc.writeUInt32BE(channels, 24);
  const layout = Buffer.alloc(12);
  layout.writeUInt32BE(channels === 2 ? (101 << 16) | 2 : (100 << 16) | 1, 0);
  const table = Buffer.alloc(24);
  table.writeBigInt64BE(BigInt(data.length), 0);
  table.writeBigInt64BE(BigInt(valid), 8);
  table.writeInt32BE(skip, 16);
  table.writeInt32BE(Math.max(0, total - skip - valid), 20);
  const sizes = Buffer.from(data.flatMap((p, i) => [...varint(p.length), ...(even ? [] : varint(lengths[i]))]));

  return Buffer.concat([
    Buffer.from([0x63, 0x61, 0x66, 0x66, 0, 1, 0, 0]), // "caff", version 1
    chunk('desc', desc),
    chunk('chan', layout),
    chunk('pakt', Buffer.concat([table, sizes])),
    chunk('data', Buffer.concat([Buffer.alloc(4), ...data])),
  ]);
}
