"""Periksa kode, hitung angka, lalu buat Excel dan PDF.
python laporan.py angka --kerja <folder>                  -> periksa kode.tsv, tulis angka.json
python laporan.py buat  --kerja <folder> --hasil <folder> -> buat Excel + PDF dari narasi.json"""
import argparse, base64, csv, datetime as dt, html, json, os, re, shutil, subprocess, sys, tempfile
from collections import Counter, OrderedDict
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
CFG = json.loads((SKILL / 'pengaturan.json').read_text('utf8'))
BL = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split()
PERAN = ['Subjek', 'Rilis data', 'Sepintas']
SENT = ['Positif', 'Netral', 'Negatif']
FRAME = ['Solusi/program', 'Masalah', 'Konflik', 'Human interest', 'Informatif']
SELARAS = ['Selaras', 'Parsial', 'Tidak selaras', 'Tidak memuat']
TIER = ['Tier 1', 'Tier 2', 'Tier 3', 'Kanal pemerintah']
NARA = OrderedDict(BPS='Internal BPS', PEM='Pejabat pemerintah', POL='Tokoh politik', APH='TNI/Polri', ORG='Organisasi & tokoh masyarakat', AKD='Akademisi', USA='Pelaku usaha', WRG='Warga & petugas')
KNARA = ['Hanya BPS', 'BPS dan eksternal', 'Hanya eksternal', 'Tidak ada kutipan', 'Tidak terbaca']
PROT = [('Peran BPS', 'Subjek', 'BPS, pejabatnya, atau kegiatannya menjadi pokok berita'), ('Peran BPS', 'Rilis data', 'Pokok berita adalah angka statistik yang dirilis BPS'), ('Peran BPS', 'Sepintas', 'BPS hanya disebut sebagai sumber satu angka atau tamu undangan; dikeluarkan dari hitungan'),
        ('Sentimen', 'Positif', 'Mendukung, memuji, atau menyoroti keberhasilan BPS atau programnya'), ('Sentimen', 'Netral', 'Menyajikan fakta tanpa muatan dukungan atau kritik terhadap BPS, termasuk rilis angka yang baik maupun yang buruk'), ('Sentimen', 'Negatif', 'Mengkritik, menuduh, atau menyoroti kelemahan BPS, datanya, atau petugasnya'),
        ('Framing', 'Solusi/program', 'Fokus pada kebijakan, manfaat, atau pelaksanaan program'), ('Framing', 'Masalah', 'Fokus pada kendala, risiko, atau persoalan'), ('Framing', 'Konflik', 'Menonjolkan pertentangan antarpihak'), ('Framing', 'Human interest', 'Menonjolkan sisi manusia, budaya, atau pengalaman pribadi'), ('Framing', 'Informatif', 'Hanya memaparkan angka atau acara tanpa bingkai lain; tambahan di luar pedoman'),
        ('Keselarasan pesan', 'Selaras', 'Pesan utama tampil utuh: ' + '; '.join(CFG['pesan_utama']) + '. Untuk rilis data: angka dan sumbernya disebut jelas'), ('Keselarasan pesan', 'Parsial', 'Pesan tampil tetapi bercampur keraguan, kendala, atau tafsir lain'), ('Keselarasan pesan', 'Tidak selaras', 'Pesan tertutup oleh sorotan yang bertolak belakang'), ('Keselarasan pesan', 'Tidak memuat', 'Pesan utama tidak dibahas; tambahan di luar pedoman'),
        ('Narasumber', 'Internal', 'Pejabat atau pegawai BPS yang dikutip'), ('Narasumber', 'Eksternal', 'Pihak lain yang dikutip'),
        ('Tier media', 'Tier 1', 'Media berjangkauan nasional, termasuk kanal atau biro Lampung'), ('Tier media', 'Tier 2', 'Media Lampung yang terafiliasi jaringan nasional atau dikenal sebagai surat kabar/televisi daerah'), ('Tier media', 'Tier 3', 'Media daring lokal atau niche lainnya'), ('Tier media', 'Kanal pemerintah', 'Situs pemerintah dan Polri; bukan media massa')]
KOLOM = ['id', 'peran', 'sentimen', 'framing', 'selaras', 'tema', 'wilayah', 'narasumber', 'catatan']

des = lambda v, d=1: f'{v:.{d}f}'.replace('.', ',')
pct = lambda a, b: des(100 * a / b) + '%' if b else '-'
tg = lambda d: f'{int(d[8:])} {BL[int(d[5:7]) - 1][:3]}'
def rentang(a, b):
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    x = f'{a.day}' + (f' {BL[a.month - 1]}' if a.month != b.month or a.year != b.year else '') + (f' {a.year}' if a.year != b.year else '')
    return f'{x}–{b.day} {BL[b.month - 1]} {b.year}'

