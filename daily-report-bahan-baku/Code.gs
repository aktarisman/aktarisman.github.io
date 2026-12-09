/**
 * Jembatan Google Apps Script — Daily Report Bahan Baku (aplikasi tim)
 *
 * Spreadsheet "Daily Report Bahan Baku" kini terpisah per tanggal,
 * meniru formulir kertas FORM/QC-BB/01:
 *   - Setiap tanggal punya tab sendiri bernama ISO, mis. "2026-12-08"
 *     (urut kronologis dan tidak ambigu; di dalam tab tertulis
 *     "Date: 8 Des 2026" seperti formulir kertas). Ganti hari berarti
 *     input baru otomatis masuk tab baru bertemplate formulir:
 *     judul DAILY REPORT OF RAW MATERIALS TESTING, QUALITY CONTROL
 *     DEPARTMENT, Date, No. FORM/QC-BB/01, lalu kolom persis formulir
 *     No, Code/Name, Lot No., Supplier, Tester, App., AV, IV, SpGr,
 *     R.I., Color, MP/AP, IC/CP, OH Ct., pH, NV/VC, Vis, Hydr, Purity,
 *     AO, Others, Quantity, Remarks. Kolom kebutuhan aplikasi (Shift,
 *     Status, Parameter Lain, COA, tautan COA, Detail Parameter JSON,
 *     ID, Tanggal, Kode, Nama) berada setelah Remarks; yang duplikat/
 *     teknis disembunyikan agar tampilan tab seperti formulir kertas.
 *   - Tab lama "Daily Report" tetap dibaca (termasuk baris sinkron dari
 *     aplikasi Muse) dan barisnya tetap bisa di-edit/hapus. Input baru
 *     dari aplikasi GitHub masuk ke tab tanggalnya.
 *
 * doPost menerima POST JSON dari index.html:
 *   Tambah : { action: "create", row: [29 kolom], detail?, coa? }
 *   Edit   : { action: "update", ref: {id?, sheetName?, rowNumber?, key},
 *              row: [29 kolom], detail?, coa?, keepCoa?, removeCoa? }
 *   Hapus  : { action: "delete", ref: {id?, sheetName?, rowNumber?, key} }
 * (tanpa action = "create", kompatibel dengan halaman versi lama)
 * Bila Edit mengubah tanggal, baris dipindahkan ke tab tanggal baru
 * (dibuat bertemplate bila belum ada) dan dihapus dari tab lama.
 * COA di-upload ke folder Drive "COA Bahan Baku"; menghapus laporan
 * hanya menghapus barisnya, file COA di Drive sengaja dibiarkan.
 *
 * Baris edit/hapus dicari: (1) kolom ID, (2) tab+nomor baris dari doGet
 * diverifikasi kolom kuncinya, (3) satu-satunya baris di semua tab yang
 * kolom kuncinya (tanggal, shift, kode, nama, lot, supplier, tester)
 * cocok semua. Tidak ketemu/ambigu -> ditolak, baris lain tak disentuh.
 *
 * doGet mengembalikan SELURUH laporan dari semua tab tanggal + tab lama
 * "Daily Report", dinormalkan ke urutan kolom kanonik:
 *   { ok, spreadsheetUrl, headers: [29 kolom, Detail, ID],
 *     rows: [[...]], rowNumbers: [...], sheetNames: [...] }
 * sheetNames/rowNumbers sejajar rows untuk target Edit/Hapus.
 * Perhatian: siapa pun yang memiliki URL Web App ini dapat membaca,
 * mengubah, dan menghapus seluruh laporan beserta tautan COA.
 */

