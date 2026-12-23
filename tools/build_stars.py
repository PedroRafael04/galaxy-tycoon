#!/usr/bin/env python3
"""Gera js/data/stars-catalog.js a partir do HYG Database v4.1 (astronexus, CC BY-SA 4.0).

Uso: python3 tools/build_stars.py [hygdata_v41.csv]
Entram: estrelas com nome próprio (IAU), vizinhas a menos de 20 anos-luz, as mais brilhantes do céu e as 27 da bandeira do Brasil.
"""
import csv, io, json, pathlib, sys, urllib.request

URL = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv'
raw = open(sys.argv[1]) if len(sys.argv) > 1 else io.StringIO(urllib.request.urlopen(URL).read().decode())
rows = list(csv.DictReader(raw))
LY = 3.26156

PT = {'Sirius': 'Sírio', 'Rigel': 'Rígel', 'Aldebaran': 'Aldebarã', 'Spica': 'Espiga', 'Polaris': 'Estrela Polar', 'Arcturus': 'Arturo', 'Capella': 'Capela', 'Procyon': 'Prócion', 'Regulus': 'Régulo', 'Acrux': 'Estrela de Magalhães',
  'Gacrux': 'Rubídea', 'Imai': 'Pálida', 'Ginan': 'Intrometida', 'Mintaka': 'Três Marias, Cinturão de Órion', 'Alnilam': 'Três Marias, Cinturão de Órion', 'Alnitak': 'Três Marias, Cinturão de Órion', 'Rigil Kentaurus': 'Alfa Centauri A, Alpha Centauri A',
  'Toliman': 'Alfa Centauri B, Alpha Centauri B', 'Proxima Centauri': 'Próxima Centauri, Alfa Centauri C', 'Alcyone': 'Plêiades', 'Polaris Australis': 'Sigma Octantis', "Barnard's Star": 'Estrela de Barnard', "Kapteyn's Star": 'Estrela de Kapteyn', "Van Maanen's Star": 'Estrela de Van Maanen',
  "Luyten's Star": 'Estrela de Luyten', 'Helvetios': '51 Pegasi', 'Ran': 'Epsilon Eridani', 'Algol': 'Estrela do Demônio, Beta Persei', 'Mira': 'Omicron Ceti', 'Castor': 'Gêmeos', 'Fomalhaut': 'Fomalhaut A', 'Copernicus': '55 Cancri', 'Naos': 'Zeta Puppis', 'Titawin': 'Upsilon Andromedae', 'La Superba': 'Y Canum Venaticorum, estrela de carbono'}
GL = {'Gl 71': 'Tau Ceti', 'Gl 820A': '61 Cygni A', 'Gl 820B': '61 Cygni B', 'Gl 845': 'Epsilon Indi', 'Gl 65A': 'BL Ceti', 'Gl 65B': 'UV Ceti', 'Gl 54.1': 'YZ Ceti', 'Gl 873': 'EV Lacertae', 'Gl 388': 'AD Leonis', 'Gl 15B': 'Groombridge 34 B',
  'Gl 166B': '40 Eridani B', 'Gl 166C': '40 Eridani C', 'Gl 244B': 'Sirius B', 'Gl 280B': 'Procyon B', 'GJ 1111': 'DX Cancri', 'Gl 83.1': 'TZ Arietis', 'Gl 234B': 'Ross 614 B', 'Gl 412A': 'Lalande 21258', 'Gl 412B': 'WX Ursae Majoris',
  'Gl 473A': 'Wolf 424 A', 'Gl 473B': 'Wolf 424 B', 'Gl 702A': '70 Ophiuchi A', 'Gl 702B': '70 Ophiuchi B', 'Gl 752B': 'VB 10', 'Gl 780': 'Delta Pavonis', 'Gl 860B': 'Kruger 60 B', 'Gl 440': 'LP 145-141', 'Gl 380': 'Groombridge 1618', 'Gl 338A': 'Lalande 18115', 'Gl 34B': 'Eta Cassiopeiae B', 'Gl 664': '36 Ophiuchi C', 'Gl 783A': 'J. Herschel 5173 A', 'Gl 285': 'YZ Canis Minoris', 'GJ 1245A': 'GJ 1245 A', 'GJ 1245B': 'GJ 1245 B'}
