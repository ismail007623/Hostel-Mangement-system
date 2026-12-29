from pathlib import Path
from PIL import Image

ASSETS = Path(
    r"C:\Users\Xeven\.cursor\projects\d-saas-product-Taqwa-boys-hostel-hostel-management-system\assets"
)
OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "hero"

pairs = [
    ("Emerald_Glass_Display_Plinth-4-a161f20a-e82e-4b17-a2cb-3f51e9f087bd.png", "plinth.png"),
    ("Emerald_facade_student_hostel_cutaway-6-f60ca375-bf90-4502-83ec-b8598bf5fd14.png", "hostel-building.png"),
    ("Hostel_manager_reviewing_a_tablet-1-250aaa1b-b9f0-4601-a1c1-4b99802c2d33.png", "manager.png"),
    ("Glossy_green_payment_confirmation_icon-5-73432281-cc5c-4be0-9a3b-88665663a109.png", "checkmark-icon.png"),
    ("Ascending_emerald_revenue_bars-2-76ad1633-a491-46de-9ff5-0647dd9c4480.png", "revenue-bars.png"),
    ("Smiling_South_Asian_Student_Headshot-3-09465f78-71d7-4ab9-849e-eeafee8e79bd.png", "resident-headshot.png"),
]

OUT.mkdir(parents=True, exist_ok=True)


def key_black(src: Path, dst: Path, threshold: int = 28, soften: int = 18) -> None:
    im = Image.open(src).convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            m = max(r, g, b)
            if m <= threshold:
                px[x, y] = (r, g, b, 0)
            elif m <= threshold + soften:
                t = (m - threshold) / soften
                px[x, y] = (r, g, b, int(255 * t))
    im.save(dst, optimize=True)


if __name__ == "__main__":
    for src_name, dst_name in pairs:
        key_black(ASSETS / src_name, OUT / dst_name)
        print("wrote", dst_name)