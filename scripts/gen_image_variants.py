#!/usr/bin/env python
"""
Generador de variantes de imágenes para srcset.

Crea copias redimensionadas con sufijos -320w y -640w (configurable) para
cada imagen encontrada en el directorio de entrada (por defecto: static/uploads/).

Uso:
  .venv\Scripts\python.exe scripts\gen_image_variants.py \
      --input-dir static/uploads \
      --widths 320 640 \
      --quality 82

Requisitos:
  - Pillow

Notas:
  - Mantiene la proporción de la imagen.
  - Corrige orientación EXIF.
  - Omite generar variantes si ya existen o si la imagen original es más pequeña
    que el ancho solicitado.
  - Formatos soportados: JPEG/JPG, PNG, WEBP.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from typing import Iterable, List

from PIL import Image, ImageOps

SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
# Ignorar archivos que ya son variantes tipo nombre-320w.jpg
VARIANT_SUFFIX_RE = re.compile(r"-\d+w\.[a-zA-Z0-9]+$")


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Generar variantes de imágenes -{w}w para srcset")
    p.add_argument("--input-dir", default="static/uploads", help="Directorio base de búsqueda")
    p.add_argument(
        "--widths",
        nargs="+",
        type=int,
        default=[320, 640],
        help="Lista de anchos a generar (px)",
    )
    p.add_argument("--quality", type=int, default=82, help="Calidad de salida (JPEG/WebP)")
    p.add_argument("--overwrite", action="store_true", help="Re-generar aunque existan archivos")
    return p.parse_args()


def find_images(root: Path) -> Iterable[Path]:
    for p in root.rglob("*"):
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS:
            # Saltar archivos que ya parecen ser variantes -{w}w.ext
            if VARIANT_SUFFIX_RE.search(p.name):
                continue
            yield p


def build_variant_path(src: Path, width: int) -> Path:
    return src.with_name(f"{src.stem}-{width}w{src.suffix}")


def save_variant(img: Image.Image, dest: Path, quality: int) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    ext = dest.suffix.lower()

    if ext in {".jpg", ".jpeg"}:
        img.save(dest, format="JPEG", quality=quality, optimize=True, progressive=True)
    elif ext == ".png":
        # Para PNG preferimos conversión con compresión; si es RGBA se mantiene
        img.save(dest, format="PNG", optimize=True)
    elif ext == ".webp":
        img.save(dest, format="WEBP", quality=quality, method=6)
    else:
        # Fallback básico
        img.save(dest)


def process_image(path: Path, widths: List[int], quality: int, overwrite: bool) -> None:
    try:
        with Image.open(path) as im:
            # Corregir orientación por EXIF
            im = ImageOps.exif_transpose(im)
            orig_w, orig_h = im.size

            for w in sorted(set(widths)):
                variant = build_variant_path(path, w)
                if variant.exists() and not overwrite:
                    print(f"[skip] {variant.name} ya existe")
                    continue
                if orig_w <= w:
                    print(f"[skip] {path.name}: original {orig_w}px < {w}px")
                    continue

                scale = w / float(orig_w)
                new_h = int(orig_h * scale)
                resized = im.resize((w, new_h), Image.LANCZOS)
                save_variant(resized, variant, quality)
                print(f"[ok]   {variant.relative_to(Path.cwd())}")
    except Exception as e:
        print(f"[error] {path}: {e}", file=sys.stderr)


def main() -> int:
    args = parse_args()
    root = Path(args.input_dir).resolve()
    if not root.exists():
        print(f"Directorio no encontrado: {root}", file=sys.stderr)
        return 1

    images = list(find_images(root))
    if not images:
        print(f"No se encontraron imágenes en {root}")
        return 0

    print(f"Procesando {len(images)} imágenes en {root} ...")
    for img_path in images:
        process_image(img_path, args.widths, args.quality, args.overwrite)
    print("Listo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