FLAG = {'Alp CMi': 'Amazonas', 'Alp Vir': 'Pará', 'Gam Hya': 'Acre', 'Alp Hya': 'Mato Grosso do Sul', 'Alp CMa': 'Mato Grosso', 'Bet CMa': 'Amapá', 'Gam CMa': 'Rondônia', 'Del CMa': 'Roraima', 'Eps CMa': 'Tocantins', 'Alp Car': 'Goiás',
  'Alp1Cru': 'São Paulo', 'Bet Cru': 'Rio de Janeiro', 'Gam Cru': 'Bahia', 'Del Cru': 'Minas Gerais', 'Eps Cru': 'Espírito Santo', 'Sig Oct': 'Distrito Federal', 'Alp TrA': 'Rio Grande do Sul', 'Bet TrA': 'Santa Catarina', 'Gam TrA': 'Paraná',
  'Alp Sco': 'Piauí', 'Bet1Sco': 'Maranhão', 'Eps Sco': 'Ceará', 'Lam Sco': 'Rio Grande do Norte', 'Kap Sco': 'Paraíba', 'Mu 1Sco': 'Pernambuco', 'The Sco': 'Alagoas', 'Iot1Sco': 'Sergipe'}
GREEK = dict(Alp='Alpha', Bet='Beta', Gam='Gamma', Del='Delta', Eps='Epsilon', Zet='Zeta', Eta='Eta', The='Theta', Iot='Iota', Kap='Kappa', Lam='Lambda', Mu='Mu', Nu='Nu', Xi='Xi', Omi='Omicron', Pi='Pi', Rho='Rho', Sig='Sigma', Tau='Tau', Ups='Upsilon', Phi='Phi', Chi='Chi', Psi='Psi', Ome='Omega')
SKIP = {'3C 273', 'Polis', "Campbell's Hydrogen Star", "Babcock's star", 'Sol'}

def bayer(r):
    b = (r['bayer'] or '').split('-')[0]
    return f"{GREEK[b]}{(' ' + r['bayer'].split('-')[1]) if '-' in r['bayer'] else ''} {r['con']}" if b in GREEK else None

out, used, flags = [], set(), set()
for r in rows:
    d, mag = float(r['dist']), float(r['mag'])
    if r['proper'] in SKIP or not 0 < d < 90000: continue
    key = ' '.join(((r['bf'] or '').lstrip('0123456789 ')).split()); state = FLAG.get((r['bf'] or '').lstrip('0123456789').strip()) or FLAG.get(key)
    near = d < 20 / LY and r['gl']
    if not (r['proper'] or near or (mag < 3 and bayer(r)) or state): continue
    name = r['proper'] or GL.get(r['gl']) or bayer(r) or r['gl'].replace('Gl ', 'Gliese ')
    if name in used: name += ' B'
    used.add(name)
    alias = [x for x in (PT.get(r['proper']), bayer(r) if r['proper'] else None, r['gl'].replace('Gl ', 'Gliese ') if r['gl'] and name != r['gl'] else None, f"HIP {r['hip']}" if r['hip'] else None, f"HD {r['hd']}" if r['hd'] else None) if x]
    if state: flags.add(state)
    out.append({k: v for k, v in dict(n=name, a=', '.join(dict.fromkeys(alias)), c=r['con'], ra=round(float(r['ra']) * 15, 5), dec=round(float(r['dec']), 5), ly=round(d * LY, 4 if d < 10 else 2), m=mag, M=round(float(r['absmag']), 2),
        bv=float(r['ci']) if r['ci'] else None, sp=r['spect'].strip() or None, uf=state).items() if v not in (None, '')})
assert len(flags) == 27, sorted(set(FLAG.values()) - flags)
out.sort(key=lambda s: s['ly'])
p = pathlib.Path(__file__).resolve().parent.parent / 'js/data/stars-catalog.js'
p.write_text('''// GERADO por tools/build_stars.py. Não editar à mão.
// Fonte: HYG Database v4.1 (David Nash / astronexus.com), licença CC BY-SA 4.0. Este arquivo mantém a mesma licença.
// n: nome · a: outros nomes · c: constelação · ra, dec: graus J2000 · ly: distância · m, M: magnitudes aparente e absoluta
// bv: índice de cor · sp: classe espectral · uf: estado que representa na bandeira do Brasil
export const STAR_CATALOG = [
''' + ''.join('  ' + json.dumps(s, ensure_ascii=False) + ',\n' for s in out) + '];\n')
print(len(out), 'com nome', sum(1 for r in out if r['ly'] < 20), 'a menos de 20 al')
