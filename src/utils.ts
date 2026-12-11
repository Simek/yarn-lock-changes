import semverCompare from 'semver/functions/compare';
import semverMajor from 'semver/functions/major';

import { type BerryYarnEntry, type ClassicYarnEntry, type LockChanges, type ParsedLock, type StausType } from './types';

export const STATUS = {
  ADDED: 'ADDED',
  UPDATED: 'UPDATED',
  DOWNGRADED: 'DOWNGRADED',
  REMOVED: 'REMOVED',
} satisfies Record<StausType, StausType>;

export const STATUS_ORDER: StausType[] = [STATUS.ADDED, STATUS.UPDATED, STATUS.DOWNGRADED, STATUS.REMOVED];

export function countStatuses(lockChanges: LockChanges[], statusToCount: string) {
  return lockChanges.filter(({ status }) => status === statusToCount).length;
}

function formatLockEntry({ object }: ParsedLock): Map<string, Set<string>> {
  const packages = new Map<string, Set<string>>();

  for (const [key, { version }] of Object.entries(object)) {
    const name = key.slice(0, key.indexOf('@', key.startsWith('@') ? 1 : 0));
    const versions = packages.get(name) ?? new Set<string>();
    versions.add(version);
    packages.set(name, versions);
  }

  return packages;
}

function detectYarnVersion(lines: string[]) {
  if (lines[1].includes('v1')) {
    return {
      version: 1,
      skipLines: 4,
    };
  } else if (lines[4].includes('version:')) {
    const lockVersion = Number.parseInt(lines[4].split('version: ')[1]);
    return {
      version: lockVersion <= 4 ? 2 : 3,
      skipLines: 7,
    };
  }
  return {
    version: undefined,
    skipLines: undefined,
  };
}

function constructClassicEntry(entryLines: string[]): ClassicYarnEntry {
  const keys = entryLines[0].replaceAll(':', '').split(',');

  const dependencies = entryLines[4]
    ? Object.assign(
        {},
        ...entryLines.splice(5).map(dependencyLine => {
          const parts = dependencyLine.trim().split(' ');
          if (parts.length === 2) {
            return {
              [parts[0]]: parts[1],
            };
          } else {
            return {};
          }
        })
      )
    : undefined;

  const entryObject = {
    version: findLockLineValue(entryLines, 'version'),
    resolved: findLockLineValue(entryLines, 'resolved'),
    integrity: findLockLineValue(entryLines, 'integrity'),
    dependencies,
  };

  return Object.assign({}, ...keys.map(key => ({ [key.trim()]: entryObject })));
}

function findLockLineValue(lines: string[], keyString: string) {
  const foundLine = lines.find(line => line.includes(`${keyString} `));
  return foundLine ? foundLine.split(`${keyString} `)[1] : undefined;
}

function constructBerryEntry(entryLines: string[]): BerryYarnEntry {
  const keys = entryLines[0]
    .replace(/@(npm|yarn|workspace):/g, '@')
    .replaceAll(':', '')
    .split(',')
    .map(line => line.trim());

  const version = findLockLineValue(entryLines, 'version:');
  const isLocal = version?.includes('use.local');

  const endFields = entryLines.splice(isLocal ? -3 : -4);
  const peerBlockStart = entryLines.findIndex(entry => entry.includes('peerDependencies:'));
  const peerFields = peerBlockStart !== -1 ? entryLines.splice(-(entryLines.length - peerBlockStart)) : undefined;

  const dependenciesBlockStart = entryLines.findIndex(entry => entry.includes('dependencies:'));
  const dependencies = dependenciesBlockStart !== -1 ? entryLines.splice(4).map(parseDependencyLine) : undefined;

  const peerBlockEnd = peerFields ? peerFields.findIndex(entry => entry.includes('peerDependenciesMeta:')) : 0;
  const peerDependencies =
    peerFields && peerFields[0]?.includes('peerDependencies:')
      ? peerFields.splice(-(peerFields.length - peerBlockEnd)).map(parseDependencyLine)
      : undefined;

  const integrity = !isLocal && endFields[0].split('checksum: ')[1];
  const resolution = findLockLineValue(entryLines, 'resolution:');

  const entryObject = {
    version,
    resolved: resolution?.includes('@workspace:') ? 'workspace' : resolution,
    integrity,
    language: endFields[isLocal ? 0 : 1].split('languageName: ')[1],
    link: endFields[isLocal ? 1 : 2].split('linkType: ')[1],
    dependencies,
    peerDependencies,
  };

  return Object.assign({}, ...keys.map(key => ({ [key.trim()]: entryObject })));
}

function parseDependencyLine(dependencyLine: string) {
  const parts = dependencyLine.split(' ');
  if (parts.length === 2) {
    return {
      [parts[0]]: parts[1],
    };
  } else {
    return {};
  }
}

export function parseLock(content: string): ParsedLock {
  const lines = content.replace(/[\r"]/g, '').split('\n');

  const metadata = detectYarnVersion(lines);

  if (!metadata.version || metadata.skipLines === undefined) {
    return {
      type: 'error',
      object: {},
    };
  }

  lines.splice(0, metadata.skipLines);

  const entryConstructor = metadata.version === 1 ? constructClassicEntry : constructBerryEntry;
  const maxIndex = lines.length - 1;

  const entryChunks: string[][] = [];
  let currentChunk: string[] = [];

  lines.forEach((line, idx) => {
    currentChunk.push(line);

    if (line === '' || idx === maxIndex) {
      if (currentChunk.length >= 4) {
        entryChunks.push(currentChunk);
      }
      currentChunk = [];
    }
  });

  return {
    type: 'success',
    object: Object.assign({}, ...entryChunks.map(entryConstructor)),
  };
}

export function diffLocks(previous: ParsedLock, current: ParsedLock) {
  const changes: LockChanges[] = [];
  const previousPackages = formatLockEntry(previous);
  const currentPackages = formatLockEntry(current);

  for (const name of new Set([...previousPackages.keys(), ...currentPackages.keys()])) {
    const previousVersions = previousPackages.get(name) ?? new Set<string>();
    const currentVersions = currentPackages.get(name) ?? new Set<string>();
    const removed = [...previousVersions].filter(version => !currentVersions.has(version)).sort(semverCompare);
    const added = [...currentVersions].filter(version => !previousVersions.has(version)).sort(semverCompare);

    const pairs: [string, string][] = [];
    for (let index = 0; index < removed.length;) {
      const match = added.findIndex(version => semverMajor(version) === semverMajor(removed[index]));
      if (match === -1) {
        index++;
      } else {
        pairs.push([removed.splice(index, 1)[0], added.splice(match, 1)[0]]);
      }
    }

    while (removed.length && added.length) {
      pairs.push([removed.shift()!, added.shift()!]);
    }

    for (const [oldVersion, newVersion] of pairs) {
      changes.push({
        name,
        previous: oldVersion,
        current: newVersion,
        status: semverCompare(oldVersion, newVersion) > 0 ? STATUS.DOWNGRADED : STATUS.UPDATED,
      });
    }
    for (const version of removed) {
      changes.push({ name, previous: version, current: '-', status: STATUS.REMOVED });
    }
    for (const version of added) {
      changes.push({ name, previous: '-', current: version, status: STATUS.ADDED });
    }
  }

  return changes;
}
