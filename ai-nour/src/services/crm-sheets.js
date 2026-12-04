import { unavailable } from '../http/errors.js';
import { productionCapabilityEnabled } from '../controls/receptionist-capabilities.js';
import { isContactErasureSuppressed } from '../privacy/erasure.js';
import { CRM_TABS, toSheetRow, validateHeaders } from './crm-sync.js';

const D1_TABLES = {
  Contacts: 'contacts',
  Inquiries: 'inquiries',
  Consent: 'consents',
  Appointments: 'bookings',
  'Email Log': 'email_jobs'
};

function columnLetter(index) {
  let value = index;
  let label = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

export function createCrmSheetsService({ db, config, google }) {
  async function rowsFor(tab, limit = 5000) {
    if (tab === 'Contacts') return db.listContacts(limit);
    if (tab === 'Inquiries') return db.listInquiries({ limit });
    if (tab === 'Consent') return db.listAllConsents(limit);
    if (tab === 'Appointments') return db.listBookings(limit);
    if (tab === 'Email Log') return db.listEmailJobs(limit);
    return [];
  }

  async function contactFor(tab, row) {
    if (tab === 'Contacts') return row.id;
    if (tab === 'Email Log') return db.getEmailJobContactId ? db.getEmailJobContactId(row.id) : row.contact_id || null;
    if (tab === 'Appointments' && !row.contact_id && row.inquiry_id && db.getInquiry) {
      return (await db.getInquiry(row.inquiry_id))?.contact_id || null;
    }
    return row.contact_id || null;
  }

  async function deleteRowsByFirstColumn(tab, keys) {
    if (!D1_TABLES[tab] || !Array.isArray(keys)) throw new Error('SHEETS_DELETE_INVALID_TARGET');
    if (!google?.sheets?.meta || !google.sheets.values || !google.sheets.batchUpdate) throw new Error('SHEETS_DELETE_UNAVAILABLE');
    const wanted = new Set(keys.map((key) => String(key)));
    if (!wanted.size) return { removed: 0 };
    const metadata = await google.sheets.meta();
    const sheet = metadata.tabs?.find((item) => item.title === tab);
    if (!Number.isInteger(sheet?.sheetId)) throw new Error('SHEETS_TAB_UNAVAILABLE');
    const values = await google.sheets.values(`${tab}!A:A`);
    const indexes = [];
    for (let index = 1; index < values.length; index += 1) {
      if (wanted.has(String(values[index]?.[0] ?? ''))) indexes.push(index);
    }
    indexes.sort((a, b) => b - a);
    for (let offset = 0; offset < indexes.length; offset += 500) {
      await google.sheets.batchUpdate(indexes.slice(offset, offset + 500).map((index) => ({
        deleteDimension: { range: { sheetId: sheet.sheetId, dimension: 'ROWS', startIndex: index, endIndex: index + 1 } }
      })));
    }
    const after = await google.sheets.values(`${tab}!A:A`);
    if (after.some((row, index) => index > 0 && wanted.has(String(row?.[0] ?? '')))) throw new Error('SHEETS_DELETE_UNVERIFIED');
    return { removed: indexes.length };
  }

  async function sync({ now = Date.now(), limit = 5000 } = {}) {
    if (!config.google.crmSheetsSyncEnabled || !productionCapabilityEnabled(config, 'sheets_sync')) throw unavailable('CRM Sheet synchronization is disabled');
    if (!config.google.configured || !google?.sheets) throw unavailable('Google Sheets is not configured');

    const results = [];
    for (const [tab, fields] of Object.entries(CRM_TABS)) {
      if (!D1_TABLES[tab]) {
        results.push({ tab, skipped: 'no_d1_table' });
        continue;
      }
      try {
        const existing = await google.sheets.values(`${tab}!A1:Z`);
        const header = (existing[0] || []).map(String);
        const headerCheck = validateHeaders(tab, header);
        if (!headerCheck.ok) {
          results.push({ tab, error: 'HEADER_MISMATCH', detail: headerCheck });
          continue;
        }
        const rowNumbers = new Map();
        for (let index = 1; index < existing.length; index += 1) {
          const key = String(existing[index][0] ?? '').trim();
          if (key) rowNumbers.set(key, index + 1);
        }
        const allRows = await rowsFor(tab, limit);
        const rows = [];
        for (const row of allRows) {
          const contactId = await contactFor(tab, row);
          if (contactId && db.raw && await isContactErasureSuppressed(db.raw, contactId)) continue;
          rows.push(row);
        }
        let inserted = 0;
        let updated = 0;
        let unchanged = 0;
        for (const row of rows) {
          const values = toSheetRow(tab, row);
          const key = String(values[0] ?? '').trim();
          if (!key) continue;
          const rowNumber = rowNumbers.get(key);
          if (!rowNumber) {
            await google.sheets.append(tab, values);
            inserted += 1;
            rowNumbers.set(key, -1);
            continue;
          }
          if (rowNumber === -1) continue;
          const current = (existing[rowNumber - 1] || []).map((value) => String(value ?? ''));
          const expected = values.map((value) => String(value ?? ''));
          const changed = fields.some((field, index) => current[index] !== expected[index]);
          if (!changed) {
            unchanged += 1;
            continue;
          }
          const range = `${tab}!A${rowNumber}:${columnLetter(values.length)}${rowNumber}`;
          await google.sheets.update(range, [values]);
          updated += 1;
        }
        results.push({ tab, rows: rows.length, inserted, updated, unchanged });
      } catch (error) {
        results.push({ tab, error: 'SYNC_FAILED', message: String(error?.message || error).slice(0, 240) });
      }
    }

    const failed = results.filter((item) => item.error).length;
    const summary = {
      syncedAt: now,
      ok: failed === 0,
      tabs: results,
      totals: results.reduce((total, item) => ({
        inserted: total.inserted + (item.inserted || 0),
        updated: total.updated + (item.updated || 0),
        unchanged: total.unchanged + (item.unchanged || 0)
      }), { inserted: 0, updated: 0, unchanged: 0 })
    };
    await db.logEvent({
      level: failed ? 'error' : 'info',
      event: 'crm.sheets.sync',
      detail: { ok: summary.ok, totals: summary.totals, tabs: results.map((item) => ({ tab: item.tab, error: item.error || null })) },
      now
    });
    return summary;
  }

  return { sync, deleteRowsByFirstColumn };
}
