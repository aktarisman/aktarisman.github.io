# Input Daily Report Bahan Baku

Halaman input publik untuk tim QC: mencatat hasil pengecekan bahan baku
harian mengikuti formulir **FORM/QC-BB/01** "Daily Report of Raw Materials
Testing". Kode bahan dipilih dari dropdown terurut abjad dengan pencarian
(481 kode / 589 nama dari DATA SPEC BAHAN BAKU 2026 di `materials.json`),
kode dengan beberapa nama menampilkan opsi nama, dan speknya tampil otomatis
sebagai acuan "Spek:" di kolom parameter.

Saat formulir dikirim, data masuk ke spreadsheet **"Daily Report Bahan
Baku"** (tab "Daily Report", 29 kolom) dan file COA ter-upload ke folder
Drive **"COA Bahan Baku"**, lewat jembatan Google Apps Script (`Code.gs`).

## Isi repo

| File | Isi |
|---|---|
| `index.html` | Halaman input (mobile-friendly, Bahasa Indonesia) |
| `materials.json` | Master kode/nama/spek bahan baku |
| `Code.gs` | Kode jembatan Google Apps Script |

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

### B. Pasang URL ke halaman

Di `index.html`, ganti placeholder pada baris CONFIG:

```js
const CONFIG = { APPS_SCRIPT_URL: "TEMPEL_URL_WEB_APP_DI_SINI" };
```

menjadi URL `/exec` dari langkah A, lalu commit perubahan itu.

### C. Aktifkan GitHub Pages

1. Di repo ini buka **Settings → Pages**.
2. **Build and deployment → Source: Deploy from a branch**.
3. Branch: **main**, folder: **/ (root)**. Klik **Save**.
4. Tunggu ±1 menit. Halaman bisa dibuka di
   `https://aktarisman.github.io/daily-report-bahan-baku/`.

### D. Tes kirim

Buka halaman Pages, isi satu pengecekan contoh (mis. kode `E - 302`),
lampirkan file COA kecil, lalu **Kirim ke Sheets & Drive**. Pastikan baris
baru muncul di spreadsheet "Daily Report Bahan Baku" dan file COA ada di
folder Drive "COA Bahan Baku" dengan tautannya di kolom terakhir.

## Catatan

- Repo ini publik (syarat GitHub Pages di akun gratis), jadi daftar spek di
  `materials.json` bisa dilihat siapa saja yang membuka repo.
- COA yang di-upload dibagikan sebagai "siapa saja yang punya tautan bisa
  melihat" agar tautannya bisa dibuka dari spreadsheet.
- Batas ukuran file COA di halaman: 8 MB.
