import assert from 'node:assert/strict';
import { test } from 'node:test';
import { oggOpusToCaf, packetSamples } from '../src/voice.ts';

/** One Ogg page; the checksum is not looked at */
function page(packets: Buffer[], granule: number): Buffer {
  const lacing = packets.flatMap((p) => [...Array(Math.floor(p.length / 255)).fill(255), p.length % 255]);
  const head = Buffer.alloc(27);
  head.write('OggS', 0, 'latin1');
  head.writeBigInt64LE(BigInt(granule), 6);
  head[26] = lacing.length;
  return Buffer.concat([head, Buffer.from(lacing), ...packets]);
}
const opusHead = Buffer.alloc(19);
opusHead.write('OpusHead', 0, 'latin1');
opusHead[8] = 1;
opusHead[9] = 1;
opusHead.writeUInt16LE(312, 10);
const tags = Buffer.from('OpusTags\0\0\0\0\0\0\0\0', 'latin1');
/** Wideband speech, 20 ms, one frame */
const speech = (size: number, fill: number) => Buffer.concat([Buffer.from([9 << 3]), Buffer.alloc(size - 1, fill)]);

function chunks(caf: Buffer) {
  assert.equal(caf.toString('latin1', 0, 4), 'caff');
  const out: Record<string, Buffer> = {};
  for (let at = 8; at < caf.length; ) {
    const size = Number(caf.readBigInt64BE(at + 4));
    out[caf.toString('latin1', at, at + 4)] = caf.subarray(at + 12, at + 12 + size);
    at += 12 + size;
  }
  return out;
}

test('a voice message keeps its sound, only the wrapping changes', () => {
  const sound = [speech(40, 1), speech(300, 2), speech(255, 3)];
  const c = chunks(oggOpusToCaf(Buffer.concat([page([opusHead], 0), page([tags], 0), page(sound.slice(0, 2), 1920), page(sound.slice(2), 2700)])));
  assert.deepEqual(Object.keys(c), ['desc', 'chan', 'pakt', 'data']);
  assert.equal(c.desc.readDoubleBE(0), 48_000);
  assert.equal(c.desc.toString('latin1', 8, 12), 'opus');
  assert.deepEqual([c.desc.readUInt32BE(20), c.desc.readUInt32BE(24)], [960, 1]);
  assert.deepEqual(c.data.subarray(4), Buffer.concat(sound));
  // 3 packets of 960 samples: 312 to skip at the start, sound until 2700, the rest is filling
  assert.deepEqual([Number(c.pakt.readBigInt64BE(0)), Number(c.pakt.readBigInt64BE(8)), c.pakt.readInt32BE(16), c.pakt.readInt32BE(20)], [3, 2388, 312, 180]);
  assert.deepEqual([...c.pakt.subarray(24)], [40, 0x82, 0x2c, 0x81, 0x7f]);
});

test('packets of different length are listed with their length', () => {
  const c = chunks(oggOpusToCaf(Buffer.concat([page([opusHead], 0), page([tags], 0), page([speech(10, 1), Buffer.from([(9 << 3) | 1, 5, 5])], 2880)])));
  assert.equal(c.desc.readUInt32BE(20), 0);
  assert.deepEqual([...c.pakt.subarray(24)], [10, 0x87, 0x40, 3, 0x8f, 0x00]);
});

test('lengths from the first byte', () => {
  assert.equal(packetSamples(Buffer.from([0])), 480);
  assert.equal(packetSamples(Buffer.from([3 << 3])), 2880);
  assert.equal(packetSamples(Buffer.from([(31 << 3) | 3, 3])), 2880);
});

test('anything else is refused', () => {
  assert.throws(() => oggOpusToCaf(Buffer.from('this is not a sound file at all')));
  assert.throws(() => oggOpusToCaf(Buffer.concat([page([Buffer.from('\x01vorbis-and-more', 'latin1')], 0)])));
});
