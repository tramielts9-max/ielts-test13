import os
import sys
import re
import json
import html
import hashlib
import zipfile
import io
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
OUT_ROOT = os.path.join(PROJECT_ROOT, "assets", "docs")
MEDIA_DIR = os.path.join(OUT_ROOT, "media")
CONTENT_DIR = os.path.join(OUT_ROOT, "content")
MANIFEST_PATH = os.path.join(OUT_ROOT, "manifest.json")

os.makedirs(MEDIA_DIR, exist_ok=True)
os.makedirs(CONTENT_DIR, exist_ok=True)

SKILLS = [
    ("1", "writing_t1", "IELTS Writing Task 1"),
    ("2", "writing_t2", "IELTS Writing Task 2"),
    ("3", "reading", "IELTS Reading"),
    ("4", "listening", "IELTS Listening"),
    ("5", "speaking", "IELTS Speaking"),
    ("6", "grammar", "Ngữ Pháp (Grammar)"),
    ("7", "vocab", "Từ Vựng (Vocab)"),
    ("8", "pre_reading", "Pre-Reading"),
    ("9", "pre_listening", "Pre-Listening"),
    ("10", "pre_writing_t1", "Pre-Writing Task 1"),
    ("11", "pre_writing_t2", "Pre-Writing Task 2"),
    ("12", "pre_speaking", "Pre-Speaking"),
]

NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "v": "urn:schemas-microsoft-com:vml",
}

HIGHLIGHT_MAP = {
    "yellow": "#FEF08A",
    "green": "#BBF7D0",
    "cyan": "#A5F3FC",
    "magenta": "#F5D0FE",
    "blue": "#BFDBFE",
    "red": "#FECACA",
    "darkYellow": "#FDE047",
    "lightGray": "#E2E8F0",
    "darkGray": "#CBD5E1",
}

saved_media_cache = {}

def slugify(text):
    text = text.lower()
    replacements = {
        "àáạảãâầấậẩẫăằắặẳẵ": "a",
        "èéẹẻẽêềếệểễ": "e",
        "ìíịỉĩ": "i",
        "òóọỏõôồốộổỗơờớợởỡ": "o",
        "ùúụủũưừứựửữ": "u",
        "ỳýỵỷỹ": "y",
        "đ": "d",
    }
    for chars, rep in replacements.items():
        for c in chars:
            text = text.replace(c, rep)
    text = re.sub(r"[^a-z0-9]+", "_", text).strip("_")
    return text[:42] or "doc"

def save_and_optimize_image(raw_bytes, orig_ext):
    digest = hashlib.sha256(raw_bytes).hexdigest()[:14]
    if digest in saved_media_cache:
        return saved_media_cache[digest]

    if HAS_PIL:
        out_name = f"img_{digest}.webp"
        out_path = os.path.join(MEDIA_DIR, out_name)
        if not os.path.exists(out_path):
            try:
                im = Image.open(io.BytesIO(raw_bytes))
                max_w = 1400
                if im.width > max_w:
                    ratio = max_w / float(im.width)
                    im = im.resize((max_w, max(1, int(im.height * ratio))), Image.Resampling.LANCZOS)
                if im.mode not in ("RGB", "RGBA"):
                    im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
                im.save(out_path, format="WEBP", quality=86, method=5)
                rel = f"assets/docs/media/{out_name}"
                saved_media_cache[digest] = rel
                return rel
            except Exception:
                pass
        else:
            rel = f"assets/docs/media/{out_name}"
            saved_media_cache[digest] = rel
            return rel

    ext = (orig_ext or ".png").lstrip(".")
    out_name = f"img_{digest}.{ext}"
    out_path = os.path.join(MEDIA_DIR, out_name)
    if not os.path.exists(out_path):
        with open(out_path, "wb") as f:
            f.write(raw_bytes)
    rel = f"assets/docs/media/{out_name}"
    saved_media_cache[digest] = rel
    return rel

def tag_name(el):
    return el.tag.split("}")[-1] if "}" in el.tag else el.tag

def w_attr(el, name):
    return el.attrib.get(f"{{{NS['w']}}}{name}")

def r_attr(el, name):
    return el.attrib.get(f"{{{NS['r']}}}{name}")