var SPREADSHEET_NAME = 'Daily Report Bahan Baku';
var LEGACY_SHEET_NAME = 'Daily Report';
var DRIVE_FOLDER_NAME = 'COA Bahan Baku';
var DETAIL_HEADER = 'Detail Parameter (JSON)';
/* Urutan kolom kanonik yang dikirim halaman (row[0..28]) */
var HEADERS = [
  'Tanggal', 'Shift', 'Kode', 'Nama', 'Lot No.', 'Supplier', 'Tester',
  'App.', 'AV', 'IV', 'SpGr', 'R.I.', 'Color', 'MP/AP', 'IC/CP', 'OH Ct.',
  'pH', 'NV/VC', 'Vis', 'Hydr', 'Purity', 'AO', 'Others', 'Parameter Lain',
  'Quantity', 'Status', 'Remarks', 'COA', 'COA (Google Drive)'
];
var CANON_HEADERS = HEADERS.concat([DETAIL_HEADER, 'ID']);
/* Kolom formulir kertas FORM/QC-BB/01, persis urutannya */
var FORM_HEADERS = [
  'No', 'Code/Name', 'Lot No.', 'Supplier', 'Tester', 'App.', 'AV', 'IV',
  'SpGr', 'R.I.', 'Color', 'MP/AP', 'IC/CP', 'OH Ct.', 'pH', 'NV/VC',
  'Vis', 'Hydr', 'Purity', 'AO', 'Others', 'Quantity', 'Remarks'
];
/* Kolom tambahan setelah Remarks untuk kebutuhan aplikasi */
var EXTRA_HEADERS = [
  'Shift', 'Status', 'Parameter Lain', 'COA', 'COA (Google Drive)',
  DETAIL_HEADER, 'ID', 'Tanggal', 'Kode', 'Nama'
];
var DATE_TAB_HEADERS = FORM_HEADERS.concat(EXTRA_HEADERS);
var DATE_HEADER_ROW = 5; /* baris header kolom di tab tanggal */
var DATE_TAB_RE = /^\d{4}-\d{2}-\d{2}$/;
/* Nama header alternatif (mis. dari aplikasi Muse) -> nama kanonik */
var HEADER_ALIASES = { 'Kode Bahan': 'Kode', 'Nama Bahan': 'Nama', 'Lot': 'Lot No.' };
var KEY_FIELDS = ['tanggal', 'shift', 'kode', 'nama', 'lot', 'supplier', 'tester'];
var KEY_CANON = {
  tanggal: 'Tanggal', shift: 'Shift', kode: 'Kode', nama: 'Nama',
  lot: 'Lot No.', supplier: 'Supplier', tester: 'Tester'
};
var MONTHS_ID = {jan:1,feb:2,mar:3,apr:4,mei:5,jun:6,jul:7,agu:8,ags:8,sep:9,okt:10,nov:11,des:12};
var MONTH_NAMES_ID = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

