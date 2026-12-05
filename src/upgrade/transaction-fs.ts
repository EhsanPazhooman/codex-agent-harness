import { constants, type BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import type { ProjectRoot } from '../infrastructure/paths';
import { MANIFEST_PATH } from '../installer/catalog';
import { decodeUtf8 } from '../installer/observation';
import { missing, sameIdentity, sameStamp } from '../sync/observation';
import { HARNESS, LOCK, UPGRADE_STAGING } from '../sync/paths';
import { TransactionBudget } from '../sync/transaction-fs';
import { equal, fail, filePaths, image, JOURNAL, LEASE_WITNESS, PROGRESS, publishedStamp, type Image } from './journal';

const noFollow = process.platform === 'win32' ? 0 : (constants.O_NOFOLLOW ?? 0) | constants.O_NONBLOCK;
export const targets = new Set([...filePaths, MANIFEST_PATH]);
const slotName = /^(?:backup|candidate|publish|restore)-[0-6]\.bin(?![\s\S])/;
export const progressFile = (name: typeof PROGRESS[number]) => name + '.mark';
const probeNames = ['link-check.bin', 'link-check-peer.bin'] as const;
const allowedNames = new Set([JOURNAL, LEASE_WITNESS, ...probeNames, ...PROGRESS.map(progressFile)]);

export async function inspectPath(absolute: string, directory: boolean, linkCount = 1n): Promise<BigIntStats | null> {
  if (Buffer.byteLength(absolute) > 4096) return fail('UPGRADE_PATH_LIMIT');
  let first: BigIntStats;
  try { first = await fs.lstat(absolute, {bigint: true}); }
  catch (error) { if (missing(error)) return null; throw error; }
  if (first.isSymbolicLink() || first.ino <= 0n ||
      (directory ? !first.isDirectory() : !first.isFile() || first.nlink !== linkCount) ||
      await fs.realpath(absolute) !== absolute ||
      !sameStamp(first, await fs.lstat(absolute, {bigint: true}))) return fail('UPGRADE_UNSAFE_PATH');
  return first;
}

/** Closed paths and bounded operations for one upgrade or recovery. */
export class UpgradeFiles {
  readonly #budget = new TransactionBudget();
  readonly #stagePath: string;
  constructor(readonly root: ProjectRoot, readonly rootStat: BigIntStats,
    readonly harnessStat: BigIntStats, readonly stageStat: BigIntStats) {
    this.#stagePath = join(root.canonical, UPGRADE_STAGING);
  }

  #slot(name: string): string {
    if (!allowedNames.has(name) && !slotName.test(name)) return fail('UPGRADE_JOURNAL_INVALID');
    return join(this.#stagePath, name);
  }

  async stat(name: string, directory = false, links = 1n) {
    this.#budget.action();
    return inspectPath(name, directory, links);
  }

  async guard(): Promise<void> {
    for (const [absolute, expected] of [[this.root.canonical, this.rootStat],
      [join(this.root.canonical, HARNESS), this.harnessStat], [this.#stagePath, this.stageStat]] as const) {
      const current = await this.stat(absolute, true);
      if (!current || !sameIdentity(current, expected) || current.mode !== expected.mode ||
          current.birthtimeNs !== expected.birthtimeNs) return fail('UPGRADE_OBSERVATION_CHANGED');
    }
  }

  async names(): Promise<Set<string>> {
    await this.guard();
    const prior = await this.stat(this.#stagePath, true);
    if (!prior) return fail('UPGRADE_OBSERVATION_CHANGED');
    const names = new Set<string>();
    const dir = await fs.opendir(this.#stagePath, {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
    try {
      for (;;) {
        this.#budget.action();
        const entry = await dir.read();
        if (!entry) break;
        if (!Buffer.isBuffer(entry.name) || names.size >= 36) return fail('UPGRADE_STAGE_CONTENTS');
        const name = decodeUtf8(entry.name);
        this.#slot(name);
        if (names.has(name)) return fail('UPGRADE_STAGE_CONTENTS');
        names.add(name);
      }
    } finally { await dir.close(); }
    await this.guard();
    const after = await this.stat(this.#stagePath, true);
    if (!after || !sameStamp(prior, after)) return fail('UPGRADE_OBSERVATION_CHANGED');
    return names;
  }

  async #read(absolute: string, links = 1n, limit = MAX_FILE_BYTES): Promise<{fact: Image; bytes: Buffer; stat: BigIntStats}> {
    await this.guard();
    const stat = await this.stat(absolute, false, links);
    if (!stat || stat.size > BigInt(limit) || stat.size < 0n) return fail('UPGRADE_IMAGE_UNAVAILABLE');
    const bytes = Buffer.alloc(Number(stat.size));
    const handle = await fs.open(absolute, constants.O_RDONLY | noFollow);
    try {
      const verify = async () => {
        await this.guard();
        const now = await this.stat(absolute, false, links);
        if (!now || !sameStamp(now, stat) || !sameStamp(stat, await handle.stat({bigint: true}))) {
          return fail('UPGRADE_OBSERVATION_CHANGED');
        }
      };
      await verify();
      this.#budget.read(bytes.length);
      for (let offset = 0; offset < bytes.length;) {
        this.#budget.action();
        const {bytesRead} = await handle.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) return fail('UPGRADE_IMAGE_UNAVAILABLE');
        offset += bytesRead;
      }
      await verify();
    } finally { await handle.close(); }
    this.#budget.hash(bytes);
    return {fact: image(stat, bytes), bytes, stat};
  }

  async read(name: string, expected?: Image) {
    const result = await this.#read(this.#slot(name), 1n, name === JOURNAL ? 64 * 1024 : MAX_FILE_BYTES);
    if (expected && !equal(result.fact, expected)) return fail('UPGRADE_STAGE_IMAGE_CHANGED');
    return result;
  }

  readPrimaryLock() {
    return this.#read(join(this.root.canonical, LOCK), 1n, 16 * 1024);
  }

  async create(name: string, bytes: Buffer, mode = 0o600): Promise<Image> {
    const absolute = this.#slot(name);
    const max = name === JOURNAL ? 64 * 1024 : MAX_FILE_BYTES;
    if (bytes.length > max) return fail('UPGRADE_IMAGE_LIMIT');
    await this.guard();
    const handle = await fs.open(absolute, 'wx', mode);
    let written: BigIntStats;
    try {
      const opened = await handle.stat({bigint: true});
      const pathStat = await this.stat(absolute);
      if (!pathStat || !sameStamp(opened, pathStat) || opened.size !== 0n) return fail('UPGRADE_OBSERVATION_CHANGED');
      await handle.writeFile(bytes);
      await handle.sync();
      written = await handle.stat({bigint: true});
      if (!sameIdentity(opened, written)) return fail('UPGRADE_OBSERVATION_CHANGED');
    } finally { await handle.close(); }
    const verified = await this.read(name);
    if (!verified.bytes.equals(bytes) || !sameStamp(written, verified.stat)) return fail('UPGRADE_STAGE_IMAGE_CHANGED');
    await this.flushDirectory(this.#stagePath, this.stageStat);
    return verified.fact;
  }

  async flushDirectory(absolute: string, expected: BigIntStats): Promise<void> {
    if (process.platform === 'win32') return;
    await this.guard();
    const handle = await fs.open(absolute, constants.O_RDONLY | constants.O_DIRECTORY | noFollow);
    try {
      if (!sameIdentity(expected, await handle.stat({bigint: true}))) return fail('UPGRADE_OBSERVATION_CHANGED');
      await handle.sync();
    } finally { await handle.close(); }
  }

  async prepare(checkLease: () => Promise<void>): Promise<void> {
    await this.flushDirectory(join(this.root.canonical, HARNESS), this.harnessStat);
    const [original, peer] = probeNames;
    await checkLease();
    const expected = await this.create(original, Buffer.from('upgrade-link-check\n'));
    await checkLease();
    await this.read(original, expected);
    const source = this.#slot(original);
    const link = this.#slot(peer);
    await fs.link(source, link);
    const first = await this.#read(source, 2n);
    const second = await this.#read(link, 2n);
    if (!sameStamp(first.stat, second.stat) || first.fact.hash !== expected.hash ||
        !equal(publishedStamp(first.fact.stamp).filter((_, index) => index !== 3),
          publishedStamp(expected.stamp).filter((_, index) => index !== 3))) return fail('UPGRADE_LINK_UNVERIFIED');
    await checkLease();
    const livePeer = await this.stat(link, false, 2n);
    if (!livePeer || !sameStamp(livePeer, second.stat)) return fail('UPGRADE_LINK_UNVERIFIED');
    await fs.unlink(link);
    const remaining = await this.read(original);
    if (!sameIdentity(remaining.stat, first.stat) || remaining.fact.hash !== expected.hash) return fail('UPGRADE_LINK_UNVERIFIED');
    await checkLease();
    await this.read(original, remaining.fact);
    await fs.unlink(source);
    await this.flushDirectory(this.#stagePath, this.stageStat);
  }

  /** Removal is only of a rechecked original. Link creation cannot clobber a late destination. */
  async replace(path: string, expected: Image, slot: string, candidate: Image, parent: BigIntStats,
    checkLease: () => Promise<void>): Promise<void> {
    if (!targets.has(path)) return fail('UPGRADE_JOURNAL_INVALID');
    const destination = join(this.root.canonical, path);
    const source = this.#slot(slot);
    await this.read(slot, candidate);
    const current = await this.#read(destination);
    const closest = dirname(destination);
    const directory = await this.stat(closest, true);
    if (!equal(current.fact, expected) || !directory || !sameStamp(directory, parent) ||
        directory.dev !== this.stageStat.dev) return fail('UPGRADE_OBSERVATION_CHANGED');
    await checkLease();
    await this.guard();
    const fresh = await this.stat(destination);
    const freshParent = await this.stat(closest, true);
    if (!fresh || !freshParent || !sameStamp(fresh, current.stat) || !sameStamp(freshParent, directory)) {
      return fail('UPGRADE_OBSERVATION_CHANGED');
    }
    await fs.unlink(destination);
    await checkLease();
    await this.read(slot, candidate);
    const beforeLink = await this.stat(closest, true);
    if (!beforeLink || !sameIdentity(beforeLink, directory)) return fail('UPGRADE_OBSERVATION_CHANGED');
    await fs.link(source, destination);
    const linked = await this.#read(destination, 2n);
    const sourceStat = await this.stat(source, false, 2n);
    const expectedPair = [...candidate.stamp];
    expectedPair[3] = '2';
    if (!sourceStat || !sameStamp(linked.stat, sourceStat) ||
        linked.fact.hash !== candidate.hash || !equal(publishedStamp(linked.fact.stamp), publishedStamp(expectedPair))) {
      return fail('UPGRADE_LINK_UNVERIFIED');
    }
    await checkLease();
    const finalSource = await this.stat(source, false, 2n);
    const finalTarget = await this.stat(destination, false, 2n);
    if (!finalSource || !finalTarget || !sameStamp(sourceStat, finalSource) || !sameStamp(sourceStat, finalTarget)) {
      return fail('UPGRADE_LINK_UNVERIFIED');
    }
    await fs.unlink(source);
    const published = await this.#read(destination);
    if (published.fact.hash !== candidate.hash || !equal(publishedStamp(published.fact.stamp), publishedStamp(candidate.stamp))) {
      return fail('UPGRADE_LINK_UNVERIFIED');
    }
    await this.flushDirectory(closest, directory);
    await this.flushDirectory(this.#stagePath, this.stageStat);
  }

  async cleanup(expected: ReadonlyMap<string, Image>, checkLease: () => Promise<void>, verifyTerminal: () => Promise<void>): Promise<void> {
    if (!equal([...(await this.names())].sort(), [...expected.keys()].sort())) return fail('UPGRADE_STAGE_CONTENTS');
    for (const [name, fact] of expected) await this.read(name, fact);
    const ordered = [...expected].sort(([a], [b]) => Number(a === JOURNAL) - Number(b === JOURNAL));
    for (const [name, fact] of ordered) {
      await checkLease();
      await this.read(name, fact);
      await fs.unlink(this.#slot(name));
    }
    await verifyTerminal();
    await checkLease();
    if ((await this.names()).size) return fail('UPGRADE_STAGE_CONTENTS');
    await this.flushDirectory(this.#stagePath, this.stageStat);
    await fs.rmdir(this.#stagePath);
    // The checked stage is now absent, so guard only the original parent for its directory flush.
    if (process.platform !== 'win32') {
      const harness = join(this.root.canonical, HARNESS);
      const current = await this.stat(harness, true);
      if (!current || !sameIdentity(current, this.harnessStat)) return fail('UPGRADE_OBSERVATION_CHANGED');
      const handle = await fs.open(harness, constants.O_RDONLY | constants.O_DIRECTORY | noFollow);
      try {
        if (!sameIdentity(current, await handle.stat({bigint: true}))) return fail('UPGRADE_OBSERVATION_CHANGED');
        await handle.sync();
      } finally { await handle.close(); }
    }
  }
}
