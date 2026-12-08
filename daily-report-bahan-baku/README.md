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
spreadsheet **"Daily Report Bahan Baku"** dan folder Drive
**"COA Bahan Baku"**.

**Spreadsheet terpisah per tanggal, seperti formulir kertas.** Setiap
tanggal punya tab sendiri bernama ISO, mis. `2026-12-08` (nama ISO dipilih
agar tab urut kronologis dan tidak ambigu; di dalam tab tertulis
"Date: 8 Des 2026"). Ganti hari berarti input baru otomatis masuk tab baru.
Tab tanggal dibuat otomatis dengan template formulir **FORM/QC-BB/01**:
judul "DAILY REPORT OF RAW MATERIALS TESTING", "QUALITY CONTROL
DEPARTMENT", Date, "No. FORM/QC-BB/01 · Tgl Terbit: 20 Juni 1996 ·
Revisi: 0", lalu kolom persis formulir kertas — No (nomor urut otomatis),
Code/Name, Lot No., Supplier, Tester, App., AV, IV, SpGr, R.I., Color,
MP/AP, IC/CP, OH Ct., pH, NV/VC, Vis, Hydr, Purity, AO, Others, Quantity,
Remarks. Kolom kebutuhan aplikasi (Shift, Status, Parameter Lain, COA,
tautan COA) berada setelah Remarks; kolom teknis Detail Parameter (JSON),
ID, Tanggal, Kode, Nama disembunyikan (tetap ada, bisa ditampilkan kembali
di Sheets) agar tab terlihat seperti formulir kertas.

Tab lama **"Daily Report"** tetap dibaca, termasuk baris yang disinkronkan
aplikasi Muse ke tab itu, dan barisnya tetap tampil di aplikasi ini serta
bisa di-Edit/Hapus. Input baru dari aplikasi ini masuk ke tab tanggalnya.
Bila Edit mengubah tanggal laporan, barisnya dipindahkan ke tab tanggal
baru (dibuat bertemplate bila belum ada) dan dihapus dari tab lama.
Daily Report/Riwayat/Rekap membaca gabungan semua tab tanggal + tab lama.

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
version → Deploy**. Langkah ini **wajib** agar template per tanggal
(tab baru tiap ganti hari), Edit, Hapus, dan menu Buka Spreadsheet
berfungsi. URL `/exec` tetap sama, jadi tidak perlu memasang ulang URL di
halaman. Sebelum redeploy, input masih masuk ke tab lama "Daily Report"
seperti sebelumnya; data lama tidak dipindahkan otomatis.

### B. Pasang URL ke halaman

URL `/exec` sudah tertanam permanen di `index.html` pada baris CONFIG
(`APPS_SCRIPT_URL`), jadi semua perangkat langsung terhubung tanpa perlu
menempel URL. Bila suatu saat URL berubah, ganti nilai CONFIG itu lalu
commit perubahan tersebut.

Sebagai cadangan, URL juga bisa diganti per perangkat lewat tombol gear ⚙
di halaman aplikasi; URL yang ditempel di sana tersimpan di perangkat itu
saja (localStorage) dan menimpa URL CONFIG.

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
   lampirkan file COA kecil, lalu **Simpan**. Pastikan tab tanggal hari ini
   (mis. `2026-12-08`) muncul di spreadsheet bertemplate formulir dengan
   baris pengecekan itu, file COA ada di folder Drive "COA Bahan Baku", dan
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
