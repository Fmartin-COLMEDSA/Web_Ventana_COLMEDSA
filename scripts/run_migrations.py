"""
Script de utilidad para aplicar migraciones SQL usando psycopg2.
Lee DATABASE_URL desde .env y ejecuta los archivos en orden.
"""
import os
import sys
from pathlib import Path
import psycopg2
from dotenv import load_dotenv

load_dotenv()

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = [
    ROOT / "migrations" / "001_init.sql",
    ROOT / "migrations" / "002_test_tables.sql",
]

def main():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        print("ERROR: DATABASE_URL no definido en .env", file=sys.stderr)
        sys.exit(1)

    # Conexión
    conn = psycopg2.connect(db_url)
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            for path in MIGRATIONS:
                if not path.exists():
                    print(f"ADVERTENCIA: archivo no encontrado: {path}")
                    continue
                print(f"Ejecutando: {path.name}...")
                sql = path.read_text(encoding="utf-8")
                cur.execute(sql)
                print(f"OK: {path.name}")
    finally:
        conn.close()
        print("Migraciones finalizadas.")


if __name__ == "__main__":
    main()