function doGet() {
  try {
    var ss = getSpreadsheet_();
    var all = collectReports_(ss);
    return jsonOut({
      ok: true, spreadsheetUrl: ss.getUrl(), headers: CANON_HEADERS,
      rows: all.rows, rowNumbers: all.rowNumbers, sheetNames: all.sheetNames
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

    if (action === 'delete') {
      var loc = findReport_(ss, payload.ref || {});
      loc.sheet.deleteRow(loc.rowNumber);
      if (isDateTab_(loc.sheet)) renumberDateTab_(loc.sheet);
      return jsonOut({
        ok: true, action: 'delete', rowNumber: loc.rowNumber,
        sheetName: loc.sheet.getName(), spreadsheetUrl: ss.getUrl()
      });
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
    var canon = {};
    HEADERS.forEach(function (h, i) { canon[h] = row[i]; });
    canon['Tanggal'] = normDate_(canon['Tanggal']) ||
      Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');

    var existing = null; /* {sheet,rowNumber,headers,headerRow,values,canon} */
    if (action === 'update') existing = findReport_(ss, payload.ref || {});

    var coaUrl = '';
    if (payload.coa && payload.coa.base64) {
      var folder = getFolder_();
      var blob = Utilities.newBlob(
        Utilities.base64Decode(payload.coa.base64),
        payload.coa.mimeType || 'application/octet-stream',
        payload.coa.name || 'COA'
      );
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      coaUrl = file.getUrl();
      canon['COA (Google Drive)'] = coaUrl;
      if (!canon['COA']) canon['COA'] = file.getName();
    } else if (existing && payload.keepCoa && !payload.removeCoa) {
      canon['COA'] = existing.canon['COA'] || '';
      canon['COA (Google Drive)'] = existing.canon['COA (Google Drive)'] || '';
    } else if (existing && payload.removeCoa) {
      canon['COA'] = '';
      canon['COA (Google Drive)'] = '';
    }
    canon[DETAIL_HEADER] = payload.detail ? JSON.stringify(payload.detail)
      : (existing ? (existing.canon[DETAIL_HEADER] || '') : '');
    canon['ID'] = (existing && String(existing.canon['ID'] || '').trim() !== '')
      ? existing.canon['ID'] : Utilities.getUuid();

    if (action === 'create') {
      var sheet = getOrCreateDateSheet_(ss, canon['Tanggal']);
      var rn = appendToDateTab_(sheet, canon);
      return jsonOut({
        ok: true, action: 'create', rowNumber: rn,
        sheetName: sheet.getName(), coaUrl: coaUrl, spreadsheetUrl: ss.getUrl()
      });
    }

    /* Update: pindah tab bila tanggal berubah; selain itu tulis di tempat,
       mempertahankan kolom tak dikenal (mis. kolom aplikasi Muse). */
    var oldDate = normDate_(existing.canon['Tanggal']);
    if (canon['Tanggal'] !== oldDate) {
      var target = getOrCreateDateSheet_(ss, canon['Tanggal']);
      var newRn = appendToDateTab_(target, canon);
      existing.sheet.deleteRow(existing.rowNumber);
      if (isDateTab_(existing.sheet)) renumberDateTab_(existing.sheet);
      return jsonOut({
        ok: true, action: 'update', moved: true, rowNumber: newRn,
        sheetName: target.getName(), coaUrl: coaUrl, spreadsheetUrl: ss.getUrl()
      });
    }
    if (existing.headers.indexOf(DETAIL_HEADER) < 0) {
      /* Tab lama belum punya kolom detail: tambahkan di ujung. */
      existing.sheet.getRange(existing.headerRow, existing.headers.length + 1)
        .setValue(DETAIL_HEADER);
      existing.headers.push(DETAIL_HEADER);
      existing.values.push('');
    }
    var out = sheetRowFromCanon_(existing.headers, canon, existing.values);
    writeRowAsText_(existing.sheet, existing.rowNumber, out);
    if (isDateTab_(existing.sheet)) renumberDateTab_(existing.sheet);
    return jsonOut({
      ok: true, action: 'update', rowNumber: existing.rowNumber,
      sheetName: existing.sheet.getName(), coaUrl: coaUrl,
      spreadsheetUrl: ss.getUrl()
    });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ===== Membaca semua tab ===== */

function isDateTab_(sheet) {
  return DATE_TAB_RE.test(sheet.getName());
}

/** Tab yang dibaca: semua tab tanggal + tab lama "Daily Report". */
function reportSheets_(ss) {
  var sheets = ss.getSheets().filter(function (s) {
    return isDateTab_(s) || s.getName() === LEGACY_SHEET_NAME;
  });
  sheets.sort(function (a, b) {
    if (a.getName() === LEGACY_SHEET_NAME) return 1;
    if (b.getName() === LEGACY_SHEET_NAME) return -1;
    return a.getName() < b.getName() ? -1 : 1;
  });
  return sheets;
}

/** Baris header (1-based) sebuah tab: tab tanggal = 5, tab lama = 1.
 *  Untuk tab tanggal diverifikasi dengan mencari "Code/Name". */
function headerRowOf_(sheet) {
  if (!isDateTab_(sheet)) return 1;
  var lastRow = Math.min(sheet.getLastRow(), 10);
  if (lastRow >= 1) {
    var colA = sheet.getRange(1, 2, lastRow, 1).getValues();
    for (var i = 0; i < colA.length; i++) {
      if (String(colA[i][0] || '').trim() === 'Code/Name') return i + 1;
    }
  }
  return DATE_HEADER_ROW;
}

function headersOf_(sheet, headerRow) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(headerRow, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h || '').trim(); });
}

/** Ubah baris mentah sebuah tab menjadi objek kanonik {header: nilai}. */
function canonFromSheetRow_(sheet, headers, values) {
  var canon = {};
  CANON_HEADERS.forEach(function (h) { canon[h] = ''; });
  headers.forEach(function (h, i) {
    var name = HEADER_ALIASES[h] || h;
    var v = values[i];
    if (v instanceof Date) v = Utilities.formatDate(v, 'Asia/Jakarta', 'yyyy-MM-dd');
    if (v === null || v === undefined) v = '';
    if (CANON_HEADERS.indexOf(name) >= 0) canon[name] = v;
  });
  if (isDateTab_(sheet)) {
    if (!canon['Tanggal']) canon['Tanggal'] = sheet.getName();
    if (!canon['Kode']) {
      var cnIdx = headers.indexOf('Code/Name');
      var cn = cnIdx >= 0 ? String(values[cnIdx] || '') : '';
      var parts = cn.split(' / ');
      canon['Kode'] = (parts[0] || '').trim();
      if (!canon['Nama'] && parts.length > 1) {
        canon['Nama'] = parts.slice(1).join(' / ').trim();
      }
    }
  }
  canon['Tanggal'] = normDate_(canon['Tanggal']) || canon['Tanggal'];
  return canon;
}

function isEmptyRow_(values) {
  return !values.some(function (v) {
    return String(v === null || v === undefined ? '' : v).trim() !== '';
  });
}

/** Seluruh laporan dari semua tab, sebagai baris kanonik sejajar
 *  rowNumbers + sheetNames (untuk target Edit/Hapus). */
function collectReports_(ss) {
  var rows = [], rowNumbers = [], sheetNames = [];
  reportSheets_(ss).forEach(function (sheet) {
    var headerRow = headerRowOf_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow <= headerRow) return;
    var headers = headersOf_(sheet, headerRow);
    var values = sheet.getRange(headerRow + 1, 1, lastRow - headerRow, headers.length)
      .getValues();
    values.forEach(function (r, i) {
      if (isEmptyRow_(r)) return;
      var canon = canonFromSheetRow_(sheet, headers, r);
      /* Baris judul/sisa template tanpa kode bahan bukan laporan. */
      if (!String(canon['Kode'] || '').trim() &&
          !String(canon['Nama'] || '').trim()) return;
      rows.push(CANON_HEADERS.map(function (h) { return canon[h]; }));
      rowNumbers.push(headerRow + 1 + i);
      sheetNames.push(sheet.getName());
    });
  });
  return { rows: rows, rowNumbers: rowNumbers, sheetNames: sheetNames };
}

/* ===== Mencari baris untuk Edit/Hapus ===== */

function keyMatches_(canon, key) {
  return KEY_FIELDS.every(function (f) {
    if (key[f] === null || key[f] === undefined) return true;
    return normKeyValue_(f, canon[KEY_CANON[f]]) === normKeyValue_(f, key[f]);
  });
}

function readReportAt_(sheet, rowNumber) {
  var headerRow = headerRowOf_(sheet);
  var headers = headersOf_(sheet, headerRow);
  var values = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
  return {
    sheet: sheet, rowNumber: rowNumber, headerRow: headerRow,
    headers: headers, values: values,
    canon: canonFromSheetRow_(sheet, headers, values)
  };
}

/**
 * Cari laporan di tab mana pun. ref: {id?, sheetName?, rowNumber?, key?}
 * Mengembalikan {sheet,rowNumber,headerRow,headers,values,canon}.
 * Melempar Error bila tidak ketemu atau ambigu.
 */
function findReport_(ss, ref) {
  ref = ref || {};
  var sheets = reportSheets_(ss);
  var refId = ref.id !== null && ref.id !== undefined ? String(ref.id).trim() : '';
  var key = ref.key || {};
  var hasKey = KEY_FIELDS.some(function (f) {
    return key[f] !== null && key[f] !== undefined && String(key[f]).trim() !== '';
  });

  /* Kumpulkan kandidat sekali jalan: semua baris laporan di semua tab. */
  var candidates = [];
  sheets.forEach(function (sheet) {
    var headerRow = headerRowOf_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow <= headerRow) return;
    var headers = headersOf_(sheet, headerRow);
    var values = sheet.getRange(headerRow + 1, 1, lastRow - headerRow, headers.length)
      .getValues();
    values.forEach(function (r, i) {
      if (isEmptyRow_(r)) return;
      candidates.push({
        sheet: sheet, rowNumber: headerRow + 1 + i, headerRow: headerRow,
        headers: headers, values: r,
        canon: canonFromSheetRow_(sheet, headers, r)
      });
    });
  });
  if (!candidates.length) throw new Error('Laporan tidak ditemukan di spreadsheet.');

  /* 1) Kolom ID */
  if (refId) {
    var byId = candidates.filter(function (c) {
      return String(c.canon['ID'] || '').trim() === refId;
    });
    if (byId.length === 1) return byId[0];
    if (byId.length > 1) {
      throw new Error('Ada ' + byId.length + ' laporan dengan ID sama, jadi tidak bisa dipastikan mana yang dimaksud. Ubah/hapus langsung di spreadsheet.');
    }
    throw new Error('Laporan tidak ditemukan (ID tidak ada). Muat ulang laporan lalu coba lagi.');
  }

  if (!hasKey) throw new Error('Referensi laporan tidak lengkap untuk edit/hapus.');

  /* 2) Tab + nomor baris dari doGet, diverifikasi kolom kuncinya */
  var rn = Number(ref.rowNumber);
  if (rn >= 2) {
    var atRef = candidates.filter(function (c) {
      return c.rowNumber === rn &&
        (!ref.sheetName || c.sheet.getName() === ref.sheetName) &&
        keyMatches_(c.canon, key);
    });
    if (atRef.length === 1) return atRef[0];
  }

  /* 3) Satu-satunya baris di semua tab yang kolom kuncinya cocok */
  var found = candidates.filter(function (c) { return keyMatches_(c.canon, key); });
  if (found.length === 1) return found[0];
  if (found.length === 0) {
    throw new Error('Laporan tidak ditemukan — mungkin sudah diubah atau dihapus. Muat ulang laporan lalu coba lagi.');
  }
  throw new Error('Ada ' + found.length + ' laporan yang sama persis, jadi tidak bisa dipastikan mana yang dimaksud. Ubah/hapus langsung di spreadsheet.');
}

