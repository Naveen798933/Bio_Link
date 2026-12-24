"""Generate 1200x630 social share images into public/og/.

Usage:  pip install pillow fonttools brotli && python3 scripts/make_og_images.py
Creates public/og/default.jpg and public/og/day-<N>.jpg for every published day.
The build (lessonPages.ts) uses day-<N>.jpg when it exists, otherwise default.jpg.
"""
import io, json, os
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'og')
W, H = 1200, 630
NAVY, YELLOW, BLUE, WHITE, MUTED = (8, 15, 32), (255, 212, 59), (56, 189, 248), (255, 255, 255), (170, 186, 210)


def font(name, size, weight):
    f = TTFont(os.path.join(ROOT, 'src', 'fonts', name + '.woff2'))
    f.flavor = None
    buf = io.BytesIO(); f.save(buf); buf.seek(0)
    ft = ImageFont.truetype(buf, size)
    ft.set_variation_by_axes([weight])
    return ft


def wrap(draw, text, ft, width):
    lines, line = [], ''
    for word in text.split():
        trial = (line + ' ' + word).strip()
        if draw.textlength(trial, font=ft) <= width:
            line = trial
        else:
            lines.append(line); line = word
    lines.append(line)
    return lines


def base():
    img = Image.new('RGB', (W, H), NAVY)
    glow = Image.new('RGB', (W, H), NAVY)
    g = ImageDraw.Draw(glow)
    g.ellipse((780, -260, 1460, 420), fill=(20, 60, 110))
    g.ellipse((-300, 380, 420, 980), fill=(70, 60, 20))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(140)), 0.9)
    d = ImageDraw.Draw(img)
    d.rectangle((0, H - 10, W, H), fill=YELLOW)
    d.rectangle((0, H - 10, W // 2, H), fill=BLUE)
    logo = Image.open(os.path.join(ROOT, 'public', 'logo', 'brand-320.webp')).convert('RGBA').resize((96, 96))
    mask = Image.new('L', (96, 96), 0); ImageDraw.Draw(mask).ellipse((0, 0, 95, 95), fill=255)
    img.paste(logo, (72, 64), mask)
    d.text((188, 76), 'Python Mama', font=font('space-grotesk', 40, 700), fill=WHITE)
    d.text((188, 124), '100 Days of Python · in Telugu', font=font('plus-jakarta-sans', 24, 600), fill=MUTED)
    return img, d


def day_card(n):
    img, d = base()
    d.text((72, 214), 'DAY %02d' % n['day'], font=font('jetbrains-mono', 44, 800), fill=YELLOW)
    title_font = font('space-grotesk', 76, 700)
    lines = wrap(d, n['title'], title_font, W - 144)[:2]
    y = 278
    for ln in lines:
        d.text((72, y), ln, font=title_font, fill=WHITE); y += 88
    sub = font('plus-jakarta-sans', 28, 500)
    desc = wrap(d, n['description'], sub, W - 144)[: 1 if len(lines) > 1 else 2]
    if len(wrap(d, n['description'], sub, W - 144)) > len(desc):
        desc[-1] = desc[-1].rstrip('.,') + '…'
    y += 18
    for ln in desc:
        d.text((72, y), ln, font=sub, fill=MUTED); y += 40
    d.text((72, 556), 'Free notes · PDF · Quiz  —  python-mama.vercel.app', font=font('plus-jakarta-sans', 24, 600), fill=BLUE)
    return img


def default_card():
    img, d = base()
    big = font('space-grotesk', 84, 700)
    d.text((72, 232), 'Learn Python', font=big, fill=WHITE)
    d.text((72, 330), 'in Telugu.', font=big, fill=YELLOW)
    d.text((72, 452), 'Free Tenglish notes, daily quizzes & a browser code editor.', font=font('plus-jakarta-sans', 30, 500), fill=MUTED)
    d.text((72, 556), 'python-mama.vercel.app', font=font('plus-jakarta-sans', 26, 700), fill=BLUE)
    return img


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    default_card().save(os.path.join(OUT, 'default.jpg'), quality=88, optimize=True, progressive=True)
    notes = json.load(open(os.path.join(ROOT, 'src', 'data', 'notes.json'), encoding='utf-8'))
    for n in notes:
        if n.get('isPublic') and n.get('status') == 'published':
            day_card(n).save(os.path.join(OUT, 'day-%d.jpg' % n['day']), quality=88, optimize=True, progressive=True)
    print('og images written to', OUT)