def muat(W):
    B = json.loads((W / 'berita.json').read_text('utf8')); G = OrderedDict()
    for x in B:
        G.setdefault(x['id'], []).append(x)
    if not (W / 'kode.tsv').exists():
        sys.exit('kode.tsv belum ada.')
    K, salah = {}, []
    for i, r in enumerate(csv.reader((W / 'kode.tsv').open(encoding='utf-8-sig'), delimiter='\t', quoting=csv.QUOTE_NONE), 1):
        if not r or r[0].strip() in ('', 'id') or r[0].startswith('#'):
            continue
        r = [v.strip() for v in r] + [''] * (9 - len(r)); k = dict(zip(KOLOM, r))
        if k['id'] in K:
            salah.append(f'baris {i}: {k["id"]} dikodekan dua kali')
        if k['id'] not in G:
            print(f'Catatan: {k["id"]} tidak ada lagi di data dan diabaikan.'); continue
        wajib = [('peran', PERAN)] + ([] if k['peran'] == 'Sepintas' else [('sentimen', SENT), ('framing', FRAME), ('selaras', SELARAS), ('tema', CFG['tema']), ('wilayah', CFG['wilayah'])])
        salah += [f'baris {i} ({k["id"]}): {n} "{k[n]}" tidak dikenal; pilihan: {", ".join(p)}' for n, p in wajib if k[n] not in p]
        k['na'] = [] if k['narasumber'] in ('', '-') else [v.strip() for v in k['narasumber'].split(',')]
        salah += [f'baris {i}: kode narasumber "{v}" tidak dikenal; pilihan: {", ".join(NARA)}' for v in k['na'] if v not in NARA]
        if k['sentimen'] == 'Negatif' and not k['catatan']:
            salah.append(f'baris {i} ({k["id"]}): berita negatif wajib diberi alasan di kolom catatan')
        K[k['id']] = k
    salah += [f'{i} belum dikodekan: {v[0]["t"][:80]}' for i, v in G.items() if i not in K]
    if salah:
        sys.exit('KODE BELUM BERES:\n' + '\n'.join(salah))
    R, SP = [], []
    for i, v in G.items():
        k = K[i]
        if k['peran'] == 'Sepintas':
            SP += [dict(d=x['d'], t=x['t'], r='BPS hanya disebut sepintas', l=x['l']) for x in v]; continue
        na = k['na']; nk = 'Tidak terbaca' if not any(x['c'] for x in v) else KNARA[1] if 'BPS' in na and len(na) > 1 else KNARA[0] if na == ['BPS'] else KNARA[2] if na else KNARA[3]
        for j, x in enumerate(v):
            R.append({**x, **{n: k[n] for n in KOLOM[1:]}, 'na': [NARA[n] for n in na], 'nk': nk, 'wakil': int(j == 0), 'ns': len(v)})
    R.sort(key=lambda x: (x['d'], x['m'], x['t']))
    if not R:
        sys.exit('Tidak ada berita yang lolos setelah pengodean. Laporkan hasil nihil; jangan membuat laporan kosong.')
    return R, SP, json.loads((W / 'dikeluarkan.json').read_text('utf8')) + SP

def hitung(R, SP, per):
    U = [x for x in R if x['wakil']]; N, NU = len(R), len(U); s = Counter(x['sentimen'] for x in U); a = OrderedDict()
    a['periode'] = rentang(*per[:2]); a['publikasi'] = N; a['naskah'] = NU; a['media'] = len({x['m'] for x in R})
    a['muat_ulang'] = N - NU; a['pct_muat_ulang'] = pct(N - NU, N); a['sepintas'] = len(SP)
    for k in SENT:
        a[k.lower()] = s[k]; a['pct_' + k.lower()] = pct(s[k], NU); a['pub_' + k.lower()] = sum(x['sentimen'] == k for x in R)
    n = 100 * (s['Positif'] - s['Negatif']) / NU; a['net'] = ('+' if n >= 0 else '-') + des(abs(n))
    a['subjek'] = sum(x['peran'] == 'Subjek' for x in U); a['rilis'] = NU - a['subjek']; a['pct_subjek'] = pct(a['subjek'], NU); a['pct_rilis'] = pct(a['rilis'], NU)
    a['kutip_bps'] = sum('Internal BPS' in x['na'] for x in U); a['pct_kutip_bps'] = pct(a['kutip_bps'], NU)
    a['kutip_luar'] = sum(any(n != 'Internal BPS' for n in x['na']) for x in U); a['pct_kutip_luar'] = pct(a['kutip_luar'], NU)
    tabel = OrderedDict()
    for f, d in (('peran', PERAN[:2]), ('tema', CFG['tema']), ('framing', FRAME), ('selaras', SELARAS), ('ti', TIER), ('nk', KNARA), ('wilayah', CFG['wilayah'])):
        tabel[f] = [[k, sum(x[f] == k for x in R), sum(x[f] == k for x in U)] + [sum(x[f] == k and x['sentimen'] == z for x in U) for z in SENT] for k in d]
    tabel['narasumber'] = [[k, sum(k in x['na'] for x in R), sum(k in x['na'] for x in U)] for k in NARA.values()]
    tabel['media'] = [[k, v] for k, v in Counter(x['m'] for x in R).most_common(12)]
    tabel['hari'] = [[d, v] for d, v in Counter(x['d'] for x in R).most_common(7)]
    tabel['naskah_terbanyak'] = [[x['id'], x['d'], x['t'], x['ns']] for x in sorted(U, key=lambda x: -x['ns'])[:8] if x['ns'] > 1]
    return a, tabel

