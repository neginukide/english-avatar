"""Generate simple PWA icons for Kai-sensei"""
import os

def create_svg_icon(size):
    """Create a simple icon SVG"""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
  <rect width="{size}" height="{size}" rx="{size//5}" fill="#2D1B69"/>
  <circle cx="{size//2}" cy="{size*0.42}" r="{size*0.28}" fill="#FFE0BD"/>
  <path d="M{size*0.25} {size*0.35} Q{size*0.35} {size*0.12} {size*0.5} {size*0.1} Q{size*0.65} {size*0.12} {size*0.75} {size*0.35} Q{size*0.7} {size*0.22} {size*0.5} {size*0.18} Q{size*0.3} {size*0.22} {size*0.25} {size*0.35}Z" fill="#3D2B79"/>
  <circle cx="{size*0.42}" cy="{size*0.42}" r="{size*0.04}" fill="#2D1B69"/>
  <circle cx="{size*0.58}" cy="{size*0.42}" r="{size*0.04}" fill="#2D1B69"/>
  <path d="M{size*0.42} {size*0.52} Q{size*0.5} {size*0.58} {size*0.58} {size*0.52}" stroke="#E8707E" stroke-width="{max(1,size//80)}" fill="none" stroke-linecap="round"/>
  <text x="{size//2}" y="{size*0.82}" text-anchor="middle" font-family="Arial,sans-serif" font-size="{size*0.14}" font-weight="bold" fill="#A78BFA">Kai</text>
</svg>'''

static_dir = os.path.join(os.path.dirname(__file__), 'static')

for sz in [192, 512]:
    svg_path = os.path.join(static_dir, f'icon-{sz}.svg')
    png_path = os.path.join(static_dir, f'icon-{sz}.png')

    # Save SVG version
    with open(svg_path, 'w') as f:
        f.write(create_svg_icon(sz))

    print(f'Created icon-{sz}.svg')

# For PWA, we need PNG. Since we can't easily convert without pillow,
# create a simple 1x1 PNG placeholder and note that proper icons can be added later
# Actually, let's try with cairosvg or pillow if available
try:
    from PIL import Image, ImageDraw, ImageFont

    for sz in [192, 512]:
        img = Image.new('RGBA', (sz, sz), (45, 27, 105, 255))
        draw = ImageDraw.Draw(img)

        # Face circle
        cx, cy, r = sz//2, int(sz*0.42), int(sz*0.28)
        draw.ellipse([cx-r, cy-r, cx+r, cy+r], fill=(255, 224, 189))

        # Eyes
        er = max(3, sz//25)
        draw.ellipse([int(sz*0.42)-er, int(sz*0.42)-er, int(sz*0.42)+er, int(sz*0.42)+er], fill=(45, 27, 105))
        draw.ellipse([int(sz*0.58)-er, int(sz*0.42)-er, int(sz*0.58)+er, int(sz*0.42)+er], fill=(45, 27, 105))

        # Hair
        draw.pieslice([int(sz*0.2), int(sz*0.08), int(sz*0.8), int(sz*0.55)], 180, 360, fill=(61, 43, 121))

        png_path = os.path.join(static_dir, f'icon-{sz}.png')
        img.save(png_path, 'PNG')
        print(f'Created icon-{sz}.png')

except ImportError:
    print('Pillow not installed. Creating minimal PNG placeholders...')
    import struct, zlib

    def create_minimal_png(width, height, r, g, b):
        """Create a minimal single-color PNG"""
        def chunk(chunk_type, data):
            c = chunk_type + data
            return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)

        # IHDR
        ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
        # IDAT - raw image data
        raw = b''
        for y in range(height):
            raw += b'\x00'  # filter none
            for x in range(width):
                raw += bytes([r, g, b])
        idat = zlib.compress(raw)

        return (b'\x89PNG\r\n\x1a\n' +
                chunk(b'IHDR', ihdr) +
                chunk(b'IDAT', idat) +
                chunk(b'IEND', b''))

    for sz in [192, 512]:
        png_data = create_minimal_png(sz, sz, 45, 27, 105)
        png_path = os.path.join(static_dir, f'icon-{sz}.png')
        with open(png_path, 'wb') as f:
            f.write(png_data)
        print(f'Created icon-{sz}.png (placeholder)')

print('Done!')