def render_run(run_el, rels, zf, image_counter):
    parts = []
    rPr = run_el.find("w:rPr", NS)
    styles = []
    is_bold = is_italic = is_underline = is_strike = False

    if rPr is not None:
        b = rPr.find("w:b", NS)
        if b is not None and w_attr(b, "val") not in ("0", "false"):
            is_bold = True
        it = rPr.find("w:i", NS)
        if it is not None and w_attr(it, "val") not in ("0", "false"):
            is_italic = True
        u = rPr.find("w:u", NS)
        if u is not None and w_attr(u, "val") not in ("none", "0", "false"):
            is_underline = True
        st = rPr.find("w:strike", NS)
        if st is not None and w_attr(st, "val") not in ("0", "false"):
            is_strike = True
        col = rPr.find("w:color", NS)
        if col is not None:
            cval = (w_attr(col, "val") or "").strip()
            if cval and cval.lower() not in ("auto", "000000", "111111", "222222"):
                styles.append(f"color:#{cval}")
        hl = rPr.find("w:highlight", NS)
        if hl is not None:
            hval = w_attr(hl, "val")
            if hval in HIGHLIGHT_MAP:
                styles.append(f"background:{HIGHLIGHT_MAP[hval]};padding:0 3px;border-radius:4px")
        shd = rPr.find("w:shd", NS)
        if shd is not None and hl is None:
            fill = (w_attr(shd, "fill") or "").strip()
            if fill and fill.lower() not in ("auto", "ffffff", "none"):
                styles.append(f"background:#{fill};padding:0 3px;border-radius:4px")

    text_chunks = []
    for child in run_el:
        t = tag_name(child)
        if t == "t" and child.text:
            text_chunks.append(html.escape(child.text))
        elif t == "tab":
            text_chunks.append("&emsp;")
        elif t == "br":
            text_chunks.append("<br>")
        elif t in ("drawing", "pict"):
            for blip in child.findall(".//a:blip", NS):
                rid = r_attr(blip, "embed") or r_attr(blip, "link")
                if rid and rid in rels:
                    target = rels[rid]
                    zpath = target if target.startswith("word/") else f"word/{target.lstrip('/')}"
                    if zpath in zf.namelist():
                        rel_img = save_and_optimize_image(zf.read(zpath), os.path.splitext(zpath)[1])
                        image_counter[0] += 1
                        parts.append(f'<figure class="doc-figure"><img src="{rel_img}" alt="Hình minh họa bài giảng" loading="lazy"></figure>')
            for vimg in child.findall(".//v:imagedata", NS):
                rid = r_attr(vimg, "id")
                if rid and rid in rels:
                    target = rels[rid]
                    zpath = target if target.startswith("word/") else f"word/{target.lstrip('/')}"
                    if zpath in zf.namelist():
                        rel_img = save_and_optimize_image(zf.read(zpath), os.path.splitext(zpath)[1])
                        image_counter[0] += 1
                        parts.append(f'<figure class="doc-figure"><img src="{rel_img}" alt="Hình minh họa bài giảng" loading="lazy"></figure>')

    text_html = "".join(text_chunks)
    if text_html:
        if is_bold: text_html = f"<strong>{text_html}</strong>"
        if is_italic: text_html = f"<em>{text_html}</em>"
        if is_underline: text_html = f"<u>{text_html}</u>"
        if is_strike: text_html = f"<s>{text_html}</s>"
        if styles: text_html = f'<span style="{";".join(styles)}">{text_html}</span>'
        parts.insert(0, text_html)

    return "".join(parts)

