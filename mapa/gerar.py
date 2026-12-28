"""
Monta o mapa do escritório no formato do Tiled (JSON) a partir das peças da LimeZu.

Uso:  python3 mapa/gerar.py                      (só gera src/mapa/escritorio.json)
      python3 mapa/gerar.py PASTA_DA_ARTE        (gera também mapa/previa.png)

A PASTA_DA_ARTE é a do .zip "Modern Office" descompactado. A arte não fica no
repositório: a licença não deixa distribuir os arquivos. No site ela vem da
pasta privada "escritorio-arte" do Supabase, só depois do login.

Camadas: chao (piso e frente das paredes), paredes (contorno), moveis e sobre
(o que fica por cima, como monitores e cadeiras atrás das mesas).
"""
import json, sys, os

ARTE = sys.argv[1] if len(sys.argv) > 1 else None
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = 32
CONSTRUTOR = ("Room_Builder_Office_32x32.png", f"{ARTE}/1_Room_Builder_Office/Room_Builder_Office_32x32.png", 1, 16, 14)
MOVEIS = ("Modern_Office_32x32.png", f"{ARTE}/Modern_Office_32x32.png", 1 + 16 * 14, 16, 53)
W, H = 61, 26
camadas = {nome: [0] * (W * H) for nome in ["chao", "paredes", "moveis", "sobre", "frente"]}

def c(col, lin):  # peça do construtor
    return CONSTRUTOR[2] + lin * 16 + col
def m(col, lin):  # peça de móveis
    return MOVEIS[2] + lin * 16 + col

def por(camada, x, y, gid):
    if 0 <= x < W and 0 <= y < H:
        camadas[camada][y * W + x] = gid

def bloco(camada, x, y, col, lin, w, h, fonte=m):
    for dy in range(h):
        for dx in range(w):
            por(camada, x + dx, y + dy, fonte(col + dx, lin + dy))

def sala(x0, y0, w, h, parede, piso, porta):
    """Caixa de paredes: (x0,y0) é o canto de fora; w,h contam as paredes."""
    # piso por dentro (padrão 3x2 que se repete)
    for y in range(y0 + 2, y0 + h - 1):
        for x in range(x0 + 1, x0 + w - 1):
            por("chao", x, y, c(piso[0] + (x - x0 - 1) % 3, piso[1] + (y - y0) % 2))
    # contorno
    por("paredes", x0, y0, c(7, 1)); por("paredes", x0 + w - 1, y0, c(9, 1))
    por("paredes", x0, y0 + h - 1, c(7, 3)); por("paredes", x0 + w - 1, y0 + h - 1, c(9, 3))
    for x in range(x0 + 1, x0 + w - 1):
        por("paredes", x, y0, c(8, 1))
        por("paredes", x, y0 + h - 1, c(8, 3))
    for y in range(y0 + 1, y0 + h - 1):
        por("paredes", x0, y, c(7, 2)); por("paredes", x0 + w - 1, y, c(9, 2))
    # parede de fundo (duas linhas de frente de parede, logo abaixo do contorno)
    for x in range(x0 + 1, x0 + w - 1):
        k = 0 if x == x0 + 1 else 2 if x == x0 + w - 2 else 1
        por("chao", x, y0, c(parede[0] + k, parede[1]))
        por("chao", x, y0 + 1, c(parede[0] + k, parede[1] + 1))
    # porta: abre a parede de baixo
    for x in porta:
        por("paredes", x, y0 + h - 1, 0)
        por("chao", x, y0 + h - 1, c(piso[0], piso[1]))

# ---- sala do CEO: x 0..11, y 0..10
sala(0, 0, 12, 11, parede=(0, 9), piso=(13, 11), porta=[5, 6])
bloco("sobre", 3, 0, 7, 12, 2, 2)        # estante com plantas
bloco("sobre", 9, 0, 15, 2, 1, 2)        # quadro
bloco("moveis", 1, 2, 6, 10, 1, 2)        # planta
bloco("moveis", 10, 2, 6, 12, 1, 2)       # planta
bloco("moveis", 4, 4, 1, 5, 3, 2)         # mesa de madeira 3x2
bloco("moveis", 5, 2, 2, 10, 1, 2)        # cadeira do CEO, atrás da mesa
bloco("sobre", 4, 4, 10, 7, 1, 1)         # monitor (visto de trás)
bloco("sobre", 6, 4, 11, 9, 1, 1)         # telefone
bloco("moveis", 4, 7, 3, 8, 1, 2)         # cadeira visitante
bloco("moveis", 6, 7, 3, 8, 1, 2)         # cadeira visitante
bloco("moveis", 9, 6, 0, 17, 2, 2, )      # sofá
# ---- sala da Direção: x 12..24
sala(12, 0, 13, 11, parede=(0, 5), piso=(13, 5), porta=[17, 18])
bloco("sobre", 15, 0, 9, 10, 2, 2)       # quadro branco
bloco("sobre", 19, 0, 9, 12, 2, 2)       # quadro com gráfico
bloco("moveis", 13, 2, 6, 8, 1, 2)        # planta
bloco("moveis", 23, 2, 6, 10, 1, 2)       # planta
for x in (16, 18, 20):
    bloco("moveis", x, 4, 2, 8, 1, 2)     # cadeiras de cima (as pessoas sentam na frente delas)
