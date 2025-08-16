"""
Rutas públicas de cursos.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import List
import logging

from ..database import get_db
from .. import models, schemas

router = APIRouter()


@router.get("/cursos", response_model=List[schemas.CursoPublico])
def listar_cursos(db: Session = Depends(get_db)):
    """Lista cursos con inscripción habilitada.
    Nota: Este endpoint no expone el shortname.
    """
    logger = logging.getLogger("app.routes.cursos")
    logger.debug("[GET /cursos] Iniciando consulta ORM")
    try:
        cursos = (
            db.query(models.CursoAdmin)
            .filter(models.CursoAdmin.inscripcion_habilitada.is_(True))
            .order_by(models.CursoAdmin.fecha.asc())
            .all()
        )
        logger.debug("[GET /cursos] Consulta ORM OK: %d registros", len(cursos))
        return cursos
    except Exception as ex:
        logger.exception("[GET /cursos] Falla ORM, intento con SQL crudo: %s", ex)
        # Respaldo con SQL crudo para evitar problemas de mapeo/metadata
        sql = text(
            """
            SELECT id, titulo, modulo, fecha, modalidad, lugar, direccion,
                   afiche_url, programa_url, inscripcion_habilitada
            FROM public.tbl_cursos_admin
            WHERE inscripcion_habilitada = TRUE
            ORDER BY fecha ASC
            """
        )
        rows = db.execute(sql).mappings().all()
        logger.debug("[GET /cursos] Consulta SQL OK: %d registros", len(rows))
        # Mapear a esquema
        return [
            schemas.CursoPublico(**{
                k: v for k, v in row.items()
            }) for row in rows
        ]
