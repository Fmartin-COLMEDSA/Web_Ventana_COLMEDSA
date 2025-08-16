"""
Utilidades de seguridad varias (por ejemplo, hash de contraseñas para admin seed).
No se usa para tipo W (que conserva password = DNI por compatibilidad).
"""
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)
