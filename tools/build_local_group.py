#!/usr/bin/env python3
"""Gera js/data/local-group.js a partir do Local Volume Database (Pace 2025, CC0).

Uso: python3 tools/build_local_group.py [pasta com os CSVs]   (requer: pip install astropy)
Sem a pasta, os CSVs são baixados do GitHub. Rode só para atualizar o catálogo: o jogo lê o arquivo gerado.
"""
import csv, io, json, math, pathlib, sys, urllib.request
from astropy.coordinates import SkyCoord, get_constellation
import astropy.units as u

BASE = 'https://raw.githubusercontent.com/apace7/local_volume_database/main/data/'
LY = 3.26156
def table(name):
    if len(sys.argv) > 1: return list(csv.DictReader(open(pathlib.Path(sys.argv[1]) / name)))
    return list(csv.DictReader(io.StringIO(urllib.request.urlopen(BASE + name).read().decode())))

num = lambda r, k: float(r[k]) if r.get(k) not in (None, '', 'nan') else None
first = lambda *v: next((x for x in v if x is not None), None)
sig = lambda x, n=4: None if x is None else float(f'{x:.{n}g}')

# Nome exibido e apelidos de busca, quando diferem do banco original.
NAMES = {'lmc': ('Grande Nuvem de Magalhães', 'LMC, Large Magellanic Cloud'), 'smc': ('Pequena Nuvem de Magalhães', 'SMC, NGC 292, Small Magellanic Cloud'),
  'm_032': ('M32', 'NGC 221, Messier 32'), 'ngc_0205': ('M110', 'NGC 205, Messier 110'), 'ngc_0147': ('NGC 147', 'Caldwell 17'), 'ngc_0185': ('NGC 185', 'Caldwell 18'),
  'ngc_6822': ('NGC 6822', 'Galáxia de Barnard, Caldwell 57'), 'ic_0010': ('IC 10', 'galáxia starburst'), 'ic_1613': ('IC 1613', 'Caldwell 51'), 'wlm': ('WLM', 'Wolf-Lundmark-Melotte, DDO 221'),
  'sagittarius_1': ('Anã Elíptica de Sagitário', 'Sagittarius I, Sgr dSph, Sagitário'), 'aquarius_1': ('Anã de Aquário', 'Aquarius I, DDO 210'), 'pegasus_dirr': ('Anã Irregular de Pégaso', 'Pegasus dIrr, DDO 216'),
  'sagittarius_dirr': ('Anã Irregular de Sagitário', 'Sagittarius dIrr, SagDIG'), 'phoenix_1': ('Anã da Fênix', 'Phoenix I'), 'tucana_1': ('Anã do Tucano', 'Tucana I'), 'cetus_1': ('Anã da Baleia', 'Cetus I'),
  'leo_a': ('Leo A', 'Leo III, DDO 69'), 'ugc_04879': ('UGC 4879', 'VV 124'), 'draco_1': ('Anã do Dragão', 'Draco I'), 'ursa_minor_1': ('Anã da Ursa Menor', 'Ursa Minor I'), 'sculptor_1': ('Anã do Escultor', 'Sculptor I'),
  'fornax_1': ('Anã da Fornalha', 'Fornax I, Fornax dSph'), 'carina_1': ('Anã de Carina', 'Carina I, Quilha'), 'sextans_1': ('Anã do Sextante', 'Sextans I'), 'andromeda_07': ('Andromeda VII', 'Anã de Cassiopeia'),
  'andromeda_06': ('Andromeda VI', 'Anã de Pégaso'), 'lgs_3': ('LGS 3', 'Anã de Peixes, Pisces I'), 'cassiopeia_3': ('Cassiopeia III', 'Andromeda XXXII'), 'lacerta_1': ('Lacerta I', 'Andromeda XXXI'), 'perseus_1': ('Perseus I', 'Andromeda XXXIII')}
IRR = {'ic_1613', 'leo_a', 'ngc_6822', 'pegasus_dirr', 'sagittarius_dirr', 'wlm', 'ugc_04879', 'aquarius_1', 'ic_0010', 'leo_t', 'phoenix_1', 'ngc_3109', 'sextans_a', 'sextans_b', 'leo_p', 'antlia_1', 'antlia'}
ELL = {'m_032', 'ngc_0205', 'ngc_0147', 'ngc_0185'}
PERIPHERY = {'ngc_3109', 'sextans_a', 'sextans_b', 'leo_p', 'antlia', 'antlia_1'}
SKIP = {'lmc', 'smc'}  # curadas à mão em famous.js, com aparência própria

rows, seen = [], set()
def add(r, group):
    if r['key'] in seen or r['key'] in SKIP or r['confirmed_real'] != '1': return
    d, mv, rh = num(r, 'distance'), num(r, 'M_V'), num(r, 'rhalf_physical')
    if not d or not rh or mv is None: return
    seen.add(r['key'])
    k, ra, dec = r['key'], num(r, 'ra'), num(r, 'dec')
    name, alias = NAMES.get(k, (r['name'].replace('Bootes', 'Boötes'), ''))
    hi, ms = num(r, 'mass_HI'), num(r, 'mass_stellar')
    cls = 'dIrr' if k in IRR else 'dE' if k in ELL else 'UFD' if mv > -7.7 else 'dSph'
    if mv == 0: mv = None
    far = num(r, 'distance_lg') or 0
    rows.append({k2: v for k2, v in dict(id=k.replace('_', ''), name=name, alias=alias or None, g=group, cls=cls,
        con=get_constellation(SkyCoord(ra * u.deg, dec * u.deg), short_name=True), ra=round(ra, 5), dec=round(dec, 5), kpc=sig(d), mv=mv, rh=sig(rh),
        e=num(r, 'ellipticity'), pa=num(r, 'position_angle'), ms=ms, hi=hi, sigma=num(r, 'vlos_sigma'), feh=first(num(r, 'metallicity_spectroscopic'), num(r, 'metallicity_photometric'), num(r, 'metallicity_isochrone')),
        doubt=1 if r['confirmed_galaxy'] != '1' else None, edge=1 if far > 1060 else None).items() if v is not None})

for r in table('dwarf_mw.csv'): add(r, 'mw')
for r in table('dwarf_m31.csv'): add(r, 'm31')
for r in table('dwarf_local_field.csv'):
    if (num(r, 'distance_lg') or 9e9) < 1400 and r['key'] != 'agc_268071': add(r, 'lg')
for r in table('dwarf_all.csv'):
    if r['key'] in PERIPHERY: add(r, 'lg')
order = {'mw': 0, 'm31': 1, 'lg': 2}
rows.sort(key=lambda r: (order[r['g']], r['kpc']))
out = pathlib.Path(__file__).resolve().parent.parent / 'js/data/local-group.js'
out.write_text('''// GERADO por tools/build_local_group.py. Não editar à mão.
// Fonte: Local Volume Database (Pace 2025, Open Journal of Astrophysics 8, 142; domínio público CC0).
// kpc: distância · mv: magnitude absoluta V · rh: raio de meia-luz (pc) · e: elipticidade · pa: ângulo de posição
// ms, hi: log10 da massa estelar e de hidrogênio neutro (sóis) · sigma: dispersão (km/s) · feh: metalicidade [Fe/H]
// doubt: pode ser aglomerado estelar · edge: na periferia do Grupo Local
export const LOCAL_GROUP = [
''' + ''.join('  ' + json.dumps(r, ensure_ascii=False) + ',\n' for r in rows) + '];\n')
print(len(rows), {g: sum(r['g'] == g for r in rows) for g in order})
