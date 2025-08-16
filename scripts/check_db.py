import os
from sqlalchemy import create_engine, text, inspect
from dotenv import load_dotenv

load_dotenv()
url = os.getenv("DATABASE_URL")
print("DATABASE_URL:", url)

e = create_engine(url)
inspector = inspect(e)
print("Has tbl_cursos_admin?", 'tbl_cursos_admin' in inspector.get_table_names(schema='public'))

with e.connect() as c:
    try:
        count = c.exec_driver_sql("select count(*) from public.tbl_cursos_admin").scalar()
        print("tbl_cursos_admin count:", count)
        # Show first row if exists
        if count:
            row = c.exec_driver_sql("select id,titulo,fecha,inscripcion_habilitada from public.tbl_cursos_admin order by id limit 1").first()
            print("sample:", dict(row._mapping))
    except Exception as ex:
        print("ERROR querying tbl_cursos_admin:", type(ex).__name__, str(ex))
