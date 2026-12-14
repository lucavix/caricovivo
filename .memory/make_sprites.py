#!/usr/bin/env python3
"""Trasforma le immagini generate (.memory/gen/*.jpg, sfondo magenta) negli sprite del gioco (assets/sprites/*.png).

Uso: python3 .memory/make_sprites.py

Per ogni sprite: toglie il magenta, rosicchia il bordo per eliminare l'alone, ritaglia, rimpicciolisce e rende
netto il contorno. I fotogrammi di una stessa animazione condividono il ritaglio, così non ballano.
Il personaggio è generato con la tuta verde puro e qui viene ricolorato nei quattro colori dei giocatori.
"""
import colorsys, os
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'gen')
OUT = os.path.join(HERE, '..', 'assets', 'sprites')

# colori dei giocatori (come PLAYER_COLORS in js/config.js) in tinta, saturazione, luminosità
PLAYER_HSV = [(199 / 360, 0.68, 0.97), (36 / 360, 0.70, 1.0), (88 / 360, 0.45, 0.84), (340 / 360, 0.59, 0.94)]


def keyed(path, green=False):
    """Immagine RGBA a piena risoluzione con lo sfondo reso trasparente: magenta, oppure verde puro (green=True)
    per le creature viola che il magenta si mangerebbe."""
    im = Image.open(path).convert('RGB')
    r, g, b = im.split()
    mask = Image.new('L', im.size)
    if green:
        mask.putdata([0 if (pg > 150 and pr < 130 and pb < 130 and pg - max(pr, pb) > 70) else 255
                      for pr, pg, pb in zip(r.getdata(), g.getdata(), b.getdata())])
    else:
        mask.putdata([0 if (pr > 150 and pb > 150 and pg < 120 and min(pr, pb) - pg > 80) else 255
                      for pr, pg, pb in zip(r.getdata(), g.getdata(), b.getdata())])
    mask = mask.filter(ImageFilter.MinFilter(5))       # via l'alone rosa lasciato dal JPEG
    black = Image.new('RGB', im.size)
    im = Image.composite(im, black, mask)               # niente magenta che sbava nel rimpicciolimento
    im.putalpha(mask)
    return im


def shrink(im, box, width):
    im = im.crop(box)
    h = max(1, round(im.height * width / im.width))
    small = im.convert('RGBa').resize((width, h), Image.LANCZOS).convert('RGBA')
    a = small.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    small.putalpha(a)
    return small


def union(boxes):
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def frames(names, out, width, green=False):
    ims = [keyed(os.path.join(SRC, n), green) for n in names]
    box = union([im.getchannel('A').getbbox() for im in ims])
    for i, im in enumerate(ims):
        s = shrink(im, box, width)
        s.save(os.path.join(OUT, f'{out}_{i}.png'))
        print(f'{out}_{i}.png', s.size)


def recolored(name, out, width):
    im = keyed(os.path.join(SRC, name))
    base = shrink(im, im.getchannel('A').getbbox(), width)
    for i, (th, ts, tv) in enumerate(PLAYER_HSV):
        px = []
        for r, g, b, a in base.getdata():
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if a and 70 / 360 < h < 170 / 360 and s > 0.3:
                r, g, b = (round(c * 255) for c in colorsys.hsv_to_rgb(th, s * ts, min(1, v * tv)))
            px.append((r, g, b, a))
        o = Image.new('RGBA', base.size)
        o.putdata(px)
        o.save(os.path.join(OUT, f'{out}_{i}.png'))
        print(f'{out}_{i}.png', o.size)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    frames(['crawler_a.jpg', 'crawler_p1.jpg', 'crawler_p2.jpg'], 'crawler', 76)   # posa neutra + due fasi del passo
    frames(['larva_a.jpg', 'larva_b.jpg'], 'larva', 84)                             # distesa + contratta
    frames(['mantis_a.jpg', 'mantis_b.jpg', 'mantis_c.jpg'], 'mantis', 96)                # due fasi del passo + attacco
    frames(['polpo_a.jpg', 'polpo_b.jpg', 'polpo_c.jpg'], 'polpo', 92, green=True)       # aperto, raccolto, sputo (sfondo verde)
    frames(['ameba_a.jpg', 'ameba_b.jpg'], 'ameba', 128)                               # due forme (serve grande: l'ameba madre la ingrandisce)
    frames(['eyes_a.jpg', 'eyes_b.jpg'], 'eyes', 150, green=True)                      # occhi aperti, alcuni chiusi
    recolored('player.jpg', 'player', 64)
