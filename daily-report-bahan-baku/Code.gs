/**
 * Jembatan Google Apps Script — Daily Report Bahan Baku (aplikasi tim)
 *
 * doPost menerima POST JSON dari index.html:
 *   Tambah : { action: "create", row: [29 kolom],
 *              detail?: [{parameter,spek,hasil,nilai}],
 *              coa?: {name,mimeType,base64} }
 *   Edit   : { action: "update", ref: {id?, rowNumber?, key:{...}},
 *              row: [29 kolom], detail?: [...], coa?: {...},
 *              keepCoa?: boolean, removeCoa?: boolean }
 *   Hapus  : { action: "delete", ref: {id?, rowNumber?, key:{...}} }
 * (tanpa action = "create", kompatibel dengan halaman versi lama)
 *
 * Menulis ke spreadsheet "Daily Report Bahan Baku" tab "Daily Report"
 * mengikuti urutan header yang sudah ada di spreadsheet, termasuk kolom ID
 * dari aplikasi Muse bila ada. COA di-upload ke folder Drive
 * "COA Bahan Baku", tautannya ditulis ke baris, dan detail parameter
 * disimpan sebagai JSON di kolom tambahan "Detail Parameter (JSON)"
 * setelah kolom yang ada — kolom lama tidak digeser.
 *
 * Baris untuk edit/hapus dicari dengan urutan: (1) kolom ID bila ada dan
 * cocok, (2) nomor baris dari doGet bila isi kolom kuncinya masih cocok,
 * (3) satu-satunya baris yang kolom kuncinya (tanggal, shift, kode, nama,
 * lot, supplier, tester) cocok semua. Bila tidak ketemu atau ambigu,
 * permintaan ditolak — baris lain tidak disentuh. Menghapus laporan hanya
 * menghapus barisnya; file COA di Drive sengaja dibiarkan.
 *
 * doGet mengembalikan seluruh laporan sebagai JSON:
 *   { ok: true, spreadsheetUrl: "...", headers: [...],
 *     rows: [[...], ...], rowNumbers: [2, 3, ...] }
 * sehingga tab Daily Report / Riwayat / Rekap di halaman GitHub bisa
 * membuka seluruh laporan dan menu "Buka Spreadsheet" bisa ditampilkan.
 * Perhatian: siapa pun yang memiliki URL Web App ini dapat membaca,
 * mengubah, dan menghapus seluruh laporan beserta tautan COA.
 */

var SPREADSHEET_NAME = 'Daily Report Bahan Baku';
var SHEET_NAME = 'Daily Report';
var DRIVE_FOLDER_NAME = 'COA Bahan Baku';
var DETAIL_HEADER = 'Detail Parameter (JSON)';
/* Urutan kolom yang dikirim halaman (row[0..28]) */
var HEADERS = [
  'Tanggal', 'Shift', 'Kode', 'Nama', 'Lot No.', 'Supplier', 'Tester',
  'App.', 'AV', 'IV', 'SpGr', 'R.I.', 'Color', 'MP/AP', 'IC/CP', 'OH Ct.',
  'pH', 'NV/VC', 'Vis', 'Hydr', 'Purity', 'AO', 'Others', 'Parameter Lain',
  'Quantity', 'Status', 'Remarks', 'COA', 'COA (Google Drive)'
];
/* Nama header alternatif di spreadsheet (mis. dari aplikasi Muse) */
var ALIASES = {
  'Kode': ['Kode', 'Kode Bahan'],
  'Nama': ['Nama', 'Nama Bahan']
};
/* Kolom kunci untuk mencocokkan baris edit/hapus: nama field di payload
   key -> kemungkinan nama header di spreadsheet */
var KEY_FIELDS = {
  tanggal: ['Tanggal'],
  shift: ['Shift'],
  kode: ['Kode', 'Kode Bahan'],
  nama: ['Nama', 'Nama Bahan'],
  lot: ['Lot No.', 'Lot'],
  supplier: ['Supplier'],
  tester: ['Tester']
};
var MONTHS_ID = {jan:1,feb:2,mar:3,apr:4,mei:5,jun:6,jul:7,agu:8,ags:8,sep:9,okt:10,nov:11,des:12};

