r"""
Script de seed para crear un usuario administrador en public.tbl_usuarios_test.
Usa variables en el cuerpo del script para definir credenciales.

Ejecución:
  .\.venv\Scripts\python.exe .\scripts\seed_admin.py
"""
from __future__ import annotations
import os
import sys
from getpass import getpass
from dotenv import load_dotenv
import psycopg2
from passlib.hash import bcrypt

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    print("ERROR: DATABASE_URL no definido en entorno o .env", file=sys.stderr)
    sys.exit(1)

# Datos del admin (puedes editar aquí o usar input interactivo)
USERNAME = os.getenv("SEED_ADMIN_USERNAME", "fmartin")
PLAIN_PASSWORD = os.getenv("SEED_ADMIN_PASSWORD")  # si no está, se pedirá
FIRSTNAME = os.getenv("SEED_ADMIN_FIRSTNAME", "Facundo")
LASTNAME = os.getenv("SEED_ADMIN_LASTNAME", "Martin")
EMAIL = os.getenv("SEED_ADMIN_EMAIL", "fmartin@colmedsa.com.ar")
DNI = os.getenv("SEED_ADMIN_DNI", "32630024")
TIPO = os.getenv("SEED_ADMIN_TIPO", "A")  # A = admin

if not PLAIN_PASSWORD:
    PLAIN_PASSWORD = getpass("Ingrese contraseña para el admin (no se mostrará): ")

PWD_HASH = bcrypt.hash(PLAIN_PASSWORD)

sql_create = (
    """
    CREATE TABLE IF NOT EXISTS public.tbl_usuarios_test (
        username VARCHAR,
        password VARCHAR,
        firstname VARCHAR,
        lastname VARCHAR,
        email VARCHAR,
        dni VARCHAR,
        tipo VARCHAR,
        matricula VARCHAR,
        libro VARCHAR,
        folio VARCHAR,
        fechamat VARCHAR,
        distrito VARCHAR,
        ciudad VARCHAR,
        etica VARCHAR,
        cuotas VARCHAR,
        saldo VARCHAR
    );
    """
)

sql_upsert = (
    """
    INSERT INTO public.tbl_usuarios_test (username, password, firstname, lastname, email, dni, tipo)
    VALUES (%s, %s, %s, %s, %s, %s, %s)
    ON CONFLICT (username) DO UPDATE SET
        password = EXCLUDED.password,
        firstname = EXCLUDED.firstname,
        lastname = EXCLUDED.lastname,
        email = EXCLUDED.email,
        dni = EXCLUDED.dni,
        tipo = EXCLUDED.tipo;
    """
)

# Asegurar índice único por username para ON CONFLICT
sql_unique = "CREATE UNIQUE INDEX IF NOT EXISTS uq_tbl_usuarios_test_username ON public.tbl_usuarios_test (username);"

conn = psycopg2.connect(DATABASE_URL)
conn.autocommit = True
cur = conn.cursor()

try:
    cur.execute(sql_create)
    cur.execute(sql_unique)
    cur.execute(sql_upsert, (USERNAME, PWD_HASH, FIRSTNAME, LASTNAME, EMAIL, DNI, TIPO))
    print(f"OK: admin '{USERNAME}' cargado/actualizado en tbl_usuarios_test (tipo={TIPO})")
finally:
    cur.close()
    conn.close()
