"""
Rutas de inscripción pública.
Implementa el flujo de alta/validación siguiendo las reglas de negocio.
"""
from fastapi import APIRouter, Depends, HTTPException
import re
from sqlalchemy.orm import Session
from sqlalchemy import text

from ..database import get_db
from ..schemas import InscripcionRequest, InscripcionPorIdRequest, Mensaje
from .. import models
from ..config import get_config

router = APIRouter()


@router.post("/inscripcion", response_model=Mensaje)
def inscribir(data: InscripcionRequest, db: Session = Depends(get_db)):
    """
    Flujo de inscripción:
    1) Buscar usuario por DNI en tbl_usuarios.
    2) Si no existe, crearlo tipo W con username=password=dni.
    3) Verificar matrícula previa (shortname, username) en tbl_matriculaciones.
    4) Insertar si no existe con rol='student'.
    Todo dentro de una transacción implícita de la sesión.
    """
    # Normalizar DNI a solo dígitos
    raw_dni = (data.dni or "").strip()
    dni = re.sub(r"\D+", "", raw_dni)
    if not (7 <= len(dni) <= 12):
        raise HTTPException(status_code=422, detail="DNI inválido. Debe contener entre 7 y 12 dígitos")

    # Tablas objetivo (configurables vía variables de entorno, validadas por whitelist)
    cfg = get_config()
    usuarios_table = cfg.usuarios_table
    matric_table = cfg.matriculaciones_table

    # 1) Buscar usuario por DNI
    user_query = text(f"SELECT username FROM {usuarios_table} WHERE dni = :dni LIMIT 1")
    result = db.execute(user_query, {"dni": dni}).fetchone()

    if result is None:
        # 2) Crear usuario tipo W (username = dni, password = dni)
        insert_user = text(
            f"""
            INSERT INTO {usuarios_table}
            (username, password, firstname, lastname, email, dni, tipo, matricula, libro, folio, fechamat, distrito, ciudad, etica, cuotas, saldo)
            VALUES
            (:u, :p, :fn, :ln, :em, :dni, 'W', '0', NULL, NULL, NULL, NULL, NULL,
             '_______ Se deja constancia que el/la citado/a profesional no registra sanciones disciplinarias, por no haber transgredido las normas éticas estipuladas por esta Institución, ni mantiene deuda alguna bajo ningún concepto. _______',
             '0', '0')
            """
        )
        db.execute(
            insert_user,
            {
                "u": dni,
                "p": dni,  # Por compatibilidad con otros sistemas
                "fn": data.firstname.strip(),
                "ln": data.lastname.strip(),
                "em": data.email,
                "dni": dni,
            },
        )

    # 3) Verificar inscripción previa
    exists_q = text(
        f"SELECT 1 FROM {matric_table} WHERE shortname = :s AND username = :u LIMIT 1"
    )
    ya = db.execute(exists_q, {"s": data.shortname, "u": dni}).fetchone()

    if ya is not None:
        db.commit()
        return Mensaje(status="ya_inscripto", mensaje="Ya estabas inscripto")

    # 4) Insertar inscripción (rol = 'student')
    insert_mat = text(
        f"INSERT INTO {matric_table} (shortname, username, rol) VALUES (:s, :u, 'student')"
    )
    db.execute(insert_mat, {"s": data.shortname, "u": dni})

    # Confirmar la transacción
    db.commit()

    return Mensaje(status="ok", mensaje="Inscripción exitosa")


@router.post("/inscripcion_por_id", response_model=Mensaje)
def inscribir_por_id(data: InscripcionPorIdRequest, db: Session = Depends(get_db)):
    """
    Variante que recibe curso_id para no exponer shortname públicamente.
    1) Valida existencia del curso y que tenga inscripciones habilitadas.
    2) Obtiene el shortname del curso.
    3) Ejecuta el mismo flujo de alta/validación que `inscribir()`.
    """
    # 1) Validar curso y habilitación
    curso = db.query(models.CursoAdmin).filter(models.CursoAdmin.id == data.curso_id).first()
    if not curso:
        raise HTTPException(status_code=404, detail="Curso no encontrado")
    if not bool(curso.inscripcion_habilitada):
        raise HTTPException(status_code=400, detail="La inscripción no está habilitada para este curso")

    shortname = curso.shortname

    # Reusar la lógica de inscribir con el shortname resuelto
    req = InscripcionRequest(
        dni=data.dni,
        firstname=data.firstname,
        lastname=data.lastname,
        email=data.email,
        shortname=shortname,
    )

    # A continuación replicamos el flujo de `inscribir` directamente para mantener transacción y performance
    # Normalizar DNI a solo dígitos
    raw_dni = (req.dni or "").strip()
    dni = re.sub(r"\D+", "", raw_dni)
    if not (7 <= len(dni) <= 12):
        raise HTTPException(status_code=422, detail="DNI inválido. Debe contener entre 7 y 12 dígitos")

    cfg = get_config()
    usuarios_table = cfg.usuarios_table
    matric_table = cfg.matriculaciones_table

    # 1) Buscar usuario por DNI
    user_query = text(f"SELECT username FROM {usuarios_table} WHERE dni = :dni LIMIT 1")
    result = db.execute(user_query, {"dni": dni}).fetchone()

    if result is None:
        # 2) Crear usuario tipo W (username = dni, password = dni)
        insert_user = text(
            f"""
            INSERT INTO {usuarios_table}
            (username, password, firstname, lastname, email, dni, tipo, matricula, libro, folio, fechamat, distrito, ciudad, etica, cuotas, saldo)
            VALUES
            (:u, :p, :fn, :ln, :em, :dni, 'W', '0', NULL, NULL, NULL, NULL, NULL,
             '_______ Se deja constancia que el/la citado/a profesional no registra sanciones disciplinarias, por no haber transgredido las normas éticas estipuladas por esta Institución, ni mantiene deuda alguna bajo ningún concepto. _______',
             '0', '0')
            """
        )
        db.execute(
            insert_user,
            {
                "u": dni,
                "p": dni,
                "fn": req.firstname.strip(),
                "ln": req.lastname.strip(),
                "em": req.email,
                "dni": dni,
            },
        )

    # 3) Verificar inscripción previa
    exists_q = text(
        f"SELECT 1 FROM {matric_table} WHERE shortname = :s AND username = :u LIMIT 1"
    )
    ya = db.execute(exists_q, {"s": req.shortname, "u": dni}).fetchone()

    if ya is not None:
        db.commit()
        return Mensaje(status="ya_inscripto", mensaje="Ya estabas inscripto")

    # 4) Insertar inscripción (rol = 'student')
    insert_mat = text(
        f"INSERT INTO {matric_table} (shortname, username, rol) VALUES (:s, :u, 'student')"
    )
    db.execute(insert_mat, {"s": req.shortname, "u": dni})

    db.commit()
    return Mensaje(status="ok", mensaje="Inscripción exitosa")