function doGet() {
  try {
    var ss = getSpreadsheet_();
    var sheet = getSheet_(ss);
    var values = sheet.getDataRange().getValues();
    var url = ss.getUrl();
    if (!values.length) {
      return jsonOut({ ok: true, spreadsheetUrl: url, headers: [], rows: [], rowNumbers: [] });
    }
    var headers = values[0].map(function (h) { return String(h || ''); });
    var rows = [], rowNumbers = [];
    values.slice(1).forEach(function (r, i) {
      var empty = !r.some(function (v) {
        return String(v === null ? '' : v).trim() !== '';
      });
      if (empty) return;
      rows.push(r.map(function (v) {
        if (v instanceof Date) {
          return Utilities.formatDate(v, 'Asia/Jakarta', 'yyyy-MM-dd');
        }
        return v === null ? '' : v;
      }));
      rowNumbers.push(i + 2); /* nomor baris asli di sheet (header = 1) */
    });
    return jsonOut({
      ok: true, spreadsheetUrl: url, headers: headers,
      rows: rows, rowNumbers: rowNumbers
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var payload = JSON.parse(e.postData.contents);
    var action = payload.action || 'create';
    var ss = getSpreadsheet_();
    var sheet = getSheet_(ss);

    if (action === 'delete') {
      var delHeaders = readHeaders_(sheet);
      var delRow = findRowNumber_(sheet, delHeaders, payload.ref || {});
      sheet.deleteRow(delRow);
      return jsonOut({ ok: true, action: 'delete', rowNumber: delRow, spreadsheetUrl: ss.getUrl() });
    }
    if (action !== 'create' && action !== 'update') {
      throw new Error('Aksi tidak dikenal: ' + action);
    }

    var row = payload.row || [];
    if (!Array.isArray(row) || row.length === 0) {
      throw new Error('Payload row kosong.');
    }
    while (row.length < HEADERS.length) row.push('');
    row = row.slice(0, HEADERS.length);

    var headers = ensureDetailHeader_(sheet);
    var targetRow = 0, existing = null;
    if (action === 'update') {
      targetRow = findRowNumber_(sheet, headers, payload.ref || {});
      existing = sheet.getRange(targetRow, 1, 1, headers.length).getValues()[0];
    }

    var coaUrl = '';
    if (payload.coa && payload.coa.base64) {
      var folder = getFolder_();
      var bytes = Utilities.base64Decode(payload.coa.base64);
      var blob = Utilities.newBlob(
        bytes,
        payload.coa.mimeType || 'application/octet-stream',
        payload.coa.name || 'COA'
      );
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      coaUrl = file.getUrl();
      row[HEADERS.length - 1] = coaUrl;
      if (!row[HEADERS.length - 2]) row[HEADERS.length - 2] = file.getName();
    }

    /* Petakan ke urutan header spreadsheet yang sebenarnya. Pada edit,
       kolom yang tidak dikenal halaman (termasuk ID dan COA lama bila
       dipertahankan) diambil dari baris yang sudah ada, tidak dikosongkan. */
    var byHeader = {};
    HEADERS.forEach(function (h, i) { byHeader[h] = row[i]; });
    var keepCoa = action === 'update' && !coaUrl && payload.keepCoa && !payload.removeCoa;
    var out = headers.map(function (h, i) {
      if (h === DETAIL_HEADER) {
        if (payload.detail) return JSON.stringify(payload.detail);
        return existing ? existing[i] : '';
      }
      if (h === 'ID') {
        if (existing && String(existing[i] || '').trim() !== '') return existing[i];
        return Utilities.getUuid();
      }
      if (h === 'COA' || h === 'COA (Google Drive)') {
        if (coaUrl) return h === 'COA (Google Drive)' ? coaUrl : (byHeader['COA'] || coaUrl);
        if (keepCoa && existing) return existing[i];
        if (action === 'update' && payload.removeCoa) return '';
        if (Object.prototype.hasOwnProperty.call(byHeader, h)) return byHeader[h];
        return existing ? existing[i] : '';
      }
      if (Object.prototype.hasOwnProperty.call(byHeader, h)) return byHeader[h];
      for (var key in ALIASES) {
        if (ALIASES[key].indexOf(h) >= 0) return byHeader[key];
      }
      return existing ? existing[i] : '';
    });

    if (action === 'update') {
      sheet.getRange(targetRow, 1, 1, out.length).setValues([out]);
      return jsonOut({ ok: true, action: 'update', rowNumber: targetRow, coaUrl: coaUrl, spreadsheetUrl: ss.getUrl() });
    }
    sheet.appendRow(out);
    return jsonOut({ ok: true, action: 'create', rowNumber: sheet.getLastRow(), coaUrl: coaUrl, spreadsheetUrl: ss.getUrl() });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Cari nomor baris (1-based, header = 1) untuk edit/hapus.
 * ref: { id?, rowNumber?, key?: {tanggal,shift,kode,nama,lot,supplier,tester} }
 * Melempar Error bila tidak ketemu atau ambigu.
 */
function findRowNumber_(sheet, headers, ref) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) throw new Error('Laporan tidak ditemukan di spreadsheet.');
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();

  /* 1) Cocokkan kolom ID */
  var idCol = headers.indexOf('ID');
  var refId = ref && ref.id !== null && ref.id !== undefined ? String(ref.id).trim() : '';
  if (refId && idCol >= 0) {
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][idCol] === null ? '' : values[i][idCol]).trim() === refId) {
        return i + 2;
      }
    }
    throw new Error('Laporan tidak ditemukan (ID tidak ada). Muat ulang laporan lalu coba lagi.');
  }

  var key = (ref && ref.key) || {};
  var keyCols = {};
  var hasKey = false;
  for (var field in KEY_FIELDS) {
    if (key[field] === null || key[field] === undefined) continue;
    var col = -1;
    for (var a = 0; a < KEY_FIELDS[field].length; a++) {
      col = headers.indexOf(KEY_FIELDS[field][a]);
      if (col >= 0) break;
    }
    if (col >= 0) { keyCols[field] = col; hasKey = true; }
  }
  if (!hasKey) {
    throw new Error('Referensi laporan tidak lengkap untuk edit/hapus.');
  }
  function matches(r) {
    for (var f in keyCols) {
      if (normKeyValue_(f, r[keyCols[f]]) !== normKeyValue_(f, key[f])) return false;
    }
    return true;
  }

  /* 2) Nomor baris dari doGet, diverifikasi kolom kuncinya */
  var rn = Number(ref && ref.rowNumber);
  if (rn >= 2 && rn <= lastRow && matches(values[rn - 2])) return rn;

  /* 3) Satu-satunya baris yang semua kolom kuncinya cocok */
  var found = [];
  for (var j = 0; j < values.length; j++) {
    if (matches(values[j])) found.push(j + 2);
  }
  if (found.length === 1) return found[0];
  if (found.length === 0) {
    throw new Error('Laporan tidak ditemukan — mungkin sudah diubah atau dihapus. Muat ulang laporan lalu coba lagi.');
  }
  throw new Error('Ada ' + found.length + ' laporan yang sama persis, jadi tidak bisa dipastikan mana yang dimaksud. Ubah/hapus langsung di spreadsheet.');
}

