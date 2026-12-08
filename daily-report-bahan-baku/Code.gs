/**
 * Jembatan Google Apps Script — Input Daily Report Bahan Baku
 *
 * Menerima POST JSON dari index.html:
 *   { row: [29 kolom], coa?: { name, mimeType, base64 } }
 * Menulis satu baris ke spreadsheet "Daily Report Bahan Baku" tab "Daily Report",
 * meng-upload COA ke folder Drive "COA Bahan Baku", dan menulis tautan COA
 * ke kolom terakhir (kolom 29) baris tersebut.
 */

var SPREADSHEET_NAME = 'Daily Report Bahan Baku';
var SHEET_NAME = 'Daily Report';
var DRIVE_FOLDER_NAME = 'COA Bahan Baku';
var HEADERS = [
  'Tanggal', 'Shift', 'Kode', 'Nama', 'Lot No.', 'Supplier', 'Tester',
  'App.', 'AV', 'IV', 'SpGr', 'R.I.', 'Color', 'MP/AP', 'IC/CP', 'OH Ct.',
  'pH', 'NV/VC', 'Vis', 'Hydr', 'Purity', 'AO', 'Others', 'Parameter Lain',
  'Quantity', 'Status', 'Remarks', 'COA', 'COA (Google Drive)'
];

function doGet() {
  return jsonOut({ ok: true, service: 'Daily Report Bahan Baku bridge' });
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

    sheet.appendRow(row);
    return jsonOut({ ok: true, coaUrl: coaUrl });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message || err) });
  }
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
    sheet.appendRow(HEADERS);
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