# ---------- Excel ----------
def excel(R, EX, a, nar, per, out):
    from openpyxl import Workbook
    from openpyxl.formatting.rule import CellIsRule
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter as L
    from openpyxl.worksheet.datavalidation import DataValidation
    from openpyxl.worksheet.table import Table, TableStyleInfo
    H, Z, YL, B = PatternFill('solid', fgColor='1F5F99'), PatternFill('solid', fgColor='EAF2FA'), PatternFill('solid', fgColor='FFF8DC'), Border(bottom=Side(style='thin', color='D0D7DE'))
    wb = Workbook()
    def cell(ws, r, c, v, b=False, wrap=True, fmt=None, fill=None, col='000000', link=None, rumus=False):
        k = ws.cell(r, c); k.value = v
        if isinstance(v, str) and not rumus:
            k.data_type = 's'                # judul dari web yang diawali "=" tidak boleh menjadi rumus
        k.font = Font(name='Arial', size=10, bold=b, color='0563C1' if link else col, underline='single' if link else None)
        k.alignment = Alignment(wrap_text=wrap, vertical='top', horizontal='left' if isinstance(v, str) and not rumus else None); k.border = B
        if fmt: k.number_format = fmt
        if fill: k.fill = fill
        if link: k.hyperlink = link
    def head(ws, r, hs):
        for i, h in enumerate(hs, 1):
            cell(ws, r, i, h, b=True, fill=H, col='FFFFFF')
    def beres(ws, w, ulang=None):
        for i, x in enumerate(w, 1):
            ws.column_dimensions[L(i)].width = x
        ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = 9; ws.page_setup.fitToHeight = 0; ws.sheet_properties.pageSetUpPr.fitToPage = True
        if ulang: ws.print_title_rows = ulang
    def judul(ws, t, s):
        ws['A1'] = t; ws['A1'].font = Font(name='Arial', size=14, bold=True, color='1F5F99'); ws['A2'] = s; ws['A2'].font = Font(name='Arial', size=9, italic=True, color='555555'); ws.sheet_view.showGridLines = False
    tgl = lambda d: dt.date.fromisoformat(d) if d else 'Tidak diketahui'
    S = wb.active; S.title = 'Ringkasan'
    RK, DB, IS, VL, PR, DK, MT = [wb.create_sheet(n) for n in ('Rekap', 'Database', 'Isu kritis', 'Validasi koding', 'Protokol koding', 'Dikeluarkan', 'Metodologi')]
    hs = ['No', 'Tanggal', 'Bulan', 'Media', 'Tier media', 'Judul berita', 'Peran BPS', 'Tema', 'Wilayah', 'Sentimen', 'Framing', 'Keselarasan pesan', 'Kelompok narasumber', 'Narasumber dikutip', 'ID naskah', 'Jumlah pemuatan', 'Wakil naskah (1 = unik)', 'Catatan koder', 'Tautan']
    head(DB, 1, hs); n = len(R) + 1
    for i, x in enumerate(R, 1):
        for c, v in enumerate([i, tgl(x['d']), f"{BL[int(x['d'][5:7]) - 1]} {x['d'][:4]}", x['m'], x['ti'], x['t'], x['peran'], x['tema'], x['wilayah'], x['sentimen'], x['framing'], x['selaras'], x['nk'], '; '.join(x['na']) or '-', x['id'], x['ns'], x['wakil'], x['catatan'], x['l']], 1):
            cell(DB, i + 1, c, v, fmt='dd/mm/yyyy' if c == 2 else None, wrap=c in (6, 14, 18), link=v if c == 19 else None)
    t = Table(displayName='Berita', ref=f'A1:S{n}'); t.tableStyleInfo = TableStyleInfo(name='TableStyleLight1', showRowStripes=True); DB.add_table(t); DB.freeze_panes = 'C2'
    for v, c in (('Positif', 'D6E6FA'), ('Netral', 'EDEDED'), ('Negatif', 'F4CCCC')):
        DB.conditional_formatting.add(f'J2:J{n}', CellIsRule(operator='equal', formula=[f'"{v}"'], fill=PatternFill('solid', bgColor=c)))
    beres(DB, [6, 12, 16, 25, 17, 62, 12, 26, 20, 11, 16, 14, 19, 38, 11, 11, 12, 40, 60], '1:1')
    q = lambda c: f'Database!${c}$2:${c}${n}'
    judul(RK, 'Rekapitulasi', 'Dihitung dengan rumus dari sheet Database. Sentimen dihitung per naskah unik.'); r = 4
    def blok(nama, c, keys, liar=False):
        nonlocal r
        cell(RK, r, 1, nama, b=True, wrap=False, col='1F5F99'); r += 1
        head(RK, r, ['Kategori', 'Publikasi', '% publikasi', 'Naskah unik', *SENT, '% positif', '% netral', '% negatif']); r += 1; a0 = r
        for k in keys:
            K = f'"*"&$A{r}&"*"' if liar else f'$A{r}'
            cell(RK, r, 1, k); cell(RK, r, 2, f'=COUNTIFS({q(c)},{K})', rumus=True); cell(RK, r, 3, f'=B{r}/{n - 1}', fmt='0.0%', rumus=True); cell(RK, r, 4, f'=SUM(E{r}:G{r})', rumus=True)
            for j, s in enumerate(SENT):
                cell(RK, r, 5 + j, f'=COUNTIFS({q(c)},{K},{q("J")},"{s}",{q("Q")},1)', rumus=True); cell(RK, r, 8 + j, f'=IF($D{r}=0,"-",{L(5 + j)}{r}/$D{r})', fmt='0.0%', rumus=True)
            r += 1
        if not liar:
            cell(RK, r, 1, 'Jumlah', b=True, fill=Z)
            for j in (2, 4, 5, 6, 7):
                cell(RK, r, j, f'=SUM({L(j)}{a0}:{L(j)}{r - 1})', b=True, fill=Z, rumus=True)
            r += 1
        r += 2
    blok('Per bulan', 'C', list(dict.fromkeys(f"{BL[int(x['d'][5:7]) - 1]} {x['d'][:4]}" for x in R))); blok('Per peran BPS', 'G', PERAN[:2]); blok('Per tema', 'H', CFG['tema'])
    blok('Per tier media (naskah dihitung pada media pemuat pertama)', 'E', TIER); blok('Per framing', 'K', FRAME); blok('Per keselarasan pesan', 'L', SELARAS); blok('Per kelompok narasumber', 'M', KNARA)
    blok('Per kategori narasumber (satu berita dapat mengutip beberapa kategori)', 'N', list(NARA.values()), True); blok('Per wilayah', 'I', CFG['wilayah']); blok('Per media', 'D', [k for k, _ in Counter(x['m'] for x in R).most_common()])
    beres(RK, [44, 12, 12, 12, 10, 10, 10, 11, 11, 11]); RK.freeze_panes = 'B4'
    judul(S, f"Monitoring Media {CFG['instansi']}", f"Periode {a['periode']} • Laporan internal"); head(S, 4, ['Ukuran', 'Nilai', 'Keterangan'])
    U = lambda s: f'=COUNTIFS({q("J")},"{s}",{q("Q")},1)/B6'
    for i, (x, y, z, f) in enumerate([('Jumlah publikasi', f'=COUNTA({q("F")})', 'Setiap tautan berita dihitung satu', '#,##0'), ('Jumlah naskah unik', f'=SUM({q("Q")})', 'Naskah yang sama dihitung satu', '#,##0'), ('Porsi pemuatan ulang', '=(B5-B6)/B5', '', '0.0%'), ('Jumlah media dan kanal', a['media'], '', '#,##0'), ('Naskah positif', U('Positif'), 'Angka utama sentimen', '0.0%'), ('Naskah netral', U('Netral'), '', '0.0%'), ('Naskah negatif', U('Negatif'), '', '0.0%'), ('Net Sentiment', '=B9-B11', 'Pelengkap; tidak diatur dalam pedoman Komdigi', '+0.0%;-0.0%;0.0%')], 5):
        cell(S, i, 1, x, b=True); cell(S, i, 2, y, fmt=f, rumus=True); cell(S, i, 3, z)
    beres(S, [36, 14, 70])
    head(IS, 1, ['Tanggal', 'Media', 'Judul', 'Inti isu', 'Tanggapan yang ditemukan', 'Tautan']); D = {x['id']: x for x in reversed(R)}
    for i, z in enumerate(nar.get('isu_kritis', []), 2):
        x = D[z['id']]
        for c, v in enumerate([tgl(x['d']), x['m'], x['t'], z['inti'], z['tanggapan'], x['l']], 1):
            cell(IS, i, c, v, fmt='dd/mm/yyyy' if c == 1 else None, link=v if c == 6 else None)
    if not nar.get('isu_kritis'):
        cell(IS, 2, 1, 'Tidak ada isu kritis yang ditemukan pada periode ini.', wrap=False)
    beres(IS, [12, 20, 50, 50, 45, 55])
    X = [x for x in R if x['wakil']]; p, z = 9, 8 + len(X)
    judul(VL, 'Validasi koding sentimen', 'Isi hanya kolom kuning. Dua orang menilai terpisah tanpa melihat kode awal; kode awal disembunyikan di kolom I.')
    for i, (l, f, m) in enumerate([('Sudah dinilai dua koder', f'=SUMPRODUCT((F{p}:F{z}<>"")*(G{p}:G{z}<>""))', '0'), ('Kesepakatan antarkoder', f'=IF(B4=0,"-",SUMPRODUCT((F{p}:F{z}<>"")*(F{p}:F{z}=G{p}:G{z}))/B4)', '0.0%'), ('Kesepakatan koder 1 dengan kode awal', f'=IF(COUNTA(F{p}:F{z})=0,"-",SUMPRODUCT((F{p}:F{z}<>"")*(F{p}:F{z}=I{p}:I{z}))/COUNTA(F{p}:F{z}))', '0.0%')], 4):
        cell(VL, i, 1, l, b=True); cell(VL, i, 2, f, fmt=m, rumus=True)
    head(VL, 8, ['ID naskah', 'Tanggal', 'Media', 'Judul berita', 'Tautan', 'Koder 1', 'Koder 2', 'Catatan', 'Kode awal'])
    for i, x in enumerate(X, p):
        for c, v in enumerate([x['id'], tgl(x['d']), x['m'], x['t'], 'Buka berita', None, None, None, x['sentimen']], 1):
            cell(VL, i, c, v, fmt='dd/mm/yyyy' if c == 2 else None, link=x['l'] if c == 5 else None, fill=YL if c in (6, 7, 8) else None)
    dv = DataValidation(type='list', formula1='"Positif,Netral,Negatif"', allow_blank=True); VL.add_data_validation(dv); dv.add(f'F{p}:G{z}'); beres(VL, [38, 12, 24, 66, 14, 12, 12, 30, 12], '8:8'); VL.column_dimensions['I'].hidden = True; VL.freeze_panes = 'A9'
    head(PR, 1, ['Unit analisis', 'Kategori', 'Definisi']); [cell(PR, i, j, y) for i, x in enumerate(PROT, 2) for j, y in enumerate(x, 1)]; beres(PR, [22, 20, 110])
    head(DK, 1, ['No', 'Tanggal', 'Judul', 'Alasan dikeluarkan', 'Tautan'])
    for i, x in enumerate(sorted(EX, key=lambda x: (x['r'], x['d'] or '')), 2):
        for c, v in enumerate([i - 1, tgl(x['d']), x['t'], x['r'], x['l']], 1):
            cell(DK, i, c, v, fmt='dd/mm/yyyy' if c == 2 else None, link=v if c == 5 else None, wrap=c != 5)
    beres(DK, [6, 16, 75, 38, 70], '1:1'); DK.freeze_panes = 'A2'
    head(MT, 1, ['Aspek', 'Penjelasan']); [cell(MT, i, j, y) for i, x in enumerate(metode(a, per), 2) for j, y in enumerate(x, 1)]; beres(MT, [28, 120])
    wb.save(out)

