/**
 * ============================================================
 * Notepad Pribadi — script.js
 *
 * Alur data:
 *   Browser ←→ fetch() ←→ Google Apps Script ←→ Google Spreadsheet
 *
 * Fitur:
 *   - CRUD catatan (Create, Read, Update, Delete)
 *   - Autosave tiap 2 detik setelah berhenti mengetik
 *   - Pencarian real-time dengan highlight
 *   - Dark/light mode (tersimpan di localStorage)
 *   - Responsive sidebar
 * ============================================================
 */

// ============================================================
// 1. KONFIGURASI — GANTI URL INI
// ============================================================

/**
 * Ganti dengan URL Web App Google Apps Script kamu setelah deploy.
 * Cara deploy ada di file Code.gs dan README.md.
 */
const API_URL = 'https://script.google.com/macros/s/AKfycbzwL6ANj1qdHrWOA7ZuiI9N792jgvgx0Ti7uglrO6M65dtEhqen2AGWuI8Mye131KDhow/exec';


// ============================================================
// 2. STATE APLIKASI
// ============================================================

let semuaCatatan = [];       // Array semua catatan dari spreadsheet
let catatanAktif = null;     // Objek catatan yang sedang dibuka
let autosaveTimer = null;     // Timer untuk autosave (debounce)
let adaPerubahan = false;    // Apakah ada perubahan yang belum disimpan
const AUTOSAVE_DELAY = 2000;   // Delay autosave dalam milidetik (2 detik)


// ============================================================
// 3. INISIALISASI APLIKASI
// ============================================================

/**
 * Dipanggil saat halaman selesai dimuat.
 * Memuat tema dan data awal dari spreadsheet.
 */
document.addEventListener('DOMContentLoaded', () => {
  muatTema();

  // Cek apakah sudah login di sesi ini
  if (sessionStorage.getItem('notepad-auth') === 'true') {
    sembunyikanLoginScreen();
    muatSemuaCatatan();
  } else {
    tampilkanLoginScreen();
  }

  // Tekan Enter di input PIN = langsung login
  document.getElementById('inputPin').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') prosesLogin();
  });
});


// ============================================================
// 3b. SISTEM LOGIN
// ============================================================

/**
 * PIN yang benar. Ganti nilai ini sesuai keinginan.
 */
const CORRECT_PIN = '1234';

/**
 * Tampilkan layar login.
 */
function tampilkanLoginScreen() {
  const screen = document.getElementById('loginScreen');
  screen.classList.remove('hidden');
  setTimeout(() => document.getElementById('inputPin').focus(), 100);
}

/**
 * Sembunyikan layar login (tampilkan app utama).
 */
function sembunyikanLoginScreen() {
  const screen = document.getElementById('loginScreen');
  screen.classList.add('hidden');
}

/**
 * Proses input PIN dari pengguna.
 * Jika benar: masuk ke app. Jika salah: tampilkan error + animasi shake.
 */
function prosesLogin() {
  const inputEl = document.getElementById('inputPin');
  const errorEl = document.getElementById('loginError');
  const pin = inputEl.value.trim();

  if (pin === CORRECT_PIN) {
    // Simpan status login di sessionStorage (hilang saat tab ditutup)
    sessionStorage.setItem('notepad-auth', 'true');

    // Animasi keluar login screen
    const screen = document.getElementById('loginScreen');
    screen.style.transition = 'opacity 0.3s ease';
    screen.style.opacity = '0';

    setTimeout(() => {
      sembunyikanLoginScreen();
      screen.style.opacity = '';
      screen.style.transition = '';
      muatSemuaCatatan();
    }, 300);

  } else {
    // Tampilkan pesan error
    errorEl.classList.remove('hidden');

    // Animasi shake pada input
    inputEl.classList.remove('shake');
    void inputEl.offsetWidth; // Trigger reflow
    inputEl.classList.add('shake');

    // Kosongkan dan fokus ulang
    inputEl.value = '';
    inputEl.focus();

    // Sembunyikan error setelah 3 detik
    clearTimeout(window._loginErrorTimer);
    window._loginErrorTimer = setTimeout(() => {
      errorEl.classList.add('hidden');
    }, 3000);
  }
}