/* ===== Menulis ke tab tanggal (template formulir) ===== */

/** Baris mentah untuk tab ber-header `headers` dari objek kanonik.
 *  existing (opsional): nilai lama, kolom tak dikenal dipertahankan. */
function sheetRowFromCanon_(headers, canon, existing) {
  return headers.map(function (h, i) {
    if (h === 'No') return existing ? existing[i] : '';
    if (h === 'Code/Name') {
      return canon['Nama'] ? canon['Kode'] + ' / ' + canon['Nama'] : canon['Kode'];
    }
    var name = HEADER_ALIASES[h] || h;
    if (CANON_HEADERS.indexOf(name) >= 0) return canon[name];
    return existing ? existing[i] : '';
  });
}

function appendToDateTab_(sheet, canon) {
  var headers = headersOf_(sheet, DATE_HEADER_ROW);
  var rowNumber = Math.max(sheet.getLastRow(), DATE_HEADER_ROW) + 1;
  writeRowAsText_(sheet, rowNumber, sheetRowFromCanon_(headers, canon, null));
  renumberDateTab_(sheet);
  return rowNumber;
}

/**
 * Tulis baris laporan sebagai teks persis seperti diketik.
 * Tanpa ini, Sheets menafsirkan koma desimal Indonesia sebagai pemisah
 * ribuan: "0,034" tersimpan menjadi 34 dan "0,920" menjadi 920.
 * Format teks ('@') dipasang sebelum nilai ditulis; kolom No sesudahnya
 * tetap diisi angka oleh renumberDateTab_.
 */