def metode(a, per):
    return [('Rujukan', 'Pedoman Monitoring Media untuk Aktivitas Kehumasan Pemerintah, Kementerian Komunikasi dan Digital, 2025. Peran BPS, framing Informatif, keselarasan Tidak memuat, dan Net Sentiment adalah tambahan di luar pedoman.'),
            ('Kata kunci', '; '.join(CFG['kata_kunci']) + '. Berita yang hanya menyebut BPS kabupaten/kota tidak masuk.'),
            ('Sumber', f'Google News dan pencarian di situs media, dikumpulkan {rentang(per[2], per[2]).split("–")[1]}.'),
            ('Naskah unik', 'Teks dengan kemiripan di atas 50% (rangkaian 4 kata) dianggap satu naskah.'),
            ('Penilaian', 'Peran, sentimen, framing, keselarasan, tema, dan narasumber dinilai dengan bantuan AI dan perlu divalidasi manusia.'),
            ('Tier media', 'Ditetapkan dari jangkauan dan afiliasi, bukan data trafik. Media yang belum dikenal memakai ' + CFG['tier_bawaan'] + '.'),
            ('Keterbatasan', f'Tidak dijamin 100% lengkap: {per[3]} judul kandidat tidak dapat dibuka, sebagian di antaranya mungkin relevan. Situs yang menolak pengambilan otomatis tidak diambil. Media sosial, media cetak, televisi, dan siaran radio tidak dicakup. Jumlah pembaca dan opini publik tidak diukur.')]

