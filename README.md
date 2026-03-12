# ✦ Notepad Pribadi

Aplikasi notepad web minimalis yang tersimpan di Google Spreadsheet. Bisa diakses dari mana saja melalui browser.

---

## 📁 Struktur Folder

```
notepad-pribadi/
├── index.html    ← Halaman utama (struktur HTML)
├── style.css     ← Tampilan (tema cream/dark, responsive)
├── script.js     ← Logika JS (CRUD, autosave, pencarian)
├── Code.gs       ← Backend Google Apps Script
└── README.md     ← Panduan ini
```

---

## ⚙️ Cara Setup (Ikuti Urutan Ini)

### Langkah 1 — Buat Google Spreadsheet

1. Buka [sheets.google.com](https://sheets.google.com) → buat spreadsheet baru
2. Beri nama file: **"Notepad Pribadi"**
3. Rename tab sheet menjadi: **catatan** (klik kanan tab → Rename)
4. Isi baris pertama (header) di kolom A–E:

   | A  | B     | C           | D              | E                |
   |----|-------|-------------|----------------|------------------|
   | id | judul | isi_catatan | tanggal_dibuat | tanggal_diupdate |

5. Salin **ID Spreadsheet** dari URL browser:
   ```
   https://docs.google.com/spreadsheets/d/[INI_ID_YANG_KAMU_SALIN]/edit
   ```

---

### Langkah 2 — Setup Google Apps Script

1. Buka [script.google.com](https://script.google.com)
2. Klik **+ New Project** → beri nama: `Notepad Backend`
3. Hapus kode default, **paste seluruh isi `Code.gs`**
4. Ganti baris ini dengan ID spreadsheet kamu:
   ```javascript
   const SPREADSHEET_ID = 'GANTI_DENGAN_ID_SPREADSHEET_KAMU';
   ```
5. Simpan (Ctrl+S)
6. Jalankan fungsi `setupSpreadsheet()` sekali untuk format header:
   - Klik dropdown fungsi → pilih `setupSpreadsheet` → klik ▶ Run
   - Izinkan akses saat diminta

---

### Langkah 3 — Deploy Apps Script sebagai Web App

1. Klik **Deploy** → **New Deployment**
2. Klik ikon ⚙ → pilih **Web App**
3. Isi konfigurasi:
   - Description: `Notepad Pribadi v1`
   - **Execute as: Me**
   - **Who has access: Anyone**
4. Klik **Deploy** → izinkan akses
5. **Salin Web App URL** (bentuknya seperti ini):
   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

---

### Langkah 4 — Pasang URL ke Aplikasi

Buka `script.js`, ganti baris pertama:
```javascript
const API_URL = 'https://script.google.com/macros/s/GANTI_DENGAN_URL_KAMU/exec';
```

---

### Langkah 5 — Deploy Frontend ke GitHub Pages

#### Cara A: GitHub Pages (Gratis, Mudah)

1. Buat akun di [github.com](https://github.com) jika belum punya
2. Klik **+ New repository** → beri nama misal: `notepad-pribadi`
3. Centang **Add a README file** → klik **Create repository**
4. Upload ketiga file: `index.html`, `style.css`, `script.js`
   - Klik **Add file** → **Upload files** → seret ketiga file → klik **Commit changes**
5. Aktifkan GitHub Pages:
   - Klik tab **Settings** → scroll ke **Pages** (menu kiri)
   - Source: **Deploy from a branch**
   - Branch: **main** | folder: **/ (root)**
   - Klik **Save**
6. Tunggu 1–2 menit, lalu akses di:
   ```
   https://[username-kamu].github.io/notepad-pribadi/
   ```

#### Cara B: Vercel (Lebih Cepat)

1. Daftar di [vercel.com](https://vercel.com) menggunakan akun GitHub
2. Klik **Add New Project** → Import repository GitHub kamu
3. Klik **Deploy** — selesai!
4. Dapat URL seperti: `https://notepad-pribadi.vercel.app`

---

## ✨ Fitur Aplikasi

| Fitur | Keterangan |
|-------|-----------|
| 📝 Buat catatan | Klik tombol "Catatan Baru" |
| ✏️ Edit catatan | Klik catatan di sidebar, langsung ketik |
| 🗑️ Hapus catatan | Tombol "Hapus" di toolbar, ada konfirmasi |
| 💾 Autosave | Tersimpan otomatis 2 detik setelah berhenti mengetik |
| 🔍 Pencarian | Ketik di kotak cari, hasil ter-highlight |
| 🌓 Dark/Light mode | Klik tombol ◑ di pojok sidebar |
| ⌨️ Shortcut | Ctrl+S simpan manual, Tab = 2 spasi |
| 📱 Responsive | Sidebar jadi drawer di HP |

---

## 🗂️ Struktur Data Spreadsheet

| Kolom | Nama | Contoh Isi |
|-------|------|-----------|
| A | id | `note_1710000000000_abc12` |
| B | judul | `Rencana Minggu Ini` |
| C | isi_catatan | `1. Beli sayuran...` |
| D | tanggal_dibuat | `2024-03-10T08:30:00.000Z` |
| E | tanggal_diupdate | `2024-03-10T10:15:00.000Z` |

---

## 🔧 Troubleshooting

**Catatan tidak tersimpan / error jaringan**
- Pastikan URL di `API_URL` (script.js) sudah benar
- Cek apakah Apps Script sudah di-deploy dengan akses **Anyone**
- Coba deploy ulang: Apps Script → Deploy → Manage deployments → Edit → New version

**Tampilan kosong / tidak muncul data**
- Buka DevTools browser (F12) → tab Console, cek error
- Pastikan nama sheet persis **catatan** (huruf kecil)
- Jalankan `testAmbil()` di Apps Script editor untuk debug

**CORS error**
- Apps Script sudah handle CORS di `doGet` dan `doPost`
- Jika masih error, coba re-deploy dengan versi baru

**Setelah update kode Apps Script**
- Wajib deploy ulang dengan **New version** agar perubahan aktif

---

## 📱 Screenshot Tampilan

```
┌─────────────────┬────────────────────────────────────┐
│ ✦ Catatan   ◑  │ Dibuat: 10 Mar · Diedit: 11 Mar    │
│                 │                              [Hapus]│
│ [+ Catatan Baru]├────────────────────────────────────│
│                 │                                    │
│ ⌕ Cari...      │ Judul Catatan                      │
│                 │                                    │
│ ● Catatan 1     │ Isi catatan ditulis di sini        │
│   Preview...    │ dengan font serif yang nyaman      │
│   10 Mar        │ dibaca, pada background seperti    │
│                 │ kertas bergaris.                    │
│ ○ Catatan 2     │                                    │
│   Preview...    │                                    │
│   9 Mar         │                                    │
│                 │                                    │
│ ● 2 catatan     │                                    │
└─────────────────┴────────────────────────────────────┘
```

---

## 🛡️ Catatan Keamanan

Aplikasi ini **tidak memiliki login**. Siapa pun yang punya URL bisa membaca dan menulis catatan.

Untuk penggunaan **pribadi saja**, ini sudah cukup. Jika ingin lebih aman:
- Jangan share URL ke orang lain
- Atau tambahkan password sederhana di `script.js` dan `Code.gs`

---

Dibuat dengan HTML, CSS, JavaScript murni + Google Apps Script.