function writeRowAsText_(sheet, rowNumber, row) {
  var range = sheet.getRange(rowNumber, 1, 1, row.length);
  range.setNumberFormat('@');
  range.setValues([row.map(function (v) {
    return v === null || v === undefined ? '' : String(v);
  })]);
}

/** Nomor urut kolom No di tab tanggal, mulai 1 di bawah header. */
function renumberDateTab_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= DATE_HEADER_ROW) return;
  var nums = [];
  for (var r = DATE_HEADER_ROW + 1; r <= lastRow; r++) {
    nums.push([r - DATE_HEADER_ROW]);
  }
  sheet.getRange(DATE_HEADER_ROW + 1, 1, nums.length, 1).setValues(nums);
}

function fmtDateId_(iso) {
  var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return Number(m[3]) + ' ' + MONTH_NAMES_ID[Number(m[2]) - 1] + ' ' + m[1];
}

/** Ambil tab tanggal; buat baru bertemplate formulir bila belum ada. */
function getOrCreateDateSheet_(ss, isoDate) {
  var sheet = ss.getSheetByName(isoDate);
  if (sheet) {
    /* Tab tanggal yang sudah ada tapi belum bertemplate (mis. dibuat
       manual kosong): pasang template bila belum ada header formulir. */
    if (sheet.getLastRow() === 0) buildDateTemplate_(sheet, isoDate);
    return sheet;
  }
  sheet = ss.insertSheet(isoDate);
  buildDateTemplate_(sheet, isoDate);
  return sheet;
}

