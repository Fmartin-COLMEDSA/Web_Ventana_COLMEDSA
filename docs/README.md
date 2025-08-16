# Portal de Cursos COLMEDSA — Guía breve

## Qué es

- API y front ligero para publicar cursos, permitir inscripción por DNI y gestionarlos desde un panel admin.
- Stack: FastAPI + PostgreSQL + SQLAlchemy + Pydantic + JWT + assets estáticos.

## Estructura mínima

```text
app/ (FastAPI: rutas, modelos, esquemas)
static/ (css, js, imágenes)
templates/ (html)
docs/ (documentación)
requirements.txt  .env.example
```

## Variables de entorno (ver `.env.example`)

- `DATABASE_URL=postgresql://user:pass@host:port/db`
- `JWT_SECRET=secreto`
- `JWT_EXPIRES_MIN=60`
- `ADMIN_SEED_USER` / `ADMIN_SEED_PASS`
- `BASE_URL=http://localhost:8000`
- `USUARIOS_TABLE` / `MATRICULACIONES_TABLE`
- `ALLOWED_ORIGINS=https://www.colmedsa.com.ar,https://colmedsa.com.ar`

## Instalación rápida (dev)

```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn app.main:app --reload
```

Abrir: <http://localhost:8000>

## Endpoints principales

- GET `/cursos` → lista pública de cursos habilitados
- POST `/inscripcion` → inscribir por DNI `{dni, firstname, lastname, email, shortname}`
- POST `/admin/login` → JWT
- CRUD `/admin/cursos` → requiere JWT
- GET `/admin/panel` → UI admin

## Base de datos (mínimo)

```sql
CREATE TABLE IF NOT EXISTS public.tbl_cursos_admin (
  id SERIAL PRIMARY KEY,
  titulo VARCHAR(255) NOT NULL,
  modulo VARCHAR(100),
  fecha DATE NOT NULL,
  modalidad VARCHAR(50) NOT NULL,
  lugar VARCHAR(255),
  direccion VARCHAR(255),
  afiche_url TEXT,
  programa_url TEXT,
  inscripcion_habilitada BOOLEAN NOT NULL DEFAULT TRUE,
  shortname VARCHAR(50) NOT NULL UNIQUE,
  creado_en TIMESTAMP NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMP NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tbl_matriculaciones_short_user
  ON public.tbl_matriculaciones (shortname, username);
```

## Notas de seguridad

- Usar `ALLOWED_ORIGINS` en producción.
- No commitear `.env`.
- JWT con expiración y credenciales admin seguras.

## Imágenes y variantes (srcset)

- El front arma `srcset` con dos variantes: `-320w` y `-640w` (ver `static/js/main.js`, función `buildImgAttrs()`).
- El backend genera por defecto variantes `[320, 640]` al subir afiches (si `Pillow` está disponible).
- Podés regenerar variantes para todo `static/uploads/` con el script:
  ```powershell
  .venv\Scripts\python.exe scripts\gen_image_variants.py --input-dir static\uploads --widths 320 640 --quality 82
  ```
- Variables de entorno relevantes (ver `.env.example`):
  - `IMAGE_VARIANTS_ENABLED=true|false`
  - `IMAGE_VARIANTS_WIDTHS=320,640`

## Producción

- Ver `docs/IMPLEMENTACION_PROD.md` para pasos detallados de despliegue e integración con colmedsa.com.ar.
