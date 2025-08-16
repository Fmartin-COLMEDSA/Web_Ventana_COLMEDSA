"""
Configuración centralizada de la aplicación.
Permite alternar entre tablas reales y de prueba de forma segura usando variables de entorno.
"""
import os
from dataclasses import dataclass

# Lista blanca de tablas permitidas para evitar inyección de nombres de tabla
USUARIOS_TABLE_ALLOW = {"public.tbl_usuarios", "public.tbl_usuarios_test"}
MATRIC_TABLE_ALLOW = {"public.tbl_matriculaciones", "public.tbl_matriculaciones_test"}


@dataclass(frozen=True)
class AppConfig:
    usuarios_table: str
    matriculaciones_table: str


def _sanitize_table(env_value: str, allow: set[str], default: str) -> str:
    value = (env_value or default).strip()
    if value not in allow:
        # Fallback seguro al default si es un valor no permitido
        return default
    return value


def get_config() -> AppConfig:
    usuarios_default = "public.tbl_usuarios"
    matric_default = "public.tbl_matriculaciones"

    usuarios_env = os.getenv("USUARIOS_TABLE")
    matric_env = os.getenv("MATRICULACIONES_TABLE")

    usuarios = _sanitize_table(usuarios_env, USUARIOS_TABLE_ALLOW, usuarios_default)
    matric = _sanitize_table(matric_env, MATRIC_TABLE_ALLOW, matric_default)

    return AppConfig(usuarios_table=usuarios, matriculaciones_table=matric)
