"""
Módulo de base de datos.
- Configura la conexión a PostgreSQL usando SQLAlchemy (sincrónico).
- Expone SessionLocal y Base para uso en el resto de la app.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
import os

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://usuario:password@localhost:5432/colmedsa")

# Engine y fábrica de sesiones
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base para modelos ORM
Base = declarative_base()


def get_db():
    """Dependencia de FastAPI para obtener una sesión de DB y cerrarla al final."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