def render_paragraph(p_el, rels, zf, image_counter):
    pPr = p_el.find("w:pPr", NS)
    style_id = ""
    is_list = False
    list_level = 0
    align = ""
    bg_fill = ""

    if pPr is not None:
        ps = pPr.find("w:pStyle", NS)
        if ps is not None:
            style_id = (w_attr(ps, "val") or "").lower()
        numPr = pPr.find("w:numPr", NS)
        if numPr is not None:
            is_list = True
            ilvl = numPr.find("w:ilvl", NS)
            if ilvl is not None:
                list_level = int(w_attr(ilvl, "val") or "0")
        jc = pPr.find("w:jc", NS)
        if jc is not None:
            jval = (w_attr(jc, "val") or "").lower()
            if jval in ("center", "right", "justify"):
                align = jval
        shd = pPr.find("w:shd", NS)
        if shd is not None:
            fill = (w_attr(shd, "fill") or "").strip()
            if fill and fill.lower() not in ("auto", "ffffff", "none"):
                bg_fill = f"#{fill}"

    inner_parts = []
    for child in p_el:
        t = tag_name(child)
        if t == "r":
            inner_parts.append(render_run(child, rels, zf, image_counter))
        elif t == "hyperlink":
            rid = r_attr(child, "id")
            href = rels.get(rid, "") if rid else ""
            link_inner = "".join(render_run(r, rels, zf, image_counter) for r in child.findall("w:r", NS))
            if href and link_inner:
                inner_parts.append(f'<a href="{html.escape(href)}" target="_blank" rel="noopener">{link_inner}</a>')
            elif link_inner:
                inner_parts.append(link_inner)

    inner = "".join(inner_parts).strip()
    if not inner:
        return "", False

    if inner.startswith("<figure") and inner.endswith("</figure>") and "<strong" not in inner and "<span" not in inner:
        return inner, False

    p_styles = []
    if align: p_styles.append(f"text-align:{align}")
    if bg_fill: p_styles.append(f"background:{bg_fill};padding:8px 12px;border-radius:8px")
    if is_list and list_level > 0: p_styles.append(f"margin-left:{list_level * 18}px")
    style_attr = f' style="{";".join(p_styles)}"' if p_styles else ""

    if is_list: return f"<li{style_attr}>{inner}</li>", True
    if style_id in ("title", "heading1", "1"): return f"<h2{style_attr}>{inner}</h2>", False
    if style_id in ("heading2", "2", "subtitle"): return f"<h3{style_attr}>{inner}</h3>", False
    if style_id in ("heading3", "3", "heading4"): return f"<h4{style_attr}>{inner}</h4>", False
    return f"<p{style_attr}>{inner}</p>", False

def render_table(tbl_el, rels, zf, image_counter):
    rows_html = []
    for tr in tbl_el.findall("w:tr", NS):
        cells_html = []
        for tc in tr.findall("w:tc", NS):
            tcPr = tc.find("w:tcPr", NS)
            colspan_attr = ""
            cell_styles = []
            if tcPr is not None:
                gs = tcPr.find("w:gridSpan", NS)
                if gs is not None:
                    span = int(w_attr(gs, "val") or "1")
                    if span > 1: colspan_attr = f' colspan="{span}"'
                shd = tcPr.find("w:shd", NS)
                if shd is not None:
                    fill = (w_attr(shd, "fill") or "").strip()
                    if fill and fill.lower() not in ("auto", "ffffff", "none"):
                        cell_styles.append(f"background:#{fill}")
            style_attr = f' style="{";".join(cell_styles)}"' if cell_styles else ""

            cell_inner = []
            in_ul = False
            for child in tc:
                if tag_name(child) == "p":
                    h, is_li = render_paragraph(child, rels, zf, image_counter)
                    if not h: continue
                    if is_li and not in_ul:
                        cell_inner.append("<ul>"); in_ul = True
                    elif not is_li and in_ul:
                        cell_inner.append("</ul>"); in_ul = False
                    cell_inner.append(h)
            if in_ul: cell_inner.append("</ul>")
            cells_html.append(f"<td{colspan_attr}{style_attr}>{''.join(cell_inner)}</td>")
        if cells_html:
            rows_html.append(f"<tr>{''.join(cells_html)}</tr>")
    if not rows_html:
        return ""
    return f'<div class="doc-table-wrap"><table class="doc-table"><tbody>{"".join(rows_html)}</tbody></table></div>'

def convert_docx(docx_path):
    image_counter = [0]
    with zipfile.ZipFile(docx_path, "r") as zf:
        rels = {}
        if "word/_rels/document.xml.rels" in zf.namelist():
            rels_root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
            for rel in rels_root:
                rid = rel.attrib.get("Id")
                target = rel.attrib.get("Target")
                if rid and target:
                    rels[rid] = target

        doc_root = ET.fromstring(zf.read("word/document.xml"))
        body = doc_root.find("w:body", NS)
        blocks = []
        in_ul = False

        for child in body:
            t = tag_name(child)
            if t == "p":
                h, is_li = render_paragraph(child, rels, zf, image_counter)
                if not h: continue
                if is_li and not in_ul:
                    blocks.append("<ul>"); in_ul = True
                elif not is_li and in_ul:
                    blocks.append("</ul>"); in_ul = False
                blocks.append(h)
            elif t == "tbl":
                if in_ul:
                    blocks.append("</ul>"); in_ul = False
                tbl_h = render_table(child, rels, zf, image_counter)
                if tbl_h: blocks.append(tbl_h)
        if in_ul: blocks.append("</ul>")

    html_out = "\n".join(blocks)
    plain = re.sub(r"<[^>]+>", " ", html_out)
    words = [w for w in plain.split() if w]
    return html_out, image_counter[0], len(words)

