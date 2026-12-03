"""Optional local PDF audit: pip install pymupdf; python scripts/inspect_pdf.py file.pdf [render-dir]."""
import json
import pathlib
import sys
import pymupdf

doc = pymupdf.open(sys.argv[1])
result = {"pages": len(doc), "page_sizes_points": [], "fonts": [], "persian_search_hits": 0}
for i, page in enumerate(doc):
    result["page_sizes_points"].append([round(page.rect.width, 2), round(page.rect.height, 2)])
    result["persian_search_hits"] += len(page.search_for("پرسش"))
    for font in page.get_fonts(full=True):
        _, extension, _, data = doc.extract_font(font[0])
        result["fonts"].append({"page": i + 1, "name": font[3], "pdf_type": font[2], "extension": extension, "embedded_bytes": len(data)})
    if len(sys.argv) > 2:
        destination = pathlib.Path(sys.argv[2])
        destination.mkdir(parents=True, exist_ok=True)
        page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5)).save(destination / f"page-{i+1}.png")
print(json.dumps(result, ensure_ascii=False, indent=2))
