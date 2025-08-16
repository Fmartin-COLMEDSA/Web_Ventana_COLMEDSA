"""
Rutas de administración (protegidas con JWT).
De inicio: login y CRUD básico de cursos.
"""
import os
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from datetime import date, datetime
from sqlalchemy.orm import Session
from sqlalchemy import text
from passlib.hash import bcrypt
import logging

from ..database import get_db
from .. import models, schemas
from ..schemas import ModalidadEnum
from ..utils.auth import get_current_user, create_access_token
from ..config import get_config

# Opcional: generación de variantes de imágenes para srcset
try:
    from PIL import Image, ImageOps  # type: ignore
except Exception:  # Pillow no instalada en runtime: backend sigue funcionando sin variantes
    Image = None  # type: ignore
    ImageOps = None  # type: ignore

router = APIRouter()
logger = logging.getLogger(__name__)


@router.post("/login")
def login(username: str, password: str, db: Session = Depends(get_db)):
    """
    Login validando contra public.tbl_usuarios_test.
    - Verifica existencia de usuario
    - Compara contraseña con bcrypt
    - Exige tipo 'A' (administrador)
    """
    sql = text(
        """
        SELECT username, password, tipo
        FROM public.tbl_usuarios_test
        WHERE username = :u
        """
    )
    row = db.execute(sql, {"u": username}).mappings().first()
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciales inválidas")

    if not bcrypt.verify(password, row["password"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciales inválidas")

    if (row.get("tipo") or "").upper() != "A":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Usuario sin permisos de administrador")

    token = create_access_token(username=username)
    return {"access_token": token, "token_type": "bearer"}


@router.get("/cursos", response_model=List[schemas.CursoPublico])
def admin_listar_cursos(db: Session = Depends(get_db), user=Depends(get_current_user)):
    cursos = db.query(models.CursoAdmin).order_by(models.CursoAdmin.fecha.asc()).all()
    return cursos


@router.get("/cursos/{curso_id}", response_model=schemas.CursoPublico)
def admin_obtener_curso(curso_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    curso = db.query(models.CursoAdmin).get(curso_id)
    if not curso:
        raise HTTPException(status_code=404, detail="Curso no encontrado")
    return curso


def _ensure_upload_dir() -> Path:
    base = Path("static") / "uploads"
    base.mkdir(parents=True, exist_ok=True)
    return base


def _parse_iso_date_or_400(value: str) -> date:
    """Parsea fecha en los formatos aceptados y retorna date.
    Acepta: YYYY-MM-DD (ISO), DD/MM/YYYY, DD-MM-YYYY.
    """
    if not isinstance(value, str):
        raise HTTPException(status_code=400, detail="Fecha inválida")
    value = value.strip()
    # Intento ISO
    try:
        return date.fromisoformat(value)
    except Exception:
        pass
    # Intento DD/MM/YYYY
    for fmt in ("%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(value, fmt).date()
        except Exception:
            continue
    raise HTTPException(
        status_code=400,
        detail="Formato de fecha inválido. Use YYYY-MM-DD, DD/MM/YYYY o DD-MM-YYYY (ej: 2025-12-25 o 25/12/2025)",
    )

def _allowed_mime(mime: str, *, allow_images: bool = True, allow_pdf: bool = True) -> bool:
    if allow_images and mime.startswith("image/"):
        return True
    if allow_pdf and mime == "application/pdf":
        return True
    return False


def _ext_from_filename_or_mime(file: UploadFile) -> str:
    # Priorizar extensión del filename
    name = file.filename or ""
    ext = os.path.splitext(name)[1].lower()
    if ext:
        return ext
    # Fallback por MIME
    ct = (file.content_type or "").lower()
    if ct == "application/pdf":
        return ".pdf"
    if ct in ("image/jpeg", "image/jpg"):
        return ".jpg"
    if ct == "image/png":
        return ".png"
    if ct == "image/webp":
        return ".webp"
    if ct == "image/gif":
        return ".gif"
    return ""


async def _save_upload(file: UploadFile, dest_base: Path) -> str:
    # Validación de tipo
    if not _allowed_mime(file.content_type or ""):
        raise HTTPException(status_code=400, detail=f"Tipo de archivo no permitido: {file.content_type}")

    ext = _ext_from_filename_or_mime(file)
    if not ext:
        raise HTTPException(status_code=400, detail="No se pudo determinar la extensión del archivo")

    dest_path = dest_base.with_suffix(ext)
    # Guardar a disco
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:  # 10 MB
        raise HTTPException(status_code=400, detail="Archivo demasiado grande (máx 10 MB)")
    dest_path.write_bytes(data)
    # Ruta pública
    rel = dest_path.as_posix()
    return f"/{rel}" if not rel.startswith("/") else rel


# ===== Helpers de variantes (-320w/-640w) =====

def _parse_variant_widths_env(raw: str | None) -> list[int]:
    vals: list[int] = []
    if not raw:
        return []
    for token in raw.replace(";", ",").split(","):
        token = token.strip()
        if not token:
            continue
        try:
            n = int(token)
            if n > 0:
                vals.append(n)
        except Exception:
            continue
    return sorted(set(vals))


_VARIANTS_ENABLED = (os.getenv("IMAGE_VARIANTS_ENABLED", "true").strip().lower() in {"1", "true", "yes", "on"})
_VARIANTS_WIDTHS_ENV = _parse_variant_widths_env(os.getenv("IMAGE_VARIANTS_WIDTHS"))
VARIANT_WIDTHS = _VARIANTS_WIDTHS_ENV if _VARIANTS_WIDTHS_ENV else [320, 640]


def _variant_paths(fs_path: Path) -> list[Path]:
    return [fs_path.with_name(f"{fs_path.stem}-{w}w{fs_path.suffix}") for w in VARIANT_WIDTHS]


def _generate_variants(fs_path: Path) -> None:
    """Genera variantes si Pillow está disponible y el archivo existe."""
    if not _VARIANTS_ENABLED:
        logger.debug("Generación de variantes deshabilitada por configuración")
        return
    if Image is None:
        logger.debug("Pillow no disponible: omitiendo generación de variantes para %s", fs_path)
        return
    try:
        if not (fs_path.exists() and fs_path.is_file()):
            logger.debug("Archivo base no encontrado para variantes: %s", fs_path)
            return
        with Image.open(fs_path) as im:  # type: ignore[attr-defined]
            im = ImageOps.exif_transpose(im)  # type: ignore[attr-defined]
            orig_w, orig_h = im.size
            logger.debug("Generando variantes para %s (orig %dx%d)", fs_path, orig_w, orig_h)
            for w in VARIANT_WIDTHS:
                if orig_w <= w:
                    logger.debug("Omitiendo %spx: original menor o igual (%d)", w, orig_w)
                    continue
                new_h = int(orig_h * (w / float(orig_w)))
                resized = im.resize((w, new_h))
                dest = fs_path.with_name(f"{fs_path.stem}-{w}w{fs_path.suffix}")
                try:
                    if fs_path.suffix.lower() in (".jpg", ".jpeg"):
                        resized.save(dest, format="JPEG", quality=82, optimize=True, progressive=True)
                    elif fs_path.suffix.lower() == ".webp":
                        resized.save(dest, format="WEBP", quality=82, method=6)
                    elif fs_path.suffix.lower() == ".png":
                        resized.save(dest, format="PNG", optimize=True)
                    else:
                        resized.save(dest)
                    logger.debug("Variante creada: %s", dest)
                except Exception:
                    # No interrumpir el flujo por errores individuales
                    logger.debug("No se pudo crear variante %s", dest, exc_info=True)
                    pass
    except Exception:
        # Silencioso para no romper el flujo principal
        logger.debug("Fallo generando variantes para %s", fs_path, exc_info=True)
        pass


def _delete_local_if_under_static(url: Optional[str]):
    if not url:
        return
    # Solo borrar si apunta a /static/... en el filesystem
    if url.startswith("/static/"):
        fs_path = Path(url.lstrip("/"))  # relativo al cwd
        try:
            if fs_path.exists() and fs_path.is_file():
                fs_path.unlink()
                logger.debug("Archivo eliminado: %s", fs_path)
            # Borrar variantes si existen
            for vp in _variant_paths(fs_path):
                try:
                    if vp.exists() and vp.is_file():
                        vp.unlink()
                        logger.debug("Variante eliminada: %s", vp)
                except Exception:
                    logger.debug("No se pudo eliminar variante: %s", vp, exc_info=True)
                    pass
        except Exception:
            # No interrumpir por fallas de IO
            logger.debug("No se pudieron borrar archivos relacionados a %s", fs_path, exc_info=True)
            pass


def _rename_local_if_under_static(url: Optional[str], new_dest_base: Path) -> Optional[str]:
    """Si la URL es local (/static/...), renombra el archivo al new_dest_base con misma extensión.
    Devuelve la nueva URL ("/static/...") o None si no se pudo renombrar/no aplicaba.
    """
    if not url or not url.startswith("/static/"):
        return None
    fs_path = Path(url.lstrip("/"))
    if not (fs_path.exists() and fs_path.is_file()):
        return None
    try:
        new_path = new_dest_base.with_suffix(fs_path.suffix)
        new_path.parent.mkdir(parents=True, exist_ok=True)
        fs_path.rename(new_path)
        logger.debug("Archivo renombrado: %s -> %s", fs_path, new_path)
        # Renombrar variantes si existen
        old_variants = _variant_paths(fs_path)
        for ov in old_variants:
            if ov.exists() and ov.is_file():
                np = new_path.with_name(f"{new_path.stem}-{ov.stem.split('-')[-1]}{new_path.suffix}")
                # ov.stem podría ser 'short_afiche-320w' -> tomar sufijo '-320w'
                try:
                    # Reconstruir sufijo '-XYZw' desde el nombre antiguo
                    suffix = ov.stem.replace(fs_path.stem, "")  # ej: '-320w'
                    target = new_path.with_name(f"{new_path.stem}{suffix}{new_path.suffix}")
                    ov.rename(target)
                    logger.debug("Variante renombrada: %s -> %s", ov, target)
                except Exception:
                    logger.debug("No se pudo renombrar variante: %s", ov, exc_info=True)
                    pass
        rel = new_path.as_posix()
        return f"/{rel}" if not rel.startswith("/") else rel
    except Exception:
        logger.debug("No se pudo renombrar archivo local: %s", fs_path, exc_info=True)
        return None


@router.post("/cursos", response_model=schemas.CursoPublico, status_code=status.HTTP_201_CREATED)
async def admin_crear_curso(
    titulo: str = Form(...),
    modulo: Optional[str] = Form(None),
    fecha: str = Form(...),  # ISO YYYY-MM-DD
    modalidad: ModalidadEnum = Form(...),
    lugar: Optional[str] = Form(None),
    direccion: Optional[str] = Form(None),
    shortname: str = Form(...),
    inscripcion_habilitada: Optional[bool] = Form(True),
    afiche_url: Optional[str] = Form(None),
    programa_url: Optional[str] = Form(None),
    afiche_file: Optional[UploadFile] = File(None),
    programa_file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    # Validar unicidad de shortname
    existe = db.query(models.CursoAdmin).filter(models.CursoAdmin.shortname == shortname).first()
    if existe:
        raise HTTPException(status_code=400, detail="El shortname ya existe")

    # Parsear/validar fecha (ISO)
    fecha_dt = _parse_iso_date_or_400(fecha)

    # Normalizar URLs vacías a None
    if afiche_url == "":
        afiche_url = None
    if programa_url == "":
        programa_url = None

    # Crear registro inicial sin URLs hasta guardar archivos
    curso = models.CursoAdmin(
        titulo=titulo,
        modulo=modulo,
        fecha=fecha_dt,
        modalidad=modalidad.value if isinstance(modalidad, ModalidadEnum) else str(modalidad),
        lugar=lugar,
        direccion=direccion,
        inscripcion_habilitada=bool(inscripcion_habilitada) if inscripcion_habilitada is not None else True,
        shortname=shortname,
        afiche_url=afiche_url,
        programa_url=programa_url,
    )
    db.add(curso)
    db.commit()
    db.refresh(curso)

    # Guardar archivos si se enviaron
    uploads_base = _ensure_upload_dir()
    changed = False
    if afiche_file is not None:
        dest = uploads_base / f"{shortname}_afiche"
        url = await _save_upload(afiche_file, dest)
        curso.afiche_url = url
        # Generar variantes del afiche en segundo plano (mejor esfuerzo)
        fs_path = Path(url.lstrip("/")) if url.startswith("/") else Path(url)
        _generate_variants(fs_path)
        changed = True
    if programa_file is not None:
        dest = uploads_base / f"{shortname}_programa"
        url = await _save_upload(programa_file, dest)
        curso.programa_url = url
        changed = True
    if changed:
        db.add(curso)
        db.commit()
        db.refresh(curso)
    return curso


@router.put("/cursos/{curso_id}", response_model=schemas.CursoPublico)
async def admin_editar_curso(
    curso_id: int,
    titulo: Optional[str] = Form(None),
    modulo: Optional[str] = Form(None),
    fecha: Optional[str] = Form(None),
    modalidad: Optional[ModalidadEnum] = Form(None),
    lugar: Optional[str] = Form(None),
    direccion: Optional[str] = Form(None),
    shortname: Optional[str] = Form(None),
    inscripcion_habilitada: Optional[bool] = Form(None),
    afiche_url: Optional[str] = Form(None),
    programa_url: Optional[str] = Form(None),
    afiche_file: Optional[UploadFile] = File(None),
    programa_file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    curso = db.query(models.CursoAdmin).get(curso_id)
    if not curso:
        raise HTTPException(status_code=404, detail="Curso no encontrado")

    # Actualizar campos simples si vienen
    if titulo is not None:
        curso.titulo = titulo
    if modulo is not None:
        curso.modulo = modulo
    if fecha is not None:
        curso.fecha = _parse_iso_date_or_400(fecha)
    if modalidad is not None:
        curso.modalidad = modalidad.value if isinstance(modalidad, ModalidadEnum) else str(modalidad)
    if lugar is not None:
        curso.lugar = lugar
    if direccion is not None:
        curso.direccion = direccion
    if inscripcion_habilitada is not None:
        curso.inscripcion_habilitada = bool(inscripcion_habilitada)

    # Cambio de shortname implica renombrar archivos si existen y si además suben nuevos
    effective_shortname = shortname or curso.shortname
    if shortname is not None:
        # Validar colisión si cambian shortname
        existe = (
            db.query(models.CursoAdmin)
            .filter(models.CursoAdmin.shortname == shortname, models.CursoAdmin.id != curso.id)
            .first()
        )
        if existe:
            raise HTTPException(status_code=400, detail="El shortname ya existe")
        # Antes de cambiar, si NO suben archivos nuevos ni setean URLs nuevas,
        # y los actuales son locales, renombrar a nuevo prefijo
        uploads_base = _ensure_upload_dir()
        if afiche_file is None and afiche_url is None and curso.afiche_url:
            new_url = _rename_local_if_under_static(curso.afiche_url, uploads_base / f"{shortname}_afiche")
            if new_url:
                curso.afiche_url = new_url
        if programa_file is None and programa_url is None and curso.programa_url:
            new_url = _rename_local_if_under_static(curso.programa_url, uploads_base / f"{shortname}_programa")
            if new_url:
                curso.programa_url = new_url
        curso.shortname = shortname

    uploads_base = _ensure_upload_dir()

    # Reemplazo de archivos si envían nuevos: borrar los anteriores locales
    if afiche_file is not None:
        _delete_local_if_under_static(curso.afiche_url)
        dest = uploads_base / f"{effective_shortname}_afiche"
        curso.afiche_url = await _save_upload(afiche_file, dest)
        # Generar variantes nuevamente
        if curso.afiche_url:
            fs_path = Path(curso.afiche_url.lstrip("/")) if curso.afiche_url.startswith("/") else Path(curso.afiche_url)
            _generate_variants(fs_path)
            logger.debug("Variantes regeneradas para: %s", fs_path)
    elif afiche_url is not None:
        # Permitir setear/limpiar url manual
        if afiche_url == "":
            _delete_local_if_under_static(curso.afiche_url)
            curso.afiche_url = None
        else:
            curso.afiche_url = afiche_url

    if programa_file is not None:
        _delete_local_if_under_static(curso.programa_url)
        dest = uploads_base / f"{effective_shortname}_programa"
        curso.programa_url = await _save_upload(programa_file, dest)
    elif programa_url is not None:
        if programa_url == "":
            _delete_local_if_under_static(curso.programa_url)
            curso.programa_url = None
        else:
            curso.programa_url = programa_url

    db.commit()
    db.refresh(curso)
    return curso


@router.delete("/cursos/{curso_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_eliminar_curso(curso_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    curso = db.query(models.CursoAdmin).get(curso_id)
    if not curso:
        raise HTTPException(status_code=404, detail="Curso no encontrado")

    # Borrar archivos locales si corresponden (incluye variantes)
    _delete_local_if_under_static(curso.afiche_url)
    _delete_local_if_under_static(curso.programa_url)

    db.delete(curso)
    db.commit()
    return


# ===== Inscriptos por curso (admin) =====

@router.get("/cursos/{curso_id}/inscriptos")
def admin_listar_inscriptos(curso_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Devuelve la lista de inscriptos para el curso indicado (por shortname).
    Junta datos desde las tablas configuradas de usuarios y matriculaciones.
    """
    curso = db.query(models.CursoAdmin).get(curso_id)
    if not curso:
        raise HTTPException(status_code=404, detail="Curso no encontrado")

    cfg = get_config()
    usuarios_table = cfg.usuarios_table
    matric_table = cfg.matriculaciones_table

    sql = text(
        f"""
        SELECT m.username AS dni, u.lastname, u.firstname, u.email, m.rol
        FROM {matric_table} m
        LEFT JOIN {usuarios_table} u ON u.username = m.username
        WHERE m.shortname = :s
        ORDER BY COALESCE(u.lastname,''), COALESCE(u.firstname,''), m.username
        """
    )
    rows = db.execute(sql, {"s": curso.shortname}).mappings().all()
    # Normalizar salida
    data = [
        {
            "dni": (r.get("dni") or ""),
            "apellido": (r.get("lastname") or ""),
            "nombre": (r.get("firstname") or ""),
            "email": (r.get("email") or ""),
            "rol": (r.get("rol") or "student"),
        }
        for r in rows
    ]
    return {"shortname": curso.shortname, "inscriptos": data}


@router.delete("/cursos/{curso_id}/inscriptos/{dni}", response_model=schemas.Mensaje)
def admin_desinscribir(curso_id: int, dni: str, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Elimina la matrícula (no borra el usuario) para el curso indicado por DNI."""
    curso = db.query(models.CursoAdmin).get(curso_id)
    if not curso:
        raise HTTPException(status_code=404, detail="Curso no encontrado")

    cfg = get_config()
    matric_table = cfg.matriculaciones_table

    del_sql = text(
        f"DELETE FROM {matric_table} WHERE shortname = :s AND username = :u"
    )
    res = db.execute(del_sql, {"s": curso.shortname, "u": dni})
    db.commit()
    if res.rowcount and res.rowcount > 0:
        return schemas.Mensaje(status="ok", mensaje="Desinscripción realizada")
    return schemas.Mensaje(status="noop", mensaje="No existía inscripción para ese DNI")
