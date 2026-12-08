/**
 * Jembatan Google Apps Script — Daily Report Bahan Baku (aplikasi tim)
 *
 * doPost menerima POST JSON dari index.html:
 *   { row: [29 kolom], detail?: [{parameter,spek,hasil,nilai}], coa?: {name,mimeType,base64} }
 * Menulis satu baris ke spreadsheet "Daily Report Bahan Baku" tab "Daily Report"
 * (mengikuti urutan header yang sudah ada di spreadsheet, termasuk kolom ID
 * dari aplikasi Muse bila ada), meng-upload COA ke folder Drive
 * "COA Bahan Baku", menulis tautan COA, dan menyimpan detail parameter
 * sebagai JSON di kolom tambahan "Detail Parameter (JSON)" setelah kolom
 * yang ada — kolom lama tidak digeser.
 *
 * doGet mengembalikan seluruh laporan sebagai JSON:
 *   { ok: true, headers: [...], rows: [[...], ...] }
 * sehingga tab Daily Report / Riwayat / Rekap di halaman GitHub bisa
 * membuka seluruh laporan. Perhatian: siapa pun yang memiliki URL Web App
 * ini dapat membaca seluruh laporan dan tautan COA.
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

function doGet() {
  try {
    var sheet = getSheet_();
    var values = sheet.getDataRange().getValues();
    if (!values.length) return jsonOut({ ok: true, headers: [], rows: [] });
    var headers = values[0].map(function (h) { return String(h || ''); });
    var rows = values.slice(1)
      .filter(function (r) {
        return r.some(function (v) { return String(v === null ? '' : v).trim() !== ''; });
      })
      .map(function (r) {
        return r.map(function (v) {
          if (v instanceof Date) {
            return Utilities.formatDate(v, 'Asia/Jakarta', 'yyyy-MM-dd');
          }
          return v === null ? '' : v;
        });
      });
    return jsonOut({ ok: true, headers: headers, rows: rows });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var row = payload.row || [];
    if (!Array.isArray(row) || row.length === 0) {
      throw new Error('Payload row kosong.');
    }
    while (row.length < HEADERS.length) row.push('');
    row = row.slice(0, HEADERS.length);

    var sheet = getSheet_();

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

    /* Petakan ke urutan header spreadsheet yang sebenarnya */
    var headers = ensureDetailHeader_(sheet);
    var byHeader = {};
    HEADERS.forEach(function (h, i) { byHeader[h] = row[i]; });
    var out = headers.map(function (h) {
      if (h === DETAIL_HEADER) {
        return payload.detail ? JSON.stringify(payload.detail) : '';
      }
      if (h === 'ID') return Utilities.getUuid();
      if (Object.prototype.hasOwnProperty.call(byHeader, h)) return byHeader[h];
      for (var key in ALIASES) {
        if (ALIASES[key].indexOf(h) >= 0) return byHeader[key];
      }
      /* Spreadsheet dari aplikasi Muse hanya punya kolom COA (Google Drive) */
      if (h === 'COA' && coaUrl) return coaUrl;
      return '';
    });
    sheet.appendRow(out);
    return jsonOut({ ok: true, coaUrl: coaUrl });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message || err) });
  }
}

function ensureDetailHeader_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h || ''); });
  if (headers.indexOf(DETAIL_HEADER) < 0) {
    sheet.getRange(1, lastCol + 1).setValue(DETAIL_HEADER);
    headers.push(DETAIL_HEADER);
  }
  return headers;
}

function getSheet_() {
  var files = DriveApp.getFilesByName(SPREADSHEET_NAME);
  var ss = null;
  while (files.hasNext()) {
    var f = files.next();
    if (f.getMimeType() === MimeType.GOOGLE_SHEETS) {
      ss = SpreadsheetApp.openById(f.getId());
      break;
    }
  }
  if (!ss) ss = SpreadsheetApp.create(SPREADSHEET_NAME);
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
