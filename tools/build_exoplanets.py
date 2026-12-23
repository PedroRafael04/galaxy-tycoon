"""Gera js/data/exoplanets.js a partir do Open Exoplanet Catalogue (licença MIT).

Uso: python3 tools/build_exoplanets.py systems.xml have.json
  systems.xml  https://github.com/OpenExoplanetCatalogue/oec_gzip
  have.json    estrelas que o jogo já tem: [{id, name, ly, u:[x,y,z]}], tirado de realStars()
"""
import json, math, re, sys, xml.etree.ElementTree as ET
MJ, RJ = 317.828, 11.209            # massa e raio de Júpiter em Terras
PC = 3.26156
GREEK = dict(alf='Alpha', alpha='Alpha', bet='Beta', beta='Beta', gam='Gamma', gamma='Gamma', eps='Epsilon', tau='Tau', ups='Upsilon', upsilon='Upsilon', iot='Iota', iota='Iota', rho='Rho', mu='Mu', ome='Omega', omi='Omicron', kap='Kappa', xi='Xi', pi='Pi', nu='Nu', eta='Eta', the='Theta', psi='Psi', phi='Phi', zet='Zeta', lam='Lambda', sig='Sigma', del_='Delta', delta='Delta')
FAMOUS = """51 Peg|HD 209458|HD 189733|WASP-12|WASP-76|WASP-121|55 Cancri|Kepler-186|Kepler-22|Kepler-442|Kepler-62|Kepler-90|Kepler-16|HR 8799|beta Pictoris|bet Pic|Beta Pictoris|PSR 1257+12|PSR B1257+12|LHS 1140|GJ 581|GJ 1214|LTT 1445 A|TOI-178|TOI-715|Fomalhaut|47 UMa|KELT-9|TrES-2|WASP-17|Kepler-7|HD 80606|Kepler-452|K2-18|TOI-700|TRAPPIST-1|LHS 3844|HD 219134|Kepler-11|Kepler-1649|LHS 475|LTT 9779|GJ 367|HIP 65426|PDS 70|AB Pic|2M1207|HD 20794|TOI-1452|TOI-849|CoRoT-7|GJ 504|Pollux|Aldebaran|Kepler-10|Kepler-36|K2-141|WASP-107|L 98-59|GJ 436|HAT-P-7|HAT-P-11|GJ 876|Kepler-444|K2-138|GJ 357|Kepler-34|Kepler-35|Kepler-47|TOI-1338|HD 106906|PSR B1620-26|Kepler-51|Kepler-80|Kepler-223|K2-3|K2-72|K2-9|WASP-18|WASP-19|WASP-33|WASP-39|WASP-43|WASP-47|WASP-79|WASP-96|WASP-127|WASP-189|HAT-P-1|HAT-P-12|HAT-P-26|HAT-P-32|HAT-P-67|HD 149026|HD 69830|HD 10180|HD 40307|HD 85512|HD 28185|HD 114762|16 Cygni B|Kepler-4|Kepler-5|Kepler-6|Kepler-8|Kepler-9|Kepler-12|Kepler-13|Kepler-18|Kepler-20|Kepler-37|Kepler-42|Kepler-61|Kepler-68|Kepler-69|Kepler-70|Kepler-78|Kepler-88|Kepler-107|Kepler-138|Kepler-155|Kepler-174|Kepler-296|Kepler-438|Kepler-440|Kepler-443|Kepler-705|Kepler-1229|Kepler-1410|Kepler-1520|Kepler-1540|Kepler-1544|Kepler-1606|Kepler-1625|Kepler-1638|Kepler-1652|Kepler-1658|Kepler-1708|KOI-351|KIC 12557548|TrES-4|TrES-1|XO-3|NGTS-1|NGTS-10|TOI-270|TOI-561|TOI-1266|TOI-1231|TOI-1227|TOI-2109|TOI-519|TOI-3757|AU Mic|pi Mensae|DS Tuc A|V1298 Tau|TYC 9486-927-1|2MASS J2126-8140|CoRoT-1|CoRoT-2|CoRoT-3|CoRoT-9|OGLE-2005-BLG-390L|OGLE-2016-BLG-1195L|MOA-2007-BLG-192L|HD 95086|HD 97048|HD 163296|51 Eridani|kappa Andromedae|GQ Lupi|CT Chamaeleontis|DH Tau|GU Psc|ROSS 458|1RXS J160929.1-210524|HU Aqr|NN Ser|NY Virginis|DP Leo|HW Vir|WD 0806-661|YSES 1|TYC 8998-760-1|K2-137|K2-229|K2-22|K2-266|G 9-40|LP 791-18|LP 890-9|GJ 3470|GJ 1132|GJ 1252|GJ 3929|SPECULOOS-2|Wolf 503|HD 3167|HD 21749|HD 23472|HD 39091|HD 86226|HD 108236|HD 136352|HD 191939|HD 260655|HR 858|HIP 116454|HIP 41378|KELT-1|KELT-11|KELT-20|MASCARA-1|MASCARA-2|MASCARA-4|WASP-1|WASP-4|WASP-14|WASP-31|WASP-52|WASP-69|WASP-80|WASP-103|WASP-148|WASP-166|WASP-193|HATS-3|Qatar-1|iota Draconis|gamma Cephei|epsilon Tauri|70 Vir|upsilon Andromedae|rho Coronae Borealis|HD 114783|HD 37124|HD 82943|HD 12661|HD 38529|HD 73526|HD 128311|HD 45364|HD 60532|HD 202206|mu Arae""".split('|')
"""Sistemas que o catálogo não traz ou traz incompletos; valores da literatura. [estrela, ra, dec, pc, espectro, M, R, T, idade, feh, V, [[nome, M_Terra, R_Terra, P dias, a UA, e, i, ano, método]]]"""
EXTRA = [
 ["Barnard's Star", 269.452, 4.6934, 1.828, 'M4V', .162, .187, 3195, 10, -.39, 9.51, [['Estrela de Barnard d', .263, None, 2.3402, .0188, .04, None, 2025, 'RV'], ['Estrela de Barnard b', .299, None, 3.1542, .0229, .03, None, 2024, 'RV'], ['Estrela de Barnard c', .335, None, 4.1244, .0274, .08, None, 2025, 'RV'], ['Estrela de Barnard e', .193, None, 6.7392, .0381, .04, None, 2025, 'RV']]],
 ['KELT-9', 307.8598, 39.9388, 204, 'A0V', 2.52, 2.36, 10170, .3, -.03, 7.56, [['KELT-9 b', 915, 21.2, 1.4811, .0346, 0, 86.8, 2017, 'transit']]],
 ['WD 1856+534', 284.4157, 53.5090, 24.8, 'DA', .518, .0131, 4710, 10, None, 17.24, [['WD 1856+534 b', 1650, 10.4, 1.4079, .0204, 0, 88.8, 2020, 'transit']]],
 ['HD 110067', 189.8388, 20.0271, 32.2, 'K0V', .798, .788, 5266, 8.1, -.2, 8.43, [['HD 110067 b', 5.69, 2.2, 9.1137, .0793, 0, 89.06, 2023, 'transit'], ['HD 110067 c', 6.3, 2.39, 13.6737, .1039, 0, 89.69, 2023, 'transit'], ['HD 110067 d', 8.52, 2.85, 20.5196, .1362, 0, 89.25, 2023, 'transit'], ['HD 110067 e', 3.9, 1.94, 30.7931, .1785, 0, 89.28, 2023, 'transit'], ['HD 110067 f', 5.04, 2.6, 41.0585, .2163, 0, 89.67, 2023, 'transit'], ['HD 110067 g', 8.4, 2.61, 54.7699, .2621, 0, 89.73, 2023, 'transit']]],
 ['Gliese 12', 3.9572, 13.5553, 12.16, 'M4V', .241, .2617, 3296, 7, -.29, 12.6, [['Gliese 12 b', 3.87, .96, 12.7614, .0668, 0, 89.2, 2024, 'transit']]],
 ['V1400 Centauri', 211.9695, -39.7611, 139, 'K5IVe', .9, .96, 4500, .016, None, 12.3, [['J1407 b', 6000, 12, 4000, 5, .2, None, 2012, 'transit']]],
 ['PSR J1719−1438', 259.79, -14.6336, 1300, 'Pulsar', 1.4, 1.7e-5, 1e5, 12, None, None, [['PSR J1719−1438 b', 380, 4.4, .0907, .0044, .06, None, 2011, 'timing']]],
 ['Teegarden', 43.2537, 16.8812, 3.83, 'M7V', .097, .12, 3034, 8, -.11, 15.1, [['Teegarden b', 1.16, None, 4.9063, .0259, .03, None, 2019, 'RV'], ['Teegarden c', 1.05, None, 11.416, .0455, .04, None, 2019, 'RV'], ['Teegarden d', .82, None, 26.13, .0791, .07, None, 2024, 'RV']]],
 ['WASP-193', 164.3472, -29.9954, 363, 'F9V', 1.1, 1.24, 6076, 4.4, -.06, 12.2, [['WASP-193 b', 44, 16.4, 6.2463, .0676, .06, 88.5, 2023, 'transit']]],
 ['Epsilon Eridani', 53.2327, -9.4583, 3.22, 'K2V', .82, .738, 5020, .6, -.08, 3.73, [['Epsilon Eridani b', 311, None, 2671, 3.53, .06, 89, 2000, 'RV']]],
 ['Beta Pictoris', 86.8212, -51.0665, 19.4, 'A6V', 1.75, 1.8, 8052, .023, .05, 3.86, [['Beta Pictoris c', 2600, 13.5, 1221, 2.68, .32, 88.9, 2019, 'RV'], ['Beta Pictoris b', 3700, 16.4, 8640, 9.93, .1, 89, 2008, 'imaging']]],
]