// ============================================================
// 4. OPERASI API — Komunikasi dengan Google Apps Script
// ============================================================

/**
 * Fungsi umum untuk memanggil API.
 * Semua request ke Apps Script melewati fungsi ini.
 *
 * @param {string} method - 'GET' atau 'POST'
 * @param {Object} body   - Data yang dikirim (untuk POST)
 * @returns {Promise<Object>} - Response JSON dari Apps Script
 */
async function panggilAPI(method, body = null) {
  try {
    const options = {
      method,
      // Apps Script butuh mode redirect:follow karena ada redirect OAuth
      redirect: 'follow',
    };

    if (method === 'POST' && body) {
      options.headers = { 'Content-Type': 'text/plain' };
      options.body = JSON.stringify(body);
    }

    // Untuk GET, parameter dikirim via query string
    const url = method === 'GET' && body
      ? `${API_URL}?${new URLSearchParams(body)}`
      : API_URL;

    const res = await fetch(url, options);
    const json = await res.json();
    return json;

  } catch (err) {
    console.error('API Error:', err);
    throw err;
  }
}

/**
 * Memuat semua catatan dari spreadsheet.
 * Dipanggil saat halaman pertama kali dibuka dan setelah operasi CRUD.
 */
async function muatSemuaCatatan() {
  setSyncStatus('syncing', 'Memuat...');

  try {
    const hasil = await panggilAPI('GET', { action: 'getAll' });

    if (hasil.status === 'success') {
      semuaCatatan = hasil.data || [];
      tampilkanDaftarCatatan(semuaCatatan);
      updateNotesCount(semuaCatatan.length);
      setSyncStatus('success', 'Tersinkron');
    } else {
      throw new Error(hasil.message);
    }

  } catch (err) {
    setSyncStatus('error', 'Gagal memuat');
    tampilkanToast('Gagal memuat catatan. Cek koneksi internet.', 'error');
    console.error(err);
  }
}

/**
 * Membuat catatan baru di spreadsheet.
 * @param {Object} data - { judul, isi_catatan }
 */
async function simpanCatatanBaru(data) {
  const hasil = await panggilAPI('POST', {
    action: 'create',
    judul: data.judul || 'Tanpa Judul',
    isi: data.isi_catatan || ''
  });

  if (hasil.status !== 'success') {
    throw new Error(hasil.message || 'Gagal menyimpan');
  }

  return hasil.data; // Kembalikan data catatan yang baru dibuat (termasuk id)
}

/**
 * Mengupdate catatan yang sudah ada di spreadsheet.
 * @param {string} id   - ID catatan
 * @param {Object} data - { judul, isi_catatan }
 */
async function updateCatatan(id, data) {
  const hasil = await panggilAPI('POST', {
    action: 'update',
    id,
    judul: data.judul || 'Tanpa Judul',
    isi: data.isi_catatan || ''
  });

  if (hasil.status !== 'success') {
    throw new Error(hasil.message || 'Gagal mengupdate');
  }

  return hasil.data;
}

/**
 * Menghapus catatan dari spreadsheet.
 * @param {string} id - ID catatan yang akan dihapus
 */
async function hapusCatatanDariAPI(id) {
  const hasil = await panggilAPI('POST', {
    action: 'delete',
    id
  });

  if (hasil.status !== 'success') {
    throw new Error(hasil.message || 'Gagal menghapus');
  }
}


// ============================================================
// 5. TAMPILAN DAFTAR CATATAN (SIDEBAR)
// ============================================================

/**
 * Merender ulang daftar catatan di sidebar.
 * @param {Array}  data         - Array catatan yang akan ditampilkan
 * @param {string} kataCari     - Kata kunci pencarian (untuk highlight)
 */