function buildDateTemplate_(sheet, isoDate) {
  var nCols = DATE_TAB_HEADERS.length;
  sheet.getRange(1, 1).setValue('DAILY REPORT OF RAW MATERIALS TESTING');
  sheet.getRange(2, 1).setValue('QUALITY CONTROL DEPARTMENT');
  sheet.getRange(3, 1).setValue('Date: ' + fmtDateId_(isoDate));
  sheet.getRange(4, 1).setValue(
    'No. FORM/QC-BB/01 · Tgl Terbit: 20 Juni 1996 · Revisi: 0');
  sheet.getRange(1, 1, 1, FORM_HEADERS.length).merge();
  sheet.getRange(2, 1, 1, FORM_HEADERS.length).merge();
  sheet.getRange(1, 1).setFontSize(14).setFontWeight('bold');
  sheet.getRange(2, 1).setFontSize(12).setFontWeight('bold');
  sheet.getRange(3, 1).setFontWeight('bold');
  sheet.getRange(DATE_HEADER_ROW, 1, 1, nCols).setValues([DATE_TAB_HEADERS]);
  sheet.getRange(DATE_HEADER_ROW, 1, 1, nCols)
    .setFontWeight('bold')
    .setBackground('#d9e8e4')
    .setHorizontalAlignment('center')
    .setWrap(true);
  sheet.setFrozenRows(DATE_HEADER_ROW);
  var widths = {
    'No': 36, 'Code/Name': 190, 'Lot No.': 100, 'Supplier': 120,
    'Tester': 90, 'Quantity': 90, 'Remarks': 140, 'Shift': 80,
    'Status': 110, 'Parameter Lain': 160, 'COA': 140,
    'COA (Google Drive)': 180
  };
  DATE_TAB_HEADERS.forEach(function (h, i) {
    sheet.setColumnWidth(i + 1, widths[h] || 72);
  });
  /* Sembunyikan kolom teknis/duplikat agar tab seperti formulir kertas;
     kolomnya tetap ada dan berlabel jelas bila ditampilkan kembali. */
  [DETAIL_HEADER, 'ID', 'Tanggal', 'Kode', 'Nama'].forEach(function (h) {
    var idx = DATE_TAB_HEADERS.indexOf(h);
    if (idx >= 0) sheet.hideColumns(idx + 1);
  });
}

/* ===== Util ===== */

function normKeyValue_(field, v) {
  if (field === 'tanggal') return normDate_(v);
  return String(v === null || v === undefined ? '' : v)
    .trim().replace(/\s+/g, ' ').toLowerCase();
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
  return '';
}

function pad2_(n) {
  n = String(n);
  return n.length < 2 ? '0' + n : n;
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

function getFolder_() {
  var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