function normKeyValue_(field, v) {
  if (field === 'tanggal') return normDate_(v);
  return String(v === null || v === undefined ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase();
}

function normDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Jakarta', 'yyyy-MM-dd');
  var t = String(v === null || v === undefined ? '' : v).trim();
  var m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return m[3] + '-' + pad2_(m[2]) + '-' + pad2_(m[1]);
  m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{4})/);
  if (m && MONTHS_ID[m[2].slice(0, 3).toLowerCase()]) {
    return m[3] + '-' + pad2_(MONTHS_ID[m[2].slice(0, 3).toLowerCase()]) + '-' + pad2_(m[1]);
  }
  return t.toLowerCase();
}

function pad2_(n) {
  n = String(n);
  return n.length < 2 ? '0' + n : n;
}

function readHeaders_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h || ''); });
}

function ensureDetailHeader_(sheet) {
  var headers = readHeaders_(sheet);
  if (headers.indexOf(DETAIL_HEADER) < 0) {
    sheet.getRange(1, headers.length + 1).setValue(DETAIL_HEADER);
    headers.push(DETAIL_HEADER);
  }
  return headers;
}

function getSpreadsheet_() {
  var files = DriveApp.getFilesByName(SPREADSHEET_NAME);
  while (files.hasNext()) {
    var f = files.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      return SpreadsheetApp.openById(f.getId());
    }
  }
  return SpreadsheetApp.create(SPREADSHEET_NAME);
}

function getSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS.concat([DETAIL_HEADER]));
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getFolder_() {
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