def f(e, k):
    try: return float(e.findtext(k))
    except (TypeError, ValueError): return None
def deg(s, h):
    p = s.split(); sign = -1 if p[0][0] == '-' else 1; v = abs(float(p[0])) + float(p[1]) / 60 + (float(p[2]) if len(p) > 2 else 0) / 3600
    return sign * v * (15 if h else 1)
def r(x, n=4): return None if x is None else float(f'{x:.{n}g}')
REFUTED = {'Kapteyn b', 'Kapteyn c', 'HD 26965 b', 'Gliese 1151 c'}   # descobertas desmentidas depois
def pretty(n):
    n = 'TrES-2 b' if n == 'TrES-2' else n.replace(' (AB)', '').replace('HD 189733 A', 'HD 189733').replace('EPIC 201912552', 'K2-18').replace('HD 62509', 'Pollux').replace('PSR 1257+12', 'PSR B1257+12')
    n = re.sub(r'^GJ ', 'Gliese ', re.sub(r'^Gl ', 'Gliese ', n)); w = n.split()
    if w[0].lower() in GREEK: w[0] = GREEK[w[0].lower()]
    con = dict(Cnc='Cancri', Peg='Pegasi', UMa='Ursae Majoris', Vir='Virginis', And='Andromedae', Pic='Pictoris', Eri='Eridani', Cet='Ceti', Mic='Microscopii', Dra='Draconis', Cep='Cephei', Ara='Arae', Men='Mensae', Lib='Librae', Aqr='Aquarii', Leo='Leonis', Ser='Serpentis', Ari='Arietis', Tau='Tauri')
    return ' '.join(con.get(x, x) if i and w[0] not in ('HU', 'NN', 'DP', 'HW', 'HN', 'V1298', 'DH') else x for i, x in enumerate(w))

