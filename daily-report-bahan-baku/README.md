# Daily Report Bahan Baku — Aplikasi Tim QC

Aplikasi web untuk tim QC mengikuti formulir **FORM/QC-BB/01** "Daily Report
of Raw Materials Testing", seperti aplikasi Daily Report Bahan Baku:

- **Daily Report** — laporan per tanggal (default hari ini), ringkasan
  Total/Lolos/Tidak Lolos, dikelompokkan per shift Pagi/Siang/Non Shift.
- **Riwayat** — seluruh laporan, bisa dicari (kode, nama, lot, supplier,
  tester) dan disaring per status, dikelompokkan per tanggal.
- **Rekap** — rekap bulanan: total, lolos, tidak lolos, tingkat lolos,
  per bahan, dan per hari.
- **Spesifikasi** — menu spesifikasi bahan baku: cari kode atau nama bahan,
  lalu ketuk bahan untuk melihat tabel spesifikasinya (parameter dan nilai
  spek persis dari `materials.json`). Kode dengan beberapa nama menampilkan
  pilihan nama, dan ada tombol **Input pengecekan bahan ini** yang membuka
  formulir Tambah sudah terisi kode/nama bahan itu. Menu ini murni membaca
  `materials.json`, jadi tidak perlu redeploy Apps Script.
- **Tambah** — formulir input pengecekan: kode bahan dipilih dari dropdown
  terurut abjad dengan pencarian (daftar spek di `materials.json`), kode
  dengan beberapa nama menampilkan opsi nama, spek tampil otomatis sebagai
  acuan "Spek:", parameter FORM/QC-BB/01, status Lolos/Tidak Lolos, dan
  lampiran COA (PDF/foto, maks 8 MB). Di samping tiap kolom hasil pengujian
  ada checkbox penilaian: dicentang berarti parameter itu **Lolos**
  (hijau), tidak dicentang berarti **Tidak Lolos** (merah); hasil kosong
  tidak dinilai. Penilaian per parameter tersimpan di kolom
  "Detail Parameter (JSON)" dan tampil berwarna di detail laporan.
  Parameter tambahan juga punya checkbox yang sama, plus opsi **Report**
  untuk hasil yang dicatat apa adanya tanpa penilaian.

Setiap kartu laporan bisa diketuk untuk **membuka seluruh isinya**: semua
parameter, detail parameter (hasil, spesifikasi, penilaian), parameter lain,
quantity, remarks, status, dan tautan COA di Google Drive. Di detail laporan
juga ada tombol **Edit** (formulir terisi data laporan itu; COA lama bisa
dipertahankan, diganti, atau dihapus lampirannya) dan **Hapus** (dengan
konfirmasi; barisnya dihapus dari spreadsheet, file COA di Drive sengaja
dibiarkan). Setelah terhubung, menu **Buka Spreadsheet** (ikon tabel di
header, juga di panel gear ⚙) membuka spreadsheet-nya di tab baru.

Data dibaca dan ditulis lewat jembatan Google Apps Script (`Code.gs`) ke
spreadsheet **"Daily Report Bahan Baku"** (tab "Daily Report") dan folder
Drive **"COA Bahan Baku"**. Kiriman baru juga menyimpan detail parameter
sebagai JSON di kolom tambahan "Detail Parameter (JSON)" setelah kolom yang
ada, agar spesifikasi/penilaian tidak hilang saat dibaca kembali; baris lama
tanpa kolom itu tetap tampil apa adanya.

> **Peringatan privasi:** halaman ini publik (GitHub Pages) dan Apps Script
> di-deploy dengan akses "Anyone", jadi **siapa pun yang memiliki tautan
> halaman/URL Web App dapat membaca, mengubah (Edit), dan menghapus seluruh
> laporan QC beserta tautan COA-nya**, bukan hanya menginput. Daftar spek di
> `materials.json` juga publik. Jangan sebarkan tautannya ke luar tim.

## Isi repo

