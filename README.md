# Lapangan Aim

Trainer Valorant buat pemain baru, jalan langsung di browser. Isinya pemanasan sebelum main, recoil semua senjata, duel lawan bot, gerakan, dan latihan ambil keputusan.

![Layar utama](docs/main.jpg)

| Latihan pindah target | Pilih senjata |
|---|---|
| ![Latihan pindah target](docs/tembak.jpg) | ![Pilih senjata](docs/senjata.jpg) |

## Cara pakai

Nggak perlu install apa pun. Buka `index.html` di Edge atau Chrome.

Kalau mau lewat localhost:

```
python -m http.server 5500 --bind 127.0.0.1
```

Lalu buka http://localhost:5500 dan tekan F11 biar layar penuh.

Pilih salah satu alamat dan pakai terus. Skor disimpan di browser per alamat, jadi skor dari `index.html` dan dari localhost nggak nyambung.

### Pertama kali

1. Buka **Setting**, isi sensitivity yang kamu pakai di Valorant.
2. Klik **Ukur DPI**, lalu geser mouse 10 cm pakai penggaris.
3. Balik ke **Main**, pilih senjata utama, klik **Mulai**.

### Tombol

| Tombol | Fungsi |
|---|---|
| Mouse | Lihat, klik kiri nembak, klik kanan scope |
| A / D | Geser kiri dan kanan |
| Shift | Jalan pelan, langkahnya nggak kedengaran |
| R | Reload |
| 1 / 2 / 3 | Jawab jumlah musuh di latihan Ngintip info |
| Esc | Jeda |

## Isi latihan

| Tab | Yang dilatih |
|---|---|
| **Main** | Pemanasan 7 menit, misi harian, duel 12 ronde lawan bot yang nembak balik |
| **Latihan** | Stop cepat, strafe, peek, ngintip info, hindari flash, koreksi kecil, flick, tahan angle, ikuti target |
| **Senjata** | Recoil 20 senjata dan pindah target dalam satu semprotan |
| **Otak** | Posisi di denah, kapan pakai skill, keputusan ronde |
| **Setting** | Volume, sensitivity, DPI, dan tes buta buat cari sensitivity yang cocok |

Setelah pemanasan, kamu dapat satu fokus buat match hari itu, diambil dari kesalahanmu barusan.

## Seberapa mirip Valorant

**Sama atau dari data game**
- Skala mouse (0,07° per hitungan mouse dikali sensitivity) dan sudut pandang 103°.
- Fire rate, isi peluru, reload, dan damage dari [valorant-api.com](https://valorant-api.com), versi 13.11.
- Recoil, sebaran peluru, dan kecepatan lari dari [valorant.gs](https://valorant.gs), versi 13.10.

**Perkiraan**
- Kecepatan reaksi bot dan waktu ledak flash.
- Kapan recoil pindah kiri dan kanan, kecuali Vandal, Phantom, dan Spectre.

**Buatan sendiri**
- Arena, bot, bentuk senjata, denah, ikon, dan semua suara. Suaranya dibuat lewat kode, nggak ada file audio atau aset dari Riot.

Trainer ini buat pemanasan. Recoil dan duel yang sebenarnya tetap dilatih di Practice Range dan Deathmatch.

## Struktur kode

HTML, CSS, dan JavaScript biasa. Tanpa framework, tanpa proses build.

```
index.html
styles/            tampilan menu, hasil, dan HUD
src/
  core/            hitungan, penyimpanan, mouse
  audio/           suara yang dibuat lewat kode
  game/            arena, tembakan, dan renderer WebGL
    scene/         model 3D, shader, efek, senjata di tangan
  features/        satu folder per fitur: duel, recoil, training, warmup, ...
  app/             halaman, HUD, dan alur antar layar
tests/             tes logika
```

## Tes

Butuh Node.js 22 atau lebih baru:

```
node --test "tests/*.test.js"
```

## Catatan

Proyek latihan pribadi, nggak terkait dengan Riot Games. VALORANT adalah merek dagang Riot Games, Inc.

Ide latihan stop cepat, pindah target, dan hindari flash terinspirasi dari [ValTrainer](https://github.com/idoraz1/ValTrainer).