function tampilkanDaftarCatatan(data, kataCari = '') {
  const container = document.getElementById('notesList');
  const emptyState = document.getElementById('emptyState');

  // Kosongkan container dulu (kecuali emptyState)
  const kartuLama = container.querySelectorAll('.note-card');
  kartuLama.forEach(k => k.remove());

  if (data.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  // Render setiap catatan sebagai kartu
  data.forEach(catatan => {
    const kartu = buatElemenKartu(catatan, kataCari);
    container.appendChild(kartu);
  });
}

/**
 * Membuat elemen HTML kartu catatan.
 * @param {Object} catatan  - Data catatan
 * @param {string} kataCari - Untuk highlight teks pencarian
 * @returns {HTMLElement}
 */
function buatElemenKartu(catatan, kataCari = '') {
  const div = document.createElement('div');
  div.className = 'note-card';
  div.dataset.id = catatan.id;

  // Tandai aktif jika ini catatan yang sedang dibuka
  if (catatanAktif && catatanAktif.id === catatan.id) {
    div.classList.add('active');
  }

  // Teks untuk ditampilkan (dengan highlight jika ada pencarian)
  const judulHtml = highlight(catatan.judul || 'Tanpa Judul', kataCari);
  const previewHtml = highlight(buatPreview(catatan.isi_catatan), kataCari);
  const tanggal = formatTanggal(catatan.tanggal_diupdate || catatan.tanggal_dibuat);

  div.innerHTML = `
    <div class="note-card-title">${judulHtml}</div>
    <div class="note-card-preview">${previewHtml}</div>
    <div class="note-card-date">${tanggal}</div>
  `;

  // Klik kartu = buka catatan tersebut
  div.addEventListener('click', () => bukaCatatan(catatan));

  return div;
}

/**
 * Membuat teks preview dari isi catatan (50 karakter pertama).
 * @param {string} isi
 * @returns {string}
 */
function buatPreview(isi) {
  if (!isi) return 'Catatan kosong...';
  const teks = isi.replace(/\n/g, ' ').trim();
  return teks.length > 55 ? teks.substring(0, 55) + '…' : teks;
}

/**
 * Memberi highlight (warna) pada teks yang cocok dengan kata cari.
 * @param {string} teks
 * @param {string} kata
 * @returns {string} HTML dengan tag <mark>
 */
function highlight(teks, kata) {
  if (!kata) return escapeHtml(teks);
  const safe = escapeHtml(teks);
  const safeK = escapeHtml(kata);
  const regex = new RegExp(`(${safeK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return safe.replace(regex, '<mark class="highlight">$1</mark>');
}

/**
 * Escape HTML untuk mencegah XSS.
 */
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}


// ============================================================
// 6. EDITOR CATATAN
// ============================================================

/**
 * Membuka catatan di area editor.
 * @param {Object} catatan - Data catatan yang dipilih
 */
function bukaCatatan(catatan) {
  // Simpan perubahan catatan sebelumnya dulu (jika ada)
  if (adaPerubahan && catatanAktif) {
    simpanPerubahan(); // Simpan segera tanpa menunggu debounce
  }

  catatanAktif = catatan;
  adaPerubahan = false;

  // Isi editor dengan data catatan
  document.getElementById('inputJudul').value = catatan.judul || '';
  document.getElementById('inputIsi').value = catatan.isi_catatan || '';

  // Update meta tanggal
  document.getElementById('metaDibuat').textContent =
    'Dibuat: ' + formatTanggal(catatan.tanggal_dibuat);
  document.getElementById('metaUpdate').textContent =
    'Diedit: ' + formatTanggal(catatan.tanggal_diupdate || catatan.tanggal_dibuat);

  // Reset indikator autosave
  setAutosaveIndicator('');

  // Sembunyikan welcome screen, tampilkan toolbar
  document.getElementById('welcomeScreen').classList.add('hidden');
  document.getElementById('editorToolbar').style.visibility = 'visible';

  // Update tampilan aktif di sidebar
  document.querySelectorAll('.note-card').forEach(k => {
    k.classList.toggle('active', k.dataset.id === String(catatan.id));
  });

  // Fokus ke textarea
  document.getElementById('inputIsi').focus();

  // Tutup sidebar di mobile
  if (window.innerWidth <= 768) {
    closeSidebar();
  }
}

/**
 * Membuat catatan baru (kosong) dan langsung membukanya di editor.
 */
async function buatCatatanBaru() {
  // Simpan perubahan yang ada dulu
  if (adaPerubahan && catatanAktif) {
    await simpanPerubahan();
  }

  setSyncStatus('syncing', 'Membuat...');

  try {
    const catatan = await simpanCatatanBaru({ judul: '', isi_catatan: '' });

    // Tambahkan ke array lokal dan tampilkan di sidebar
    semuaCatatan.unshift(catatan); // Tambah di awal list
    tampilkanDaftarCatatan(semuaCatatan);
    updateNotesCount(semuaCatatan.length);

    // Buka catatan baru di editor
    bukaCatatan(catatan);

    // Fokus ke judul agar langsung bisa diketik
    document.getElementById('inputJudul').focus();

    setSyncStatus('success', 'Tersinkron');

  } catch (err) {
    setSyncStatus('error', 'Gagal');
    tampilkanToast('Gagal membuat catatan baru', 'error');
    console.error(err);
  }
}

/**
 * Dipanggil setiap kali ada perubahan teks di editor (judul/isi).
 * Memulai timer autosave (debounce 2 detik).
 */
function onEditorChange() {
  if (!catatanAktif) return;

  adaPerubahan = true;
  setAutosaveIndicator('saving');

  // Batalkan timer sebelumnya, mulai timer baru
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    simpanPerubahan();
  }, AUTOSAVE_DELAY);
}

/**
 * Menyimpan perubahan catatan aktif ke spreadsheet.
 * Dipanggil oleh autosave timer atau Ctrl+S.
 */
async function simpanPerubahan() {
  if (!catatanAktif || !adaPerubahan) return;

  clearTimeout(autosaveTimer);
  adaPerubahan = false;

  const judul = document.getElementById('inputJudul').value.trim();
  const isi = document.getElementById('inputIsi').value;

  setSyncStatus('syncing', 'Menyimpan...');

  try {
    const hasilUpdate = await updateCatatan(catatanAktif.id, {
      judul: judul || 'Tanpa Judul',
      isi_catatan: isi
    });

    // Update data di state lokal
    catatanAktif.judul = judul || 'Tanpa Judul';
    catatanAktif.isi_catatan = isi;
    catatanAktif.tanggal_diupdate = hasilUpdate.tanggal_diupdate;

    // Update tampilan meta tanggal
    document.getElementById('metaUpdate').textContent =
      'Diedit: ' + formatTanggal(catatanAktif.tanggal_diupdate);

    // Update kartu di sidebar
    const idx = semuaCatatan.findIndex(c => c.id === catatanAktif.id);
    if (idx !== -1) semuaCatatan[idx] = { ...semuaCatatan[idx], ...catatanAktif };

    tampilkanDaftarCatatan(semuaCatatan, document.getElementById('inputCari').value);

    setAutosaveIndicator('saved');
    setSyncStatus('success', 'Tersimpron');

    // Sembunyikan indikator "Tersimpan" setelah 3 detik
    setTimeout(() => setAutosaveIndicator(''), 3000);

  } catch (err) {
    adaPerubahan = true; // Tandai belum tersimpan
    setAutosaveIndicator('');
    setSyncStatus('error', 'Gagal simpan');
    tampilkanToast('Gagal menyimpan. Coba lagi.', 'error');
    console.error(err);
  }
}

/**
 * Menangani shortcut keyboard di editor.
 * - Ctrl+S / Cmd+S : simpan manual
 * - Tab            : sisipkan 2 spasi (indentasi)
 */
function handleKeydown(event) {
  // Ctrl+S atau Cmd+S
  if ((event.ctrlKey || event.metaKey) && event.key === 's') {
    event.preventDefault();
    if (adaPerubahan) simpanPerubahan();
    return;
  }

  // Tab → sisipkan 2 spasi
  if (event.key === 'Tab') {
    event.preventDefault();
    const ta = event.target;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    ta.value = ta.value.substring(0, start) + '  ' + ta.value.substring(end);
    ta.selectionStart = ta.selectionEnd = start + 2;
    onEditorChange();
  }
}


// ============================================================
// 7. HAPUS CATATAN
// ============================================================

/**
 * Menampilkan modal konfirmasi sebelum menghapus.
 */
function konfirmasiHapus() {
  if (!catatanAktif) return;

  document.getElementById('modalNamaCatatan').textContent =
    catatanAktif.judul || 'Tanpa Judul';

  document.getElementById('modalHapus').classList.remove('hidden');
}

/**
 * Menutup modal konfirmasi tanpa menghapus.
 */
function tutupModal() {
  document.getElementById('modalHapus').classList.add('hidden');
}

/**
 * Menghapus catatan aktif setelah konfirmasi.
 */
async function hapusCatatan() {
  tutupModal();

  if (!catatanAktif) return;

  const idHapus = catatanAktif.id;
  setSyncStatus('syncing', 'Menghapus...');

  try {
    await hapusCatatanDariAPI(idHapus);

    // Hapus dari array lokal
    semuaCatatan = semuaCatatan.filter(c => c.id !== idHapus);
    tampilkanDaftarCatatan(semuaCatatan);
    updateNotesCount(semuaCatatan.length);

    // Reset editor ke welcome screen
    catatanAktif = null;
    adaPerubahan = false;
    document.getElementById('inputJudul').value = '';
    document.getElementById('inputIsi').value = '';
    document.getElementById('welcomeScreen').classList.remove('hidden');
    document.getElementById('editorToolbar').style.visibility = 'hidden';

    setSyncStatus('success', 'Tersinkron');
    tampilkanToast('Catatan dihapus');

  } catch (err) {
    setSyncStatus('error', 'Gagal');
    tampilkanToast('Gagal menghapus catatan', 'error');
    console.error(err);
  }
}

// Tutup modal jika klik di luar area modal
document.getElementById('modalHapus').addEventListener('click', function (e) {
  if (e.target === this) tutupModal();
});


// ============================================================
// 8. PENCARIAN
// ============================================================

/**
 * Filter dan tampilkan catatan berdasarkan kata kunci.
 * Dipanggil setiap kali ada input di kotak pencarian.
 */
function cariCatatan() {
  const kata = document.getElementById('inputCari').value.trim();
  const btnClear = document.getElementById('btnClearSearch');

  // Tampilkan/sembunyikan tombol clear
  btnClear.classList.toggle('hidden', kata === '');

  if (kata === '') {
    // Tampilkan semua catatan
    tampilkanDaftarCatatan(semuaCatatan);
    return;
  }

  // Filter catatan yang mengandung kata kunci (judul atau isi)
  const kataLower = kata.toLowerCase();
  const hasilFilter = semuaCatatan.filter(c =>
    (c.judul || '').toLowerCase().includes(kataLower) ||
    (c.isi_catatan || '').toLowerCase().includes(kataLower)
  );

  tampilkanDaftarCatatan(hasilFilter, kata);
  updateNotesCount(hasilFilter.length, semuaCatatan.length);
}

/**
 * Bersihkan pencarian dan tampilkan semua catatan.
 */
function bersihkanCarian() {
  document.getElementById('inputCari').value = '';
  document.getElementById('btnClearSearch').classList.add('hidden');
  tampilkanDaftarCatatan(semuaCatatan);
  updateNotesCount(semuaCatatan.length);
}


// ============================================================
// 9. DARK/LIGHT MODE
// ============================================================

/**
 * Muat tema yang tersimpan di localStorage.
 */
function muatTema() {
  const tema = localStorage.getItem('notepad-tema') || 'light';
  setTema(tema);
}

/**
 * Toggle antara light dan dark mode.
 */
function toggleTheme() {
  const sekarang = document.documentElement.getAttribute('data-theme');
  const baru = sekarang === 'dark' ? 'light' : 'dark';
  setTema(baru);
}

/**
 * Terapkan tema ke halaman dan simpan ke localStorage.
 * @param {string} tema - 'light' atau 'dark'
 */
function setTema(tema) {
  document.documentElement.setAttribute('data-theme', tema);
  localStorage.setItem('notepad-tema', tema);

  // Update ikon tombol tema
  document.getElementById('themeIcon').textContent = tema === 'dark' ? '○' : '◑';
}


// ============================================================
// 10. SIDEBAR MOBILE
// ============================================================

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const isOpen = sidebar.classList.contains('open');

  if (isOpen) {
    closeSidebar();
  } else {
    sidebar.classList.add('open');
    overlay.classList.remove('hidden');
    overlay.classList.add('visible');
    document.getElementById('toggleIcon').textContent = '✕';
  }
}

function closeSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  sidebar.classList.remove('open');
  overlay.classList.remove('visible');
  overlay.classList.add('hidden');
  document.getElementById('toggleIcon').textContent = '☰';
}


// ============================================================
// 11. UTILITAS UI
// ============================================================

/**
 * Set status sinkronisasi di footer sidebar.
 * @param {'syncing'|'success'|'error'|''} status
 * @param {string} teks
 */
function setSyncStatus(status, teks) {
  const el = document.getElementById('syncStatus');
  el.className = 'sync-status ' + status;
  document.getElementById('syncText').textContent = teks;
}

/**
 * Update teks counter jumlah catatan.
 * @param {number} tampil  - Jumlah catatan yang ditampilkan
 * @param {number} total   - Total semua catatan (opsional, untuk saat filter aktif)
 */
function updateNotesCount(tampil, total = null) {
  const el = document.getElementById('notesCount');
  if (total !== null && tampil !== total) {
    el.textContent = `${tampil} dari ${total}`;
  } else {
    el.textContent = `${tampil} catatan`;
  }
}

/**
 * Set teks indikator autosave di toolbar.
 * @param {'saving'|'saved'|''} status
 */
function setAutosaveIndicator(status) {
  const el = document.getElementById('autosaveIndicator');
  if (status === 'saving') {
    el.textContent = '○ Menyimpan...';
    el.className = 'autosave-indicator saving';
  } else if (status === 'saved') {
    el.textContent = '✓ Tersimpan';
    el.className = 'autosave-indicator saved';
  } else {
    el.textContent = '';
    el.className = 'autosave-indicator';
  }
}

/**
 * Tampilkan toast notifikasi singkat.
 * @param {string} pesan
 * @param {'success'|'error'} tipe
 */
function tampilkanToast(pesan, tipe = 'success') {
  const toast = document.getElementById('toast');
  document.getElementById('toastMsg').textContent = pesan;
  document.getElementById('toastIcon').textContent = tipe === 'error' ? '✕' : '✓';

  toast.className = tipe === 'error' ? 'toast error' : 'toast';
  toast.classList.remove('hidden');

  // Sembunyikan otomatis setelah 3 detik
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

/**
 * Format timestamp ISO menjadi teks lokal Indonesia.
 * @param {string} iso - Tanggal ISO string
 * @returns {string}
 */
function formatTanggal(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

// Sembunyikan toolbar editor saat pertama kali muat
document.getElementById('editorToolbar').style.visibility = 'hidden';