have = json.load(open(sys.argv[2])); out, used = [], set()
def match(u, ly, name):
    best = None
    for h in have:
        if h['ly'] <= 0: continue
        c = sum(a * b for a, b in zip(u, h['u'])); ang = math.degrees(math.acos(max(-1, min(1, c))))
        if ang < .12 and abs(h['ly'] / ly - 1) < .35 and (best is None or ang < best[0]): best = (ang, h['id'])
    return best and best[1]
def unit(ra, dec): a, d = math.radians(ra), math.radians(dec); return [math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d)]

def push(name, alias, ra, dec, pc, sp, M, R, T, age, feh, V, planets, force=None):
    ly = pc * PC; host = force or match(unit(ra, dec), ly, name)
    row = dict(n=name, p=planets)
    if host: row['s'] = host
    else: row.update(ra=round(ra, 4), dec=round(dec, 4), ly=r(ly), sp=sp, M=r(M, 3), R=r(R, 3), T=T and round(T), age=r(age, 3), feh=r(feh, 2), m=r(V))
    if alias and not host: row['al'] = alias
    out.append({k: v for k, v in row.items() if v is not None})

done = {'eps Eridani', 'epsilon Eridani', 'Epsilon Eridani'}
for name, ra, dec, pc, sp, M, R, T, age, feh, V, ps in EXTRA:
    push(name, None, ra, dec, pc, sp, M, R, T, age, feh, V, ps, {'Epsilon Eridani': 'ran', 'Teegarden': 'teegarden', "Barnard's Star": 'barnardsstar'}.get(name)); done.add(name)