bloco("sobre", 15, 5, 10, 28, 3, 2)       # mesa de reunião (2 mesas), na frente de quem senta em cima
bloco("sobre", 18, 5, 10, 28, 3, 2)
for x in (16, 18, 20):
    bloco("frente", x, 7, 3, 8, 1, 2)     # cadeiras de baixo, de costas: cobrem quem senta nelas
# ---- corredores: um entre as duas fileiras de salas, outro embaixo
for y in (11, 12, 24, 25):
    for x in range(W):
        por("chao", x, y, c(10 + x % 3, 7 + y % 2))

# ---- lugares onde os bonecos sentam (camada de objetos "lugares" no Tiled).
# x, y em pixels do canto de cima do boneco (32x64); olha "baixo" ou "cima";
# "sala" é a sala de cerebro_participantes que senta ali.
LUGARES = [("CEO-1", 5 * T, 2 * T + 2, "baixo", "CEO")]
LUGARES += [(f"Direção-{i + 1}", x * T, 3 * T + 10, "baixo", "Direção") for i, x in enumerate((16, 18, 20))]
LUGARES += [(f"Direção-{i + 4}", x * T, 7 * T - 34, "cima", "Direção") for i, x in enumerate((16, 18, 20))]

# ---- as outras salas: até 5 mesas de trabalho cada. Clientes e Incubadora têm duas salas.
# (rótulo da placa, sala do banco, x0, y0, largura, parede, piso, enfeites)
SALAS = [("CEO", "CEO", 0, 0, 12), ("Direção", "Direção", 12, 0, 13)]
NOVAS = [
    ("Financeiro", "Financeiro", 25, 0, 12, (0, 7), (10, 5), "grafico"),
    ("Aquisição", "Aquisição", 37, 0, 12, (0, 11), (13, 7), "quadro"),
    ("Tecnologia", "Tecnologia", 49, 0, 12, (0, 7), (10, 7), "servidor"),
    ("Clientes", "Clientes", 0, 13, 12, (0, 5), (13, 9), "quadro"),
    ("Clientes 2", "Clientes", 12, 13, 13, (0, 5), (13, 9), "estante"),
    ("Incubadora", "Incubadora", 25, 13, 12, (0, 9), (13, 5), "grafico"),
    ("Incubadora 2", "Incubadora", 37, 13, 12, (0, 9), (13, 5), "estante"),
    ("Conteúdo", "Conteúdo", 49, 13, 12, (0, 11), (10, 11), "quadro"),
]
ENFEITES = {"grafico": (9, 12, 2, 2), "quadro": (9, 10, 2, 2), "estante": (7, 12, 2, 2), "servidor": (9, 14, 2, 2)}
for rotulo, banco, x0, y0, w, parede, piso, enfeite in NOVAS:
    sala(x0, y0, w, 11, parede=parede, piso=piso, porta=[x0 + w // 2 - 1, x0 + w // 2])
    col, lin, bw, bh = ENFEITES[enfeite]
    bloco("sobre", x0 + 2, y0, col, lin, bw, bh)             # na parede do fundo
    bloco("sobre", x0 + w - 4, y0, 15, 2, 1, 2)              # quadro pequeno
    bloco("moveis", x0 + 1, y0 + 2, 6, 8, 1, 2)              # planta
    bloco("moveis", x0 + w - 2, y0 + 7, 6, 12, 1, 2)         # planta
    lugares = [(x0 + 2, y0 + 2), (x0 + 5, y0 + 2), (x0 + 8, y0 + 2), (x0 + 3, y0 + 6), (x0 + 7, y0 + 6)]
    for k, (x, y) in enumerate(lugares):
        bloco("moveis", x, y, 0, 8, 1, 2)                    # cadeira de escritório
        bloco("moveis", x, y + 2, 6, 18, 2, 2)               # mesa de trabalho
        bloco("sobre", x, y + 2, 10, 7, 1, 1)                # monitor (visto de trás)
        LUGARES.append((f"{rotulo}-{k + 1}", x * T, y * T + 2, "baixo", banco))
    SALAS.append((rotulo, banco, x0, y0, w))

def conjunto(fonte):
    nome, caminho, primeiro, colunas, linhas = fonte
    return {"firstgid": primeiro, "name": nome.removesuffix(".png"), "image": nome, "imagewidth": colunas * T,
            "imageheight": linhas * T, "tilewidth": T, "tileheight": T, "columns": colunas, "tilecount": colunas * linhas,
            "margin": 0, "spacing": 0}

mapa = {"type": "map", "version": "1.10", "orientation": "orthogonal", "renderorder": "right-down",
        "width": W, "height": H, "tilewidth": T, "tileheight": T, "infinite": False,
        "tilesets": [conjunto(CONSTRUTOR), conjunto(MOVEIS)],
        "layers": [{"type": "tilelayer", "id": i + 1, "name": n, "width": W, "height": H, "x": 0, "y": 0,
                    "opacity": 1, "visible": True, "data": d} for i, (n, d) in enumerate(camadas.items())]
                  + [{"type": "objectgroup", "id": 6, "name": "lugares", "x": 0, "y": 0, "opacity": 1, "visible": True,
                      "draworder": "index",
                      "objects": [{"id": k + 1, "name": nome, "type": "lugar", "x": x, "y": y, "width": T, "height": 2 * T,
                                   "rotation": 0, "visible": True,
                                   "properties": [{"name": "olha", "type": "string", "value": olha},
                                                  {"name": "sala", "type": "string", "value": banco}]}
                                  for k, (nome, x, y, olha, banco) in enumerate(LUGARES)]},
                     {"type": "objectgroup", "id": 7, "name": "salas", "x": 0, "y": 0, "opacity": 1, "visible": True,
                      "draworder": "index",
                      "objects": [{"id": len(LUGARES) + k + 1, "name": rotulo, "type": "sala", "x": x0 * T, "y": y0 * T,
                                   "width": w * T, "height": 11 * T, "rotation": 0, "visible": True,
                                   "properties": [{"name": "sala", "type": "string", "value": banco}]}
                                  for k, (rotulo, banco, x0, y0, w) in enumerate(SALAS)]}],
        "nextlayerid": 8, "nextobjectid": len(LUGARES) + len(SALAS) + 1}
with open(os.path.join(RAIZ, "src/mapa/escritorio.json"), "w") as f:
    json.dump(mapa, f, ensure_ascii=False, separators=(",", ":"))
if not ARTE:
    sys.exit(0)
from PIL import Image

# prévia
folhas = {CONSTRUTOR[2]: Image.open(CONSTRUTOR[1]).convert("RGBA"), MOVEIS[2]: Image.open(MOVEIS[1]).convert("RGBA")}
img = Image.new("RGBA", (W * T, H * T), (34, 40, 49, 255))
BONECOS = os.path.join(RAIZ, "mapa/Bonecos_32x32.png")
bonecos = Image.open(BONECOS).convert("RGBA") if os.path.exists(BONECOS) else None
for nome_camada, d in camadas.items():
    # quem olha para baixo fica atrás de "sobre"; quem olha para cima, atrás de "frente"
    if nome_camada in ("sobre", "frente") and bonecos:
        for k, (nome, x, y, olha, _) in enumerate(LUGARES):
            if (olha == "baixo") != (nome_camada == "sobre"): continue
            col = 0 if olha == "baixo" else 1
            linha = k % (bonecos.height // (2 * T))
            img.alpha_composite(bonecos.crop((col * T, linha * 2 * T, col * T + T, linha * 2 * T + 2 * T)), (x, y))
    for i, gid in enumerate(d):
        if not gid: continue
        base = MOVEIS[2] if gid >= MOVEIS[2] else CONSTRUTOR[2]
        k = gid - base; sx, sy = (k % 16) * T, (k // 16) * T
        img.alpha_composite(folhas[base].crop((sx, sy, sx + T, sy + T)), ((i % W) * T, (i // W) * T))
img.resize((img.width * 2, img.height * 2), Image.NEAREST).save(os.path.join(RAIZ, "mapa/previa.png"))
