"""
Aplicación FastAPI principal.
Mantener el código limpio, legible y bien comentado.
"""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
import os
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from dotenv import load_dotenv

# Cargar variables de entorno desde .env antes de importar routers u otros módulos
load_dotenv()

# Routers (se importan después de definir app para claridad)
from .routes import cursos as cursos_routes
from .routes import inscripciones as inscripciones_routes
from .routes import admin as admin_routes

app = FastAPI(title="COLMEDSA - Portal de Cursos", version="0.1.0")

# CORS configurable por entorno (ALLOWED_ORIGINS separadas por coma)
# Ejemplo en producción: ALLOWED_ORIGINS=https://www.colmedsa.com.ar,https://colmedsa.com.ar
allowed_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static & Templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# Enrutadores principales
app.include_router(cursos_routes.router, prefix="", tags=["Cursos"])
app.include_router(inscripciones_routes.router, prefix="", tags=["Inscripciones"])
app.include_router(admin_routes.router, prefix="/admin", tags=["Admin"])


@app.get("/health", tags=["Health"])  # Endpoint de verificación rápida
def health_check():
    """Devuelve OK si la app está viva."""
    return {"status": "ok"}


@app.get("/")
def home(request: Request):
    """Página principal (catálogo público)."""
    return templates.TemplateResponse("index.html", {"request": request})


@app.get("/admin/panel", tags=["Admin Panel"])
def admin_panel(request: Request):
    """Panel de administración (UI)."""
    return templates.TemplateResponse("admin.html", {"request": request})

