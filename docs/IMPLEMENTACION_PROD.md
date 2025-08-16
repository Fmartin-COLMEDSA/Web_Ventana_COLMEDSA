# Implementación en Producción (colmedsa.com.ar)

Esta guía resume los pasos para desplegar la API y el front de Cursos COLMEDSA en un servidor Linux (Ubuntu/Debian) detrás de Nginx.

## Requisitos

- Python 3.11+
- PostgreSQL 13+
- Nginx como reverse proxy
- Sistema de servicio (systemd)

## 1) Preparar variables de entorno

Cree un archivo `.env` en el directorio raíz del proyecto basado en `.env.example` y complete:

- `DATABASE_URL=postgresql://user:pass@host:5432/dbname`
- `JWT_SECRET=...` y `JWT_EXPIRES_MIN=60`
- `ADMIN_SEED_USER` y `ADMIN_SEED_PASS`
- `USUARIOS_TABLE` y `MATRICULACIONES_TABLE` (en prod usar tablas sin sufijo `_test`)
- `BASE_URL=https://api.colmedsa.com.ar` (o el host final)
- `ALLOWED_ORIGINS=https://www.colmedsa.com.ar,https://colmedsa.com.ar`

## 2) Instalar dependencias

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
```

## 3) Base de datos

- Cree la base y ejecute los scripts mínimos de `migrations/` según necesidad.
- Asegure el índice único de idempotencia de inscripciones (`uq_tbl_matriculaciones_short_user`).

## 4) Servicio de aplicación (Uvicorn + systemd)

Archivo de unidad `/etc/systemd/system/colmedsa-cursos.service`:

```ini
[Unit]
Description=COLMEDSA Cursos (FastAPI)
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/opt/colmedsa-cursos
Environment="PYTHONUNBUFFERED=1"
EnvironmentFile=/opt/colmedsa-cursos/.env
ExecStart=/opt/colmedsa-cursos/.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8100 --workers 2
Restart=always

[Install]
WantedBy=multi-user.target
```

Activar:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now colmedsa-cursos
```

## 5) Nginx (reverse proxy + estáticos)

Bloque de servidor típico (ajuste dominios/paths):

```nginx
server {
  listen 80;
  server_name api.colmedsa.com.ar;

  # Redirección a HTTPS si aplica
  # return 301 https://$host$request_uri;

  # Archivos estáticos servidos por Nginx (opcional)
  location /static/ {
    alias /opt/colmedsa-cursos/static/;
    access_log off;
    add_header Cache-Control "public, max-age=31536000, immutable";
  }

  # Proxy a Uvicorn
  location / {
    proxy_pass http://127.0.0.1:8100;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Recargar Nginx:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## 6) Seguridad y CORS

- Configure `ALLOWED_ORIGINS` en `.env` con los dominios del sitio público (por ejemplo, `https://www.colmedsa.com.ar,https://colmedsa.com.ar`).
- No incluya comodines `*` en producción.
- Mantenga `JWT_SECRET` fuera del repositorio.

## 7) Integración en colmedsa.com.ar

Hay dos opciones:

- Incluir el front completo sirviendo `index.html` desde esta app bajo `api.colmedsa.com.ar` y enlazando desde el sitio principal.
- Integrar vía fetch desde el sitio principal consumiendo los endpoints públicos:
  - `GET https://api.colmedsa.com.ar/cursos`
  - `POST https://api.colmedsa.com.ar/inscripcion_por_id` (payload: `{curso_id, dni, firstname, lastname, email}`)

Asegúrese de que el dominio del sitio figure en `ALLOWED_ORIGINS` para evitar bloqueos CORS.

## 8) Logs y monitoreo

- Revise logs del servicio: `journalctl -u colmedsa-cursos -f`.
- Evite loguear datos sensibles (DNI completo) en nivel INFO.

## 9) Actualizaciones

- Pull de cambios, `pip install -r requirements.txt` si hubo cambios de dependencias.
- `sudo systemctl restart colmedsa-cursos`.

## 10) Checklist rápido

- `.env` completo y seguro
- Servicio activo y puerto local escuchando (8100)
- Nginx con proxy y estáticos cacheados
- CORS correcto (`ALLOWED_ORIGINS`)
- Pruebas: `/cursos`, `/admin/panel` y flujo de inscripción

## 11) Imágenes y variantes (srcset)

- Política: solo dos variantes `-320w` y `-640w` para afiches.
- Backend: genera por defecto `[320, 640]` al subir si `Pillow` está instalado.
- Front: arma `srcset` a partir de esa convención (ver `static/js/main.js`).
- Variables en `.env` (ver `.env.example`):
  - `IMAGE_VARIANTS_ENABLED=true|false`
  - `IMAGE_VARIANTS_WIDTHS=320,640`
- Regenerar variantes en el servidor si fuese necesario:
  ```bash
  . .venv/bin/activate
  python scripts/gen_image_variants.py --input-dir static/uploads --widths 320 640 --quality 82
  ```
- Nginx: se recomienda cachear `/static/` con `Cache-Control: public, max-age=31536000, immutable` (ya sugerido en la sección 5).
