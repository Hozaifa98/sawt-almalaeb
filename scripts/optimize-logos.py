from PIL import Image
import glob, os

def shrink(pattern, size):
    before = after = 0
    for f in glob.glob(pattern):
        before += os.path.getsize(f)
        im = Image.open(f).convert('RGBA')
        im.thumbnail((size, size), Image.LANCZOS)
        im.save(f, optimize=True)
        after += os.path.getsize(f)
    print(pattern, round(before / 1024), 'KB ->', round(after / 1024), 'KB')

shrink('/downloads/football-app/docs/assets/logos/*.png', 96)
shrink('/downloads/football-app/docs/assets/leagues/*.png', 96)