def hitung_rumus(out):
    """Hitung rumus dengan Excel dan cocokkan. Mengembalikan nilai Ringkasan, atau None bila Excel tidak ada."""
    ps = f"""$ErrorActionPreference='Stop';$e=New-Object -ComObject Excel.Application;$e.DisplayAlerts=$false
try{{$w=$e.Workbooks.Open('{str(out).replace("'", "''")}');$e.CalculateFull();$w.Save();$g=0
foreach($n in 'Ringkasan','Rekap','Validasi koding'){{$s=$w.Sheets.Item($n);$v=$s.UsedRange.Value2;foreach($x in $v){{if($x -is [int] -and $x -lt -2146826200){{$g++}}}}}}
"galat=$g";$s=$w.Sheets.Item('Ringkasan');5,6,9,10,11|%{{"$($s.Cells.Item($_,2).Value2)"}};$w.Close($false)}}finally{{$e.Quit()}}"""
    if os.name != 'nt':
        return None
    r = subprocess.run(['powershell', '-NoProfile', '-Command', ps], capture_output=True, text=True, timeout=150)
    return r.stdout.split() if r.returncode == 0 and 'galat=' in r.stdout else None

# ---------- PDF ----------
CSS = '''@page{size:A4;margin:16mm 16mm 17mm;@bottom-left{content:"UNIT • Laporan internal";font:italic 7.5pt Arial;color:#6b7280}@bottom-right{content:counter(page) " / " counter(pages);font:7.5pt Arial;color:#6b7280}}
*{box-sizing:border-box}body{font:9.5pt/1.44 Arial,sans-serif;color:#1c2430;margin:0;-webkit-print-color-adjust:exact}.kop{display:flex;gap:18px;align-items:center}.kop img{height:52px}.kop b{font-size:13.5pt;font-style:italic}.kop em{color:#1c7fb8;font-weight:bold;font-size:8.6pt}.kop small{color:#5b6472;font-style:italic}
.bar{height:4px;margin:9px 0 16px;background:linear-gradient(90deg,#2b9bd7 0 33.3%,#6cb33f 33.3% 66.6%,#e68a2e 66.6%)}h1{font-size:16pt;line-height:1.25;margin:0 0 8px}h2{font-size:12.5pt;color:#1b6ea3;margin:20px 0 6px;break-after:avoid}h3{font-size:10pt;margin:12px 0 4px;break-after:avoid}p{margin:0 0 7px}
.kpi{display:grid;grid-template-columns:repeat(6,1fr);border:1px solid #cfd8e3;margin:10px 0 12px}.kpi div{padding:9px 6px;text-align:center;border-right:1px solid #cfd8e3}.kpi div:last-child{border:0}.kpi b{display:block;font-size:14pt;line-height:1.3}.kpi span{font-size:7.8pt;color:#4b5563}
table{width:100%;border-collapse:collapse;font-size:8.4pt;line-height:1.38;margin:5px 0 10px}th{background:#eaf2fa;text-align:left;padding:4px 6px;border-bottom:1px solid #b9cbe0}td{padding:3.4px 6px;border-bottom:1px solid #e3e8ee;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}table.utuh{break-inside:avoid}thead{display:table-header-group}.sm{font-size:7.4pt;line-height:1.32}a{color:#1f4e79;text-decoration:none}ol{margin:0 0 8px;padding-left:18px}li{margin-bottom:3px}
.fig{break-inside:avoid;margin:6px 0 10px}.fig b{font-size:9pt}.fig svg{width:100%;display:block}.ax{font:8.5px Arial;fill:#666}.vl{font:bold 9px Arial;fill:#222}.lb{font:9.5px Arial;fill:#222}.lg{font-size:8pt;color:#444;margin:2px 0}.lg i{display:inline-block;width:9px;height:9px;margin:0 4px 0 8px}.nt{font-size:7.9pt;color:#5b6472}'''
BIRU, MUDA, ORANYE, ABU = '#257de0', '#a8cbf3', '#f47230', '#c4c9d1'
E = html.escape

def tab(h, rows, w=None, cls='utuh'):
    cg = '<colgroup>' + ''.join(f'<col style="width:{x}%">' for x in w) + '</colgroup>' if w else ''
    return f'<table class="{cls}">{cg}<thead><tr>' + ''.join(f'<th>{x}</th>' for x in h) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{x}</td>' for x in r) + '</tr>' for r in rows) + '</tbody></table>'

