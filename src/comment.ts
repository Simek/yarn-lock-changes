import { markdownTable } from 'markdown-table';

import { type LockChanges, type StausType } from './types';
import { countStatuses, STATUS_ORDER } from './utils';

const ASSETS_URL = {
  ADDED: 'https://git.io/J38HP',
  DOWNGRADED: 'https://git.io/J38ds',
  REMOVED: 'https://git.io/J38dt',
  UPDATED: 'https://git.io/J38dY',
};

const ASSETS_WIDTH = {
  ADDED: 53,
  DOWNGRADED: 89,
  REMOVED: 66,
  UPDATED: 60,
};

function getStatusLabel(status: StausType) {
  return `[<sub><img alt="${status}" src="${ASSETS_URL[status]}" height="16" width="${ASSETS_WIDTH[status]}" /></sub>](#)`;
}

export function createTable(lockChanges: LockChanges[], groupByType = false, plainStatuses = false) {
  return markdownTable(
    [
      ['Name', 'Status', 'Previous', 'Current'],
      ...[...lockChanges]
        .sort((a, b) =>
          groupByType
            ? STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name)
            : a.name.localeCompare(b.name)
        )
        .map(({ name, status, previous, current }) => [
          '`' + name + '`',
          plainStatuses ? status : getStatusLabel(status),
          previous,
          current,
        ]),
    ],
    { align: ['l', 'c', 'c', 'c'], alignDelimiters: false }
  );
}

function createSummaryRow(lockChanges: LockChanges[], status: keyof typeof ASSETS_URL) {
  const statusCount = countStatuses(lockChanges, status);
  return statusCount ? [getStatusLabel(status), statusCount.toString()] : [];
}

export function createSummary(lockChanges: LockChanges[]) {
  return markdownTable(
    [['Status', 'Count'], ...STATUS_ORDER.map(status => createSummaryRow(lockChanges, status))].filter(
      row => row.length
    ),
    {
      align: ['l', 'c'],
      alignDelimiters: false,
    }
  );
}
