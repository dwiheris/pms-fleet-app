# BKS Fleet PMS Report Generator

Aplikasi web lokal untuk generate laporan PMS (Planned Maintenance System) armada kapal BKS.

## 📌 Deskripsi Aplikasi

Aplikasi ini memproses file PMS Excel yang berisi data maintenance kapal dan menghasilkan laporan yang komprehensif dengan:
- Summary Status ME (Main Engine) & AE (Auxiliary Engine) per kapal
- Detail item yang sudah atau akan melampaui jadwal maintenance (overdue)
- AE Running Hours untuk setiap unit (AE#1, AE#2, AE#3)
- Laporan PDF yang dapat diunduh
- Dashboard untuk melihat dan mengelola laporan per periode

## 🌐 Akses Online (Gratis)

Jalankan `run_online.bat`, tentukan username dan password, lalu tunggu URL HTTPS dengan akhiran `trycloudflare.com` tampil di terminal.

**⚠️ Penting:**
- Komputer ini harus tetap menyala dan terhubung ke internet
- Jangan tutup terminal selama URL online digunakan
- Data pada folder `reports/` dan `uploads/` tetap berada di komputer lokal (tidak upload ke cloud)
- URL sementara akan berubah setiap kali launcher dijalankan

## 📋 Persyaratan

- Python 3.9 atau lebih baru
- pip (package manager Python)
- Koneksi internet (untuk font CDN pada PDF pertama kali)

## 🚀 Instalasi & Cara Menjalankan

### Windows (Rekomendasi)
```
Double-click: run.bat
```

### Windows (Manual)
```bash
pip install -r requirements.txt
python app.py
```

### Linux / macOS
```bash
chmod +x run.sh
./run.sh
```

### Manual (Semua Platform)
```bash
pip install -r requirements.txt
python app.py
```

Aplikasi akan berjalan di: **http://localhost:5050**

## 📤 Cara Upload File Excel PMS

1. Buka aplikasi di browser (http://localhost:5050)
2. Pilih halaman "Upload PMS" atau klik tombol **"Upload File"**
3. Pilih file Excel (`.xlsx`) dari folder kapal atau select folder
4. Pilih **Bulan & Tahun** periode laporan yang ingin di-generate
5. Aplikasi akan **otomatis mendeteksi nama kapal** dari file
6. Klik **"Generate Laporan"** untuk membuat laporan
7. Laporan akan tersimpan di folder `reports/YYYY-MM/data.json`
8. Klik **"Download PDF"** untuk export laporan sebagai file PDF

**Format File Excel yang Didukung:**
File harus dalam format `.xlsx` dengan minimal 3 sheet:
- `DASHBOARD` — Total jobs, overdue status per komponen
- `ME` atau `ME ` — Data running hours dan overdue Main Engine
- `AE` atau `AE ` — Data running hours dan overdue Auxiliary Engine

## 📁 Struktur Folder

```
pms_fleet_app/
├── app.py                          # Flask backend utama
├── pms_processor.py                # Logika ekstraksi & proses data PMS
├── requirements.txt                # Dependency Python
├── run.bat                         # Launcher Windows
├── run.sh                          # Launcher Linux/Mac
├── run_online.bat                  # Launcher akses online (Cloudflare Tunnel)
├── run_online.ps1                  # Script PowerShell untuk online access
│
├── templates/
│   ├── index.html                  # Halaman upload & dashboard
│   ├── report.html                 # Tampilan laporan
│   └── vessel_detail.html          # Detail kapal
│
├── static/
│   ├── css/                        # File styling
│   └── js/                         # JavaScript interaktif
│
├── reports/                        # Laporan tersimpan (akan dibuat otomatis)
│   └── YYYY-MM/
│       └── data.json               # Data laporan dalam format JSON
│
├── uploads/                        # Temp folder upload (auto-cleaned)
│   └── [temporary upload files]
│
├── tools/                          # Utility tools (tidak di-commit)
└── .gitignore                      # File untuk ignore dari Git
```

## 📊 Fitur Utama

- ✅ Upload multiple file `.xlsx` atau pilih folder sekaligus
- ✅ Pilih periode laporan (bulan & tahun fleksibel)
- ✅ Otomatis deteksi nama kapal dari nama file
- ✅ Summary Status ME & AE per kapal (OK / WARNING / CRITICAL)
- ✅ Detail item overdue dengan pengelompokan per komponen
- ✅ AE Running Hours per unit (AE#1, AE#2, AE#3)
- ✅ Download laporan sebagai PDF (format A3 landscape)
- ✅ Laporan disimpan permanent di folder `reports/`
- ✅ Dashboard untuk lihat & hapus laporan per periode
- ✅ UI responsif dan user-friendly

## 🔑 Status KPI Threshold (TMSA/OCIMF)

| Status   | Overdue % | Deskripsi |
|----------|-----------|-----------|
| ✅ OK     | ≤ 6%      | Semua item maintenance on-schedule |
| ⚠️ WARNING | 6% – 15%  | Ada beberapa item mendekati overdue |
| 🔴 CRITICAL | > 15%   | Banyak item sudah melampaui jadwal |

## 🛠 Troubleshooting

### Port 5050 sudah dipakai?
Edit file `app.py` baris terakhir: ubah `port=5050` ke port lain, misal `5051`.
```python
app.run(debug=True, host='0.0.0.0', port=5051)  # Ubah port di sini
```

### File tidak terbaca?
Pastikan file memenuhi kriteria:
- Format `.xlsx` (bukan `.xls` atau `.csv`)
- Memiliki sheet `DASHBOARD`, `ME`, dan `AE`
- Tidak ada password protection pada file
- Nama file berisi nama kapal (contoh: `MV_NUSANTARA_PMS_2026.xlsx`)

### PDF tidak muncul / tidak bisa didownload?
- Pastikan browser (Chrome/Edge/Firefox) mengizinkan popup dan download
- Coba klik kanan → "Save as..."
- Nonaktifkan adblocker jika ada

### Error "Module not found"?
Jalankan ulang: `pip install -r requirements.txt`

## 📌 Catatan Penting untuk GitHub

⚠️ **Data Excel dan Laporan Tidak Disimpan di GitHub**

Folder berikut **TIDAK** akan di-upload ke GitHub (sudah dikonfigurasi di `.gitignore`):
- `reports/` — Laporan yang sudah di-generate
- `uploads/` — File Excel yang di-upload
- `tools/` — Utility tools
- `.venv/` — Virtual environment
- `__pycache__/` — Cache Python
- File `*.log` — Log file
- File `.env` — Environment variables

**Alasan:** Folder ini berisi data lokal, konfigurasi sensitif, atau file temporary yang akan dibuat otomatis saat aplikasi berjalan.

**Backup Data Lokal:** Pastikan Anda secara terpisah melakukan backup folder `reports/` dan `uploads/` jika ada data penting yang perlu disimpan.

## 🔗 Lisensi & Kontribusi

Aplikasi ini dikembangkan untuk kebutuhan internal BKS Fleet. Silakan ubah atau kustomisasi sesuai kebutuhan.

---
**Dibuat dengan ❤️ untuk BKS Fleet** | Last Updated: 2026-06-10