root = ET.parse(sys.argv[1]).getroot()
for s in root:
    names = [n.text for n in s.iter('name')]; pc = f(s, 'distance')
    if not pc or not s.findtext('rightascension') or any(d in names for d in done) or any("Teegarden" in n or 'Barnard' in n or n.lower() in ('beta pictoris', 'bet pic', 'beta pic') for n in names): continue
    ra, dec = deg(s.findtext('rightascension'), 1), deg(s.findtext('declination'), 0)
    hosts = [(st, st.findall('planet'), None) for st in s.iter('star')] + [(b.find('star'), b.findall('planet'), b) for b in s.iter('binary') if b.find('star') is not None]
    for st, ps, pair in hosts:
        ps = [p for p in ps if (p.findtext('list') or '') in ('Confirmed planets', '')]
        if not ps: continue
        planets, temperate = [], False
        for p in ps:
            m, rad, P, a, T = f(p, 'mass'), f(p, 'radius'), f(p, 'period'), f(p, 'semimajoraxis'), f(p, 'temperature')
            Ms = f(st, 'mass') or .8
            if a is None and P: a = (Ms * (P / 365.25) ** 2) ** (1 / 3)
            if a is None: a = f(p, 'separation')
            if a is None or (m is None and rad is None): continue
            if P is None: P = 365.25 * (a ** 3 / Ms) ** .5
            nm = pretty(p.findtext('name')); inc = f(p, 'inclination')
            if T and 190 < T < 300 and (rad or 9) < .2: temperate = True
            if nm in REFUTED: continue
            if nm == 'TOI-451 d': rad = 4.07 / RJ     # erro de digitação no catálogo
            planets.append([nm, r(m * MJ, 3) if m else None, r(rad * RJ, 3) if rad else None, r(P, 6), r(a), r(f(p, 'eccentricity') or 0, 2), r(inc) if inc else None, int(float(p.findtext('discoveryyear') or 0)) or None, {'transit': 'transit', 'RV': 'RV', 'imaging': 'imaging', 'microlensing': 'microlensing', 'timing': 'timing', 'astrometry': 'astrometry'}.get(p.findtext('discoverymethod'))])
        if not planets: continue
        # o catálogo repete planetas sob dois nomes: fica um por órbita
        seen, uniq = [], []
        for p in sorted(planets, key=lambda p: p[4]):
            if any(abs(p[3] / q - 1) < .01 for q in seen): continue
            seen.append(p[3]); uniq.append(p)
        if not (len(uniq) >= 4 or pc < 15 or any(n in FAMOUS for n in names) or (temperate and pc < 700) or (len(uniq) == 3 and pc < 220)): continue
        if 'TOI-700' in names: uniq.append(['TOI-700 e', None, .953, 27.8098, .134, .06, 89.6, 2023, 'transit']); uniq.sort(key=lambda p: p[4])
        name = st.findtext('name') or s.findtext('name'); 
        if pair is not None: name = s.findtext('name')
        nn = pretty(name); alias = ', '.join(dict.fromkeys(pretty(n.text) for n in st.findall('name')[1:4] if n.text and not n.text.startswith(('Gaia', 'TYC', '2MASS', 'EPIC')) and pretty(n.text) != nn)) or None
        force = 'proximacentauri' if 'Proxima' in name or 'Proxima Centauri' in [n.text for n in st.findall('name')] else 'toliman' if name.endswith('Centauri B') else 'rigilkentaurus' if name.endswith('Centauri A') else None
        push(nn, alias, ra, dec, pc, st.findtext('spectraltype'), f(st, 'mass'), f(st, 'radius'), f(st, 'temperature'), f(st, 'age'), f(st, 'metallicity'), f(st, 'magV') or f(s, 'magV'), uniq, force)
merged = {}
for o in out:                       # dois registros para a mesma estrela do jogo viram um
    k = o.get('s') or o['n']
    if k in merged: merged[k]['p'] += [p for p in o['p'] if all(abs(p[3] / q[3] - 1) > .01 for q in merged[k]['p'])]
    else: merged[k] = o
out = sorted(merged.values(), key=lambda o: o.get('ly', 0))
with open('js/data/exoplanets.js', 'w') as w:
    w.write('// Gerado por tools/build_exoplanets.py a partir do Open Exoplanet Catalogue (licença MIT) e da literatura. Não edite à mão.\n'
            '// Sistema: n nome, s estrela que o jogo já tinha, ou ra, dec, ly, sp, M, R, T, age, feh, m para uma estrela nova.\n'
            '// Planeta: [nome, massa (Terras), raio (Terras), período (dias), semieixo (UA), excentricidade, inclinação, ano, método]\nexport const EXOPLANETS = [\n')
    for o in out: w.write('  ' + json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('null', '') .replace('"n":', 'n:').replace('"p":', 'p:').replace('"s":', 's:') + ',\n')
    w.write('];\n')
print(len(out), 'sistemas', sum(len(o['p']) for o in out), 'planetas', sum('s' in o for o in out), 'em estrelas já existentes')