def grafik_waktu(R, per):
    a, b = dt.date.fromisoformat(per[0]), dt.date.fromisoformat(per[1]); hari = (b - a).days + 1
    if hari <= 45:
        K = [((a + dt.timedelta(i)).isoformat(),) * 2 for i in range(hari)]; lab = lambda k: tg(k[0]); nama = 'per hari'
    elif hari <= 200:
        K = [((a + dt.timedelta(i)).isoformat(), min(a + dt.timedelta(i + 6), b).isoformat()) for i in range(0, hari, 7)]; lab = lambda k: tg(k[0]); nama = 'per minggu'
    else:
        K, y, m = [], a.year, a.month
        while (y, m) <= (b.year, b.month):
            K.append((f'{y}-{m:02d}-01', f'{y}-{m:02d}-31')); y, m = (y + 1, 1) if m == 12 else (y, m + 1)
        lab = lambda k: BL[int(k[0][5:7]) - 1][:3]; nama = 'per bulan'
    D = [([x for x in R if k[0] <= x['d'] <= k[1]], lab(k)) for k in K]; mx = max(len(d) for d, _ in D); W, H, x0 = 680, 180, 30
    lgk = next(v for v in (1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000) if mx / v <= 5); st = (W - x0) / len(D); bw = min(30, st * .68); y = lambda v: H - 22 - v / (mx * 1.05) * (H - 45); o = ''
    for g in range(0, mx + 1, lgk):
        o += f'<line x1="{x0}" x2="{W}" y1="{y(g)}" y2="{y(g)}" stroke="#e6e6e6"/><text x="{x0 - 5}" y="{y(g) + 3}" text-anchor="end" class="ax">{g}</text>'
    for i, (d, l) in enumerate(D):
        u = sum(x['wakil'] for x in d); x = x0 + st * i + (st - bw) / 2
        if u: o += f'<rect x="{x}" y="{y(u)}" width="{bw}" height="{y(0) - y(u)}" fill="{BIRU}"/>'
        if len(d) > u: o += f'<rect x="{x}" y="{y(len(d))}" width="{bw}" height="{max(y(u) - y(len(d)) - 1.5, 1)}" fill="{MUDA}"/>'
        if d: o += f'<text x="{x + bw / 2}" y="{y(len(d)) - 5}" text-anchor="middle" class="vl">{len(d)}</text>'
        if i % (1 + len(D) // 13) == 0: o += f'<text x="{x + bw / 2}" y="{H - 7}" text-anchor="middle" class="ax">{l}</text>'
    return f'<div class="fig"><b>Jumlah publikasi {nama}</b><div class="lg"><i style="background:{BIRU}"></i>Naskah baru <i style="background:{MUDA}"></i>Pemuatan ulang</div><svg viewBox="0 0 {W} {H}">{o}</svg></div>'

def grafik_sentimen(U):
    rows = [('Semua naskah', U)] + [(t, [x for x in U if x['ti'] == t]) for t in TIER]; rows = [r for r in rows if r[1]]; o = ''
    for i, (n, L) in enumerate(rows):
        y, x0, c = i * 26, 140., Counter(x['sentimen'] for x in L); o += f'<text x="132" y="{y + 16}" text-anchor="end" class="lb">{n} ({len(L)})</text>'
        for k, w0, tc in (('Positif', BIRU, '#fff'), ('Netral', ABU, '#222'), ('Negatif', ORANYE, '#222')):
            w = c[k] / len(L) * 420
            if w:
                o += f'<rect x="{x0}" y="{y + 4}" width="{max(w - 1.5, 1)}" height="17" fill="{w0}"/>' + (f'<text x="{x0 + w / 2}" y="{y + 16}" text-anchor="middle" style="font:bold 9px Arial;fill:{tc}">{pct(c[k], len(L))}</text>' if w > 32 else f'<text x="{x0 + w + 3}" y="{y + 16}" class="vl">{pct(c[k], len(L))}</text>' if k == 'Negatif' else '')
            x0 += w
    return f'<div class="fig"><b>Sentimen naskah unik menurut tier media pemuat pertama</b><div class="lg"><i style="background:{BIRU}"></i>Positif <i style="background:{ABU}"></i>Netral <i style="background:{ORANYE}"></i>Negatif</div><svg viewBox="0 0 600 {len(rows) * 26 + 2}">{o}</svg><div class="nt">Angka dalam kurung adalah jumlah naskah. Porsi dari kelompok kecil mudah berubah.</div></div>'

def pdf(R, a, T, nar, per, out, W, EX):
    U = [x for x in R if x['wakil']]; D = {x['id']: x for x in U}; NU = len(U)
    def isi(s):
        """Isi {nama_angka} dari angka.json; galat bila nama tidak dikenal, agar angka tidak pernah diketik tangan."""
        def g(m):
            if m[1] not in a:
                sys.exit(f'narasi.json memakai {{{m[1]}}} yang tidak ada di angka.json')
            return str(a[m[1]])
        return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', E(re.sub(r'\{(\w+)\}', g, s), quote=False))
    def bagian(k):
        v = nar.get('bagian', {}).get(k, []); return ''.join(f'<p>{isi(x)}</p>' for x in ([v] if isinstance(v, str) else v))
    def taut(x):
        return f'<a href="{E(x["l"])}">{E(x["t"])}</a>' if x['l'].startswith('http') else E(x['t'])
    ada = lambda f: [r for r in T[f] if r[1]]
    s5 = lambda f: [[E(r[0]), r[1], r[2], pct(r[2], NU), *r[3:]] for r in ada(f)]; h5 = ['Publikasi', 'Naskah', 'Porsi naskah', *SENT]; w5 = [34, 11, 11, 14, 10, 10, 10]
    logo = base64.b64encode((SKILL / 'assets/logo-bps.png').read_bytes()).decode()
    kpi = [(a['publikasi'], 'Publikasi'), (NU, 'Naskah unik'), (a['media'], 'Media dan kanal'), (a['pct_positif'], 'Positif'), (a['pct_netral'], 'Netral'), (a['pct_negatif'], 'Negatif')]
    isu = nar.get('isu_kritis', []); rek = nar['rekomendasi']; lamp = [[i, tg(x['d']), E(x['m']) + (f' <b>+{x["ns"] - 1}</b>' if x['ns'] > 1 else ''), taut(x), x['peran'], x['sentimen'], E(x['tema']), x['ti'].replace('Kanal pemerintah', 'Kanal pem.')] for i, x in enumerate(U, 1)]
    medt = [[E(k), next(x['ti'] for x in R if x['m'] == k), v, len({x['id'] for x in R if x['m'] == k})] for k, v in T['media']]
    kecil = f'<p class="nt">Jumlah naskah periode ini hanya {NU}, sehingga persentase mudah berubah oleh satu atau dua berita.</p>' if NU < 30 else ''
    H = f'''<!doctype html><html lang="id"><meta charset="utf-8"><title>Laporan Monitoring Media {E(CFG['instansi'])}</title><style>{CSS.replace('UNIT', CFG['unit'])}</style><body>
<div class="kop"><img src="data:image/png;base64,{logo}"><div><b>BADAN PUSAT STATISTIK PROVINSI LAMPUNG</b><br><em>RUWAI DASHBOARD HUMAS TERPADU • MERAWAT FAKTA, MENGAWAL MAKNA</em><br><small>Jl. Basuki Rahmat No. 54, Telukbetung, Bandar Lampung</small></div></div><div class="bar"></div>
<h1>Laporan Monitoring Media {E(CFG['instansi'])}</h1><p>Periode <b>{a['periode']}</b> • {E(CFG['unit'])} • Data dikumpulkan {rentang(per[2], per[2]).split('–')[1]}</p>
<div class="kpi">{''.join(f'<div><b>{x}</b><span>{y}</span></div>' for x, y in kpi)}</div><p class="nt">Sentimen adalah nada berita terhadap BPS, bukan baik-buruknya angka yang dirilis. Berita yang sama dihitung satu kali.</p>{kecil}
<h2>Ringkasan eksekutif</h2><p>{isi(nar['ringkasan'])}</p><ol>{''.join(f'<li><b>{isi(x)}</b> {isi(y)}</li>' for x, y in nar['temuan'])}</ol><p><b>Tindakan utama:</b> {isi(nar['tindakan'])}</p>
<h2>1. Waktu pemberitaan</h2>{grafik_waktu(R, per)}{bagian('waktu')}
<h2>2. Sentimen</h2>{grafik_sentimen(U)}{bagian('sentimen')}<p class="nt">Pelengkap: Net Sentiment (persentase positif dikurangi negatif) {a['net']} poin; tidak diatur dalam pedoman Komdigi.</p>
<h2>3. Peran BPS, tema, dan framing</h2>{tab(['Peran BPS', *h5], s5('peran'), w5)}{tab(['Tema', *h5], s5('tema'), w5)}{tab(['Framing', *h5], s5('framing'), w5)}{tab(['Keselarasan pesan', *h5], s5('selaras'), w5)}{bagian('tema')}
<h2>4. Media</h2>{tab(['Tier', *h5], s5('ti'), w5)}{tab(['Media terbanyak', 'Tier', 'Publikasi', 'Naskah berbeda'], medt, [43, 21, 18, 18])}{'<h3>Naskah yang paling banyak dimuat ulang</h3>' + tab(['Terbit', 'Judul pemuatan pertama', 'Dimuat'], [[tg(d), taut(D[i]), n] for i, d, t, n in T['naskah_terbanyak']], [12, 76, 12]) if T['naskah_terbanyak'] else ''}{bagian('media')}
<h2>5. Narasumber</h2>{tab(['Narasumber yang dikutip', 'Kelompok', 'Naskah', 'Porsi'], [[E(r[0]), 'Internal' if r[0] == 'Internal BPS' else 'Eksternal', r[2], pct(r[2], NU)] for r in ada('narasumber')], [46, 20, 17, 17]) if ada('narasumber') else ''}<p class="nt">Satu naskah dapat mengutip beberapa kategori.</p>{bagian('narasumber')}
<h2>6. Wilayah</h2>{tab(['Wilayah', *h5], s5('wilayah'), w5)}{bagian('wilayah')}
<h2>7. Isu kritis</h2>{'<p>Tabel ini merangkum pemberitaan, bukan fakta yang sudah terbukti. Asas praduga tak bersalah berlaku.</p>' + tab(['Tanggal', 'Media dan judul', 'Inti isu', 'Tanggapan yang ditemukan'], [[tg(D[z['id']]['d']), E(D[z['id']]['m']) + '<br>' + taut(D[z['id']]), isi(z['inti']), isi(z['tanggapan'])] for z in isu], [10, 32, 32, 26], '') if isu else '<p>Tidak ditemukan berita yang mengkritik atau menuduh BPS Provinsi Lampung pada periode ini.</p>'}{bagian('isu')}
<h2>8. Berita pilihan</h2>{tab(['Tanggal', 'Media', 'Judul', 'Alasan dipilih'], [[tg(D[i]['d']), E(D[i]['m']), taut(D[i]), isi(z)] for i, z in nar['berita_pilihan']], [10, 18, 44, 28])}
<h2>9. Kesimpulan</h2><p>{isi(nar['kesimpulan'])}</p><h2>10. Rekomendasi</h2>{tab(['Waktu', 'Tindakan', 'Alasan', 'Ukuran berhasil'], [[f'<b>{isi(r[0])}</b>', *map(isi, r[1:])] for r in rek], [14, 34, 28, 24], '')}<p class="nt">Ukuran berhasil adalah usulan, bukan standar yang sudah ditetapkan.</p>
<h2>11. Metode dan keterbatasan</h2>{tab(['Aspek', 'Penjelasan'], [[E(x), E(y)] for x, y in metode(a, per)], [20, 80], '')}<p>Kandidat yang dikeluarkan: {len(EX)}, termasuk {a['sepintas']} publikasi yang hanya menyebut BPS sepintas. Daftarnya ada di berkas Excel.</p>
<h2>Lampiran. Indeks {NU} naskah unik</h2><p class="nt">Tanda +n berarti dimuat n kali lagi. Judul dapat diklik. Definisi kategori ada di berkas Excel, sheet Protokol koding.</p>{tab(['No', 'Tanggal', 'Media', 'Judul', 'Peran', 'Sentimen', 'Tema', 'Tier'], lamp, [4, 7, 17, 38, 8, 8, 12, 6], 'sm')}</body></html>'''
    h = (W / 'laporan.html').resolve(); h.write_text(H, 'utf8')
    br = next((p for p in (os.path.expandvars(q) for q in (r'%ProgramFiles%\Google\Chrome\Application\chrome.exe', r'%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe', r'%LocalAppData%\Google\Chrome\Application\chrome.exe', r'%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe', r'%ProgramFiles%\Microsoft\Edge\Application\msedge.exe')) if os.path.exists(p)), None) or next((p for p in ('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', *map(shutil.which, ('google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'))) if p and os.path.exists(p)), None)
    if not br:
        sys.exit(f'Chrome atau Edge tidak ditemukan. Laporan tersedia sebagai {h}; cetak ke PDF secara manual.')
    prof = tempfile.mkdtemp()
    try:
        subprocess.run([br, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--user-data-dir=' + prof, '--print-to-pdf=' + str(out), h.as_uri()], check=True, capture_output=True, timeout=100)
    finally:
        shutil.rmtree(prof, ignore_errors=True)

def pratinjau(fp, W):
    """Gambar tiap dua halaman PDF, untuk dilihat sebelum laporan diserahkan."""
    import pypdfium2 as pdfium
    from PIL import Image
    d = W / 'pratinjau'; d.mkdir(exist_ok=True)
    for f in d.glob('hal-*.png'):
        f.unlink()
    doc = pdfium.PdfDocument(str(fp)); G = [doc[i].render(scale=1.35).to_pil() for i in range(len(doc))]; doc.close()
    for i in range(0, len(G), 2):
        k = G[i:i + 2]; im = Image.new('RGB', (sum(g.width for g in k), k[0].height), 'white'); x = 0
        for g in k:
            im.paste(g, (x, 0)); x += g.width
        im.save(d / f'hal-{i + 1:02d}.png')
    return d, len(G)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('perintah', choices=['angka', 'buat']); ap.add_argument('--kerja', required=True); ap.add_argument('--hasil', default='.')
    z = ap.parse_args(); W = Path(z.kerja); per = json.loads((W / 'periode.json').read_text('utf8'))[:3]
    bt = W / 'belum-terbuka.txt'; per.append(sum(bool(b.strip()) for b in bt.read_text('utf8').splitlines()) if bt.exists() else 0)
    R, SP, EX = muat(W); a, T = hitung(R, SP, per)
    (W / 'angka.json').write_text(json.dumps(dict(angka=a, tabel=T), ensure_ascii=False, indent=1), 'utf8')
    if z.perintah == 'angka':
        print('Kode lengkap dan sah.\n' + '\n'.join(f'{{{k}}} = {v}' for k, v in a.items()))
        for f, r in T.items():
            print(f'\n[{f}]\n' + '\n'.join(' | '.join(map(str, x)) for x in r if len(x) < 3 or x[1]))
        return
    nar = json.loads((W / 'narasi.json').read_text('utf8')); ids = {x['id'] for x in R}
    kurang = [k for k in ('ringkasan', 'temuan', 'tindakan', 'berita_pilihan', 'kesimpulan', 'rekomendasi') if not nar.get(k)]
    if kurang:
        sys.exit('narasi.json belum memuat: ' + ', '.join(kurang))
    asing = [i for i in [x['id'] for x in nar.get('isu_kritis', [])] + [x[0] for x in nar['berita_pilihan']] if i not in ids]
    if asing:
        sys.exit('ID di narasi.json tidak ada di data: ' + ', '.join(asing))
    neg = {x['id'] for x in R if x['sentimen'] == 'Negatif'} - {x['id'] for x in nar.get('isu_kritis', [])}
    if neg:
        sys.exit('Berita negatif belum dibahas di isu_kritis: ' + ', '.join(sorted(neg)))
    O = Path(z.hasil).resolve(); O.mkdir(parents=True, exist_ok=True); nm = f"{CFG['instansi']} {per[0]} sd {per[1]}"; fx, fp = O / f'Database Monitoring Media {nm}.xlsx', O / f'Laporan Monitoring Media {nm}.pdf'
    try:
        excel(R, EX, a, nar, per, fx)
    except PermissionError:
        sys.exit(f'Tutup dulu berkas ini di Excel: {fx}')
    pdf(R, a, T, nar, per, fp, W, EX)
    v = hitung_rumus(fx)
    if v is None:
        print('PERINGATAN: Excel tidak tersedia, rumus baru terhitung saat berkas dibuka.')
    else:
        x = [float(k.replace(',', '.')) for k in v[1:]]; m = [a['publikasi'], a['naskah'], *(a[k.lower()] / a['naskah'] for k in SENT)]
        cocok = v[0] == 'galat=0' and all(abs(p - q) < 1e-6 for p, q in zip(x, m))
        print('Excel dan PDF cocok, tanpa galat rumus.' if cocok else f'PERIKSA: Excel {v} tidak sama dengan PDF {m}')
    print(fx); print(fp); d, n = pratinjau(fp, W); print(f'Pratinjau {n} halaman: {d}')

if __name__ == '__main__':
    main()
