"""
Esquemas Pydantic (validación/serialización).
Mantener validaciones claras y mensajes entendibles.
"""
from datetime import date
from pydantic import BaseModel, Field, EmailStr
from typing import Optional
from enum import Enum


class CursoPublico(BaseModel):
    id: int
    titulo: str
    modulo: Optional[str] = None
    fecha: date
    modalidad: str
    lugar: Optional[str] = None
    direccion: Optional[str] = None
    shortname: str
    afiche_url: Optional[str] = None
    programa_url: Optional[str] = None
    inscripcion_habilitada: bool

    class Config:
        from_attributes = True


class ModalidadEnum(str, Enum):
    presencial = "Presencial"
    virtual = "Virtual"
    presencial_virtual = "Presencial y Virtual"


class CursoCreate(BaseModel):
    titulo: str = Field(..., min_length=3, max_length=255)
    modulo: Optional[str] = Field(None, max_length=100)
    fecha: date
    modalidad: ModalidadEnum
    lugar: Optional[str] = Field(None, max_length=255)
    direccion: Optional[str] = Field(None, max_length=255)
    afiche_url: Optional[str] = None
    programa_url: Optional[str] = None
    inscripcion_habilitada: bool = True
    shortname: str = Field(..., min_length=2, max_length=50)


class CursoUpdate(BaseModel):
    titulo: Optional[str] = Field(None, min_length=3, max_length=255)
    modulo: Optional[str] = Field(None, max_length=100)
    fecha: Optional[date] = None
    modalidad: Optional[ModalidadEnum] = None
    lugar: Optional[str] = Field(None, max_length=255)
    direccion: Optional[str] = Field(None, max_length=255)
    afiche_url: Optional[str] = None
    programa_url: Optional[str] = None
    inscripcion_habilitada: Optional[bool] = None
    shortname: Optional[str] = Field(None, min_length=2, max_length=50)


class InscripcionRequest(BaseModel):
    # Acepta dígitos y separadores comunes; se saneará a solo dígitos en el backend
    dni: str = Field(..., min_length=7, max_length=14, pattern=r"^[\d .-]+$")
    firstname: str = Field(..., min_length=1)
    lastname: str = Field(..., min_length=1)
    email: EmailStr
    shortname: str = Field(..., min_length=2, max_length=50)


class Mensaje(BaseModel):
    status: str
    mensaje: str


class InscripcionPorIdRequest(BaseModel):
    curso_id: int = Field(..., ge=1)
    # Acepta dígitos y separadores comunes; se saneará a solo dígitos en el backend
    dni: str = Field(..., min_length=7, max_length=14, pattern=r"^[\d .-]+$")
    firstname: str = Field(..., min_length=1)
    lastname: str = Field(..., min_length=1)
    email: EmailStr