| File | Isi |
|---|---|
| `index.html` | Aplikasi (tab Daily Report/Riwayat/Rekap/Spesifikasi + formulir Tambah) |
| `materials.json` | Master kode/nama/spek bahan baku |
| `Code.gs` | Jembatan Google Apps Script (baca `doGet` + tulis `doPost`) |

## Deploy (sekali saja, oleh pemilik akun Google)

### A. Deploy Apps Script

1. Buka [script.google.com](https://script.google.com) dengan akun Google
   pemilik spreadsheet Daily Report, lalu **New project**.
2. Hapus isi `Code.gs` bawaan, tempel seluruh isi file `Code.gs` dari repo
   ini, lalu simpan.
3. Klik **Deploy → New deployment**, pilih type **Web app**.
4. Isi: **Execute as: Me**, **Who has access: Anyone**. Klik **Deploy**.
5. Setujui izin akses (Sheets dan Drive) bila diminta.
6. Salin **Web app URL** yang berakhiran `/exec`.

**Sudah pernah deploy versi lama?** Tempel `Code.gs` terbaru menimpa yang
lama, lalu **Deploy → Manage deployments → Edit (pensil) → Version: New
version → Deploy**. Langkah ini **wajib** agar fitur Edit, Hapus, dan menu
Buka Spreadsheet berfungsi (versi lama hanya bisa tambah dan baca). URL
`/exec` tetap sama, jadi tidak perlu memasang ulang URL di halaman.

### B. Pasang URL ke halaman

Cara cepat (tanpa mengubah kode): buka halaman aplikasinya, tempel URL
`/exec` pada kotak "Laporan belum terhubung", lalu **Simpan & Muat Laporan**.
URL tersimpan di perangkat itu saja (localStorage), jadi tiap perangkat tim
perlu memasangnya sekali.

Cara permanen untuk semua perangkat: di `index.html`, ganti placeholder pada
baris CONFIG:

```js
const CONFIG = { APPS_SCRIPT_URL: "TEMPEL_URL_WEB_APP_DI_SINI" };
```

menjadi URL `/exec` dari langkah A, lalu commit perubahan itu.

### C. GitHub Pages

Halaman ini live di
`https://aktarisman.github.io/daily-report-bahan-baku/`
(repo `aktarisman.github.io`, folder `daily-report-bahan-baku/`).

### D. Tes ujung ke ujung

1. Buka halaman, pasang URL Apps Script (langkah B) — tab Daily Report,
   Riwayat, dan Rekap harus menampilkan laporan yang sudah ada di
   spreadsheet.
2. Ketuk satu kartu laporan: seluruh parameter, remarks, dan tautan COA
   harus tampil dan bisa dibuka.
3. Lewat **Tambah**, isi satu pengecekan contoh (mis. kode `E - 302`),
   lampirkan file COA kecil, lalu **Simpan**. Pastikan baris baru muncul di
   spreadsheet, file COA ada di folder Drive "COA Bahan Baku", dan
   pengecekan itu tampil di tab Daily Report.
4. Buka detail pengecekan contoh itu, coba **Edit** (ubah satu nilai, lalu
   **Simpan** — baris yang sama di spreadsheet harus berubah, bukan baris
   baru), menu **Buka Spreadsheet** di header, dan terakhir **Hapus**
   pengecekan contohnya.

## Catatan

- Repo ini publik (syarat GitHub Pages di akun gratis), jadi daftar spek di
  `materials.json` bisa dilihat siapa saja yang membuka repo.
- COA yang di-upload dibagikan sebagai "siapa saja yang punya tautan bisa
  melihat" agar tautannya bisa dibuka dari spreadsheet dan aplikasi.
- Menghapus laporan hanya menghapus barisnya di spreadsheet; file COA di
  folder Drive "COA Bahan Baku" tidak ikut dihapus. Mengganti COA saat Edit
  juga membiarkan file lama di Drive.
- Batas ukuran file COA di halaman: 8 MB.
- Sebelum URL Apps Script dipasang, tab laporan menampilkan pemberitahuan
  bahwa laporan akan tampil setelah URL dipasang — tidak ada data contoh.
