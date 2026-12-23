"""Gera a tabela de luas de js/data/solar-moons.js. Raio, GM e albedo vêm do JPL (satellites.json, do projeto devstronomy);
órbitas, formas e aparência foram curadas à mão a partir das tabelas do JPL e da literatura.

Uso: python3 tools/build_solar_system.py satellites.json
"""
import json, sys
G = 6.6743e-20
S = {(x['planetId'], x['name']): x for x in json.load(open(sys.argv[1]))}
# planeta, nome JPL, id, nome em português, semieixo (km), período (dias, negativo = retrógrado), excentricidade, inclinação ao equador do planeta, aparência, forma [a,b,c] em km
T = """3|Moon|lua|Lua|384400|27.3217|.0549|5.14|moon|
4|Phobos|fobos|Fobos|9376|.3189|.0151|1.1|phobos|13.0,11.4,9.1
4|Deimos|deimos|Deimos|23463|1.2624|.0002|1.8|deimos|7.8,6.0,5.1
5|Metis|metis|Métis|128000|.2948|.0002|.06|redrock|30,20,17
5|Adrastea|adrasteia|Adrasteia|129000|.2983|.0015|.03|redrock|10,8,7
5|Amalthea|amalteia|Amalteia|181400|.4982|.0032|.37|redrock|125,73,64
5|Thebe|tebe|Tebe|221900|.6745|.0175|1.08|redrock|58,49,42
5|Io|io|Io|421800|1.7691|.0041|.05|io|
5|Europa|europa|Europa|671100|3.5512|.0094|.47|europa|
5|Ganymede|ganimedes|Ganimedes|1070400|7.1546|.0013|.2|ganymede|
5|Callisto|calisto|Calisto|1882700|16.689|.0074|.19|callisto|
5|Leda|leda|Leda|11165000|240.9|.16|27.5|captured|
5|Himalia|himalia|Himalia|11461000|250.6|.16|27.5|captured|103,75,70
5|Lysithea|lisiteia|Lisiteia|11717000|259.2|.11|28.3|captured|
5|Elara|elara|Elara|11741000|259.6|.22|26.6|captured|
5|Ananke|ananke|Ananke|21276000|-629.8|.24|148.9|captured|
5|Carme|carme|Carme|23404000|-734.2|.25|164.9|captured|
5|Pasiphae|pasife|Pasífae|23624000|-743.6|.41|151.4|captured|
5|Sinope|sinope|Sinope|23939000|-758.9|.25|158.1|captured|
6|Pan|pan|Pã|133600|.575|0|0|raviolo|17.2,15.4,10.4
6|Atlas|atlas|Atlas|137700|.6017|.0012|0|raviolo|20.5,17.8,9.4
6|Prometheus|prometeu|Prometeu|139400|.613|.0022|0|icerock|68,40,30
6|Pandora|pandora|Pandora|141700|.6285|.0042|.05|icerock|52,41,32
6|Epimetheus|epimeteu|Epimeteu|151400|.6942|.0098|.35|icerock|65,57,53
6|Janus|jano|Jano|151500|.6945|.0068|.16|icerock|101,93,76
6|Mimas|mimas|Mimas|185540|.942|.0196|1.57|mimas|
6|Enceladus|encelado|Encélado|238040|1.3702|.0047|.01|enceladus|
6|Tethys|tetis|Tétis|294670|1.8878|.0001|1.09|tethys|
6|Telesto|telesto|Telesto|294670|1.8878|.0002|1.18|icerock|16,12,10
6|Calypso|calipso|Calipso|294670|1.8878|.0005|1.5|icerock|15,11.5,7
6|Dione|dione|Dione|377420|2.7369|.0022|.03|dione|
6|Helene|helene|Helene|377420|2.7369|.0071|.21|icerock|22,19,13
6|Rhea|reia|Reia|527070|4.5182|.001|.35|rhea|
6|Titan|tita|Titã|1221870|15.945|.0288|.33|titan|
6|Hyperion|hiperion|Hipérion|1500880|21.2766|.0274|.43|sponge|180,133,103
6|Iapetus|japeto|Jápeto|3560840|79.33|.0283|15.47|iapetus|
6|Kiviuq|kiviuq|Kiviuq|11294800|449.1|.28|46.8|captured|
6|Phoebe|febe|Febe|12947780|-550.3|.1635|175.2|phoebe|
6|Paaliaq|paaliaq|Paaliaq|15024300|686.9|.38|46.2|captured|
6|Albiorix|albiorix|Albiorix|16266700|783.5|.48|34.2|captured|
6|Siarnaq|siarnaq|Siarnaq|17776600|896|.29|45.8|captured|
6|Ymir|ymir|Ymir|22957100|-1315|.34|173.1|captured|
7|Cordelia|cordelia|Cordélia|49770|.335|.0003|.08|darkrock|25,18,18
7|Ophelia|ofelia|Ofélia|53790|.3764|.0099|.1|darkrock|27,19,19
7|Bianca|bianca|Bianca|59170|.4346|.0009|.19|darkrock|32,23,23
7|Cressida|cressida|Créssida|61780|.4636|.0004|.01|darkrock|46,37,37
7|Desdemona|desdemona|Desdêmona|62680|.4736|.0001|.11|darkrock|45,27,27
7|Juliet|julieta|Julieta|64350|.4931|.0007|.07|darkrock|75,37,37
7|Portia|portia|Pórcia|66090|.5132|.0001|.06|darkrock|78,63,63
7|Rosalind|rosalinda|Rosalinda|69940|.5585|.0001|.28|darkrock|
7|Belinda|belinda|Belinda|75260|.6235|.0001|.03|darkrock|64,32,32
7|Puck|puck|Puck|86010|.7618|.0001|.32|darkrock|
7|Miranda|miranda|Miranda|129390|1.4135|.0013|4.34|miranda|
7|Ariel|ariel|Ariel|191020|2.5204|.0012|.26|ariel|
7|Umbriel|umbriel|Umbriel|266300|4.1442|.0039|.13|umbriel|
7|Titania|titania|Titânia|435910|8.7059|.0011|.34|titania|
7|Oberon|oberon|Oberon|583520|13.4632|.0014|.07|oberon|
7|Caliban|caliban|Caliban|7231000|-579.7|.18|140.9|captured|
7|Sycorax|sycorax|Sicorax|12179000|-1288.3|.52|159.4|captured|
7|Prospero|prospero|Próspero|16256000|-1978.3|.44|152|captured|
7|Setebos|setebos|Setebos|17418000|-2225.2|.59|158.2|captured|
8|Naiad|naiade|Náiade|48227|.2944|.0004|4.75|darkrock|48,30,26
8|Thalassa|talassa|Talassa|50075|.3115|.0002|.21|darkrock|54,50,26
8|Despina|despina|Despina|52526|.3347|.0002|.06|darkrock|90,74,64
8|Galatea|galateia|Galateia|61953|.4287|0|.06|darkrock|102,92,72
8|Larissa|larissa|Larissa|73548|.5547|.0014|.2|darkrock|108,102,84
8|Proteus|proteu|Proteu|117647|1.1223|.0005|.08|darkrock|218,208,201
8|Triton|tritao|Tritão|354759|-5.8769|0|156.9|triton|
8|Nereid|nereida|Nereida|5513800|360.13|.7507|32.6|captured|
8|Neso|neso|Neso|49285000|-9740.7|.57|136.4|captured|
9|Charon|caronte|Caronte|19591|6.3872|.0002|0|charon|
9|Styx|estige|Estige|42656|20.1616|.0058|.8|icerock|8,4.5,4
9|Nix|nix|Nix|48694|24.8546|.002|.13|icerock|25,17.5,16.5
9|Kerberos|cerbero|Cérbero|57783|32.1676|.0033|.39|bilobe|9.5,5,4.5
9|Hydra|hidra|Hidra|64738|38.2018|.0059|.24|icerock|25,18,16"""
P = {3: 'terra', 4: 'marte', 5: 'jupiter', 6: 'saturno', 7: 'urano', 8: 'netuno', 9: 'plutao'}
with open('js/data/solar-moons.js', 'w') as w:
    w.write('// Gerado por tools/build_solar_system.py. Não edite à mão.\n// [planeta, id, nome, raio médio (km), massa (kg), albedo, semieixo (km), período (dias; negativo = retrógrado), excentricidade, inclinação ao equador do planeta, aparência, semieixos da forma (km)]\nexport const SOLAR_MOONS = [\n')
    n = 0
    for l in T.split('\n'):
        p, en, i, nm, a, per, e, inc, look, ax = l.split('|'); s = S[(int(p), en)]; kg = float(f"{s['gm'] / G:.4g}") if s['gm'] else 0
        if not kg: kg = float(f"{4.18879e9 * s['radius'] ** 3 * 1200:.3g}")
        row = [P[int(p)], i, nm, s['radius'], kg, s['albedo'] or .06, float(a), float(per), float(e), float(inc), look] + ([[float(x) for x in ax.split(',')]] if ax else [])
        w.write('  ' + json.dumps(row, ensure_ascii=False).replace(', ', ',') + ',\n'); n += 1
    w.write('];\n')
print(n)
