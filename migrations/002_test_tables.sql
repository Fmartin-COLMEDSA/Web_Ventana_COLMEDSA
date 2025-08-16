-- Tablas de PRUEBA para desarrollo sin tocar datos reales
-- Crea copias mínimas compatibles para probar inscripciones y creación de usuarios tipo W

BEGIN;

-- Copia mínima de tbl_usuarios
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

-- Copia mínima de tbl_matriculaciones
CREATE TABLE IF NOT EXISTS public.tbl_matriculaciones_test (
    shortname VARCHAR,
    username VARCHAR,
    rol VARCHAR
);

-- Índice UNIQUE para evitar duplicados en test también
CREATE UNIQUE INDEX IF NOT EXISTS uq_tbl_matriculaciones_test_short_user
  ON public.tbl_matriculaciones_test (shortname, username);

COMMIT;
