"""
Modelos ORM (SQLAlchemy) de la aplicación.
Solo definimos nuestra tabla `tbl_cursos_admin`. Las tablas existentes
(tbl_usuarios, tbl_matriculaciones) se manipularán con SQL directo o
mapas livianos si es necesario, para no alterar su definición.
"""
from sqlalchemy import Column, Integer, String, Boolean, Date, Text, TIMESTAMP
from sqlalchemy.sql import func

from .database import Base


class CursoAdmin(Base):
    __tablename__ = "tbl_cursos_admin"

    id = Column(Integer, primary_key=True, index=True)
    titulo = Column(String(255), nullable=False)
    modulo = Column(String(100), nullable=True)
    fecha = Column(Date, nullable=False)
    modalidad = Column(String(50), nullable=False)
    lugar = Column(String(255), nullable=True)
    direccion = Column(String(255), nullable=True)
    afiche_url = Column(Text, nullable=True)
    programa_url = Column(Text, nullable=True)
    inscripcion_habilitada = Column(Boolean, nullable=False, default=True)
    shortname = Column(String(50), nullable=False, unique=True, index=True)
    creado_en = Column(TIMESTAMP, nullable=False, server_default=func.now())
    actualizado_en = Column(TIMESTAMP, nullable=False, server_default=func.now())
