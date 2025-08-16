-- Migración inicial
-- Crea tabla administrativa de cursos y agrega índice UNIQUE a matriculaciones

BEGIN;

-- Catálogo de cursos administrados por nuestra app
CREATE TABLE IF NOT EXISTS public.tbl_cursos_admin (
  id SERIAL PRIMARY KEY,
  titulo VARCHAR(255) NOT NULL,
  modulo VARCHAR(100),
  fecha DATE NOT NULL,
  modalidad VARCHAR(50) NOT NULL CHECK (modalidad IN ('Presencial','Virtual','Presencial y Virtual')),
  lugar VARCHAR(255),
  direccion VARCHAR(255),
  afiche_url TEXT,
  programa_url TEXT,
  inscripcion_habilitada BOOLEAN NOT NULL DEFAULT TRUE,
  shortname VARCHAR(50) NOT NULL UNIQUE,
  creado_en TIMESTAMP NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tbl_cursos_admin_habilitada ON public.tbl_cursos_admin (inscripcion_habilitada);
CREATE INDEX IF NOT EXISTS idx_tbl_cursos_admin_fecha ON public.tbl_cursos_admin (fecha);

-- Idempotencia de inscripciones a nivel DB
-- Solo crear el índice si existe la tabla base (evita fallar en entornos sin esa tabla)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'tbl_matriculaciones'
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_tbl_matriculaciones_short_user
      ON public.tbl_matriculaciones (shortname, username);
  END IF;
END
$$;

COMMIT;