def infer_category_from_name(base_name):
    cleaned = re.sub(r"\b(giảng|giang|doc|tài liệu|tai lieu|task\s*[12]|bài|bai)\b", "", base_name, flags=re.IGNORECASE)
    cleaned = re.sub(r"[_-]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return (cleaned[:36] or base_name[:36]).upper()

def main():
    print("============================================================")
    print("  TRAM IELTS - CONG CU NAP HANG LOAT TAI LIEU (.DOCX)")
    print("  Giu 100% hinh anh, bang bieu & dinh dang | 0 token AI")
    print("============================================================\n")

    raw_folder = input("1. Dan hoac keo-tha thu muc chua cac file .docx vao day roi nhan Enter:\n> ").strip().strip('"').strip("'")
    if not raw_folder or not os.path.isdir(raw_folder):
        print(f"\n[LOI] Khong tim thay thu muc: {raw_folder}")
        return

    docx_files = sorted([
        f for f in os.listdir(raw_folder)
        if f.lower().endswith(".docx") and not f.startswith("~$")
    ])
    if not docx_files:
        print("\n[LOI] Thu muc nay khong co file .docx nao!")
        return

    print(f"\nTim thay {len(docx_files)} file .docx trong thu muc.")
    print("\n2. Chon phan he ky nang cho nhom tai lieu nay:")
    for num, key, label in SKILLS:
        print(f"   [{num:>2}] {label} ({key})")

    skill_choice = input("\nNhap so thu tu ky nang (VD: 3 cho Reading): ").strip()
    matched = [s for s in SKILLS if s[0] == skill_choice or s[1] == skill_choice]
    if not matched:
        print("\n[LOI] Lua chon ky nang khong hop le!")
        return
    skill_key = matched[0][1]
    skill_label = matched[0][2]

    custom_cat = input("\n3. Ten Dang bai chung (de trong = tu dong lay theo ten tung file): ").strip()

    # Doc manifest hien tai (giu nguyen toan bo tai lieu cu!)
    manifest = []
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
            manifest = json.load(f)

    existing_by_id = {d["id"]: i for i, d in enumerate(manifest)}
    next_order = max([int(d.get("order", 0) or 0) for d in manifest if d.get("skillKey") == skill_key] + [0]) + 1
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    added = 0
    updated = 0
    total_imgs = 0

    print(f"\nDang chuyen doi {len(docx_files)} file cho [{skill_label}]...\n")
    for fname in docx_files:
        full_path = os.path.join(raw_folder, fname)
        base_name = os.path.splitext(fname)[0].strip()
        doc_id = f"doc_{skill_key}_{slugify(base_name)}"

        try:
            html_body, img_count, wc = convert_docx(full_path)
            content_rel = f"assets/docs/content/{doc_id}.html"
            content_abs = os.path.join(CONTENT_DIR, f"{doc_id}.html")
            with open(content_abs, "w", encoding="utf-8") as f:
                f.write(html_body)

            cat_name = custom_cat.upper() if custom_cat else infer_category_from_name(base_name)
            keywords = list(dict.fromkeys([
                cat_name.lower(),
                base_name.lower()
            ]))

            entry = {
                "id": doc_id,
                "skillKey": skill_key,
                "category": cat_name,
                "title": base_name,
                "order": manifest[existing_by_id[doc_id]]["order"] if doc_id in existing_by_id else next_order,
                "summary": f"Tài liệu bài giảng {skill_label} - {cat_name}.",
                "matchKeywords": keywords,
                "contentUrl": content_rel,
                "imageCount": img_count,
                "wordCount": wc,
                "isPublished": True,
                "sourceType": "static",
                "updatedAt": now_iso
            }

            if doc_id in existing_by_id:
                manifest[existing_by_id[doc_id]] = entry
                updated += 1
                tag = "CAP NHAT"
            else:
                manifest.append(entry)
                existing_by_id[doc_id] = len(manifest) - 1
                next_order += 1
                added += 1
                tag = "THEM MOI"

            total_imgs += img_count
            print(f"  [OK - {tag}] {fname}  ({wc} tu, {img_count} anh)")
        except Exception as e:
            print(f"  [LOI] {fname}: {e}")

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print("\n============================================================")
    print(f"HOAN TAT! Them moi: {added} | Cap nhat: {updated} | Tong anh: {total_imgs}")
    print(f"Tong so tai lieu trong kho (manifest.json): {len(manifest)} bai")
    print("Buoc cuoi: Chay deploy.bat de day len GitHub Pages cho hoc sinh!")
    print("============================================================")

if __name__ == "__main__":
    main()
