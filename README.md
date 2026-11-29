# Nexo

Plataforma privada donde un grupo registra **oportunidades** (dolores, necesidades u oportunidades de negocio) y las **ideas** (apps, sistemas, negocios o proyectos) que podrían aprovecharlas.

- **Página:** React + Vite + Tailwind, publicada en GitHub Pages.
- **Datos, acceso y tiempo real:** Supabase. El acceso es con código de 6 dígitos por correo, solo para correos autorizados.
- **Seguridad:** toda la autorización se valida en la base de datos con reglas de acceso por fila (`supabase/01_esquema.sql`). La clave pública de Supabase es segura en el navegador; ninguna clave privada está en este repositorio.

## Desarrollo

```bash
npm install
npm run dev
```

Requiere un archivo `.env.local` (no se sube al repositorio) con:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

## Publicación

Cada cambio en `main` se publica solo con GitHub Actions (`.github/workflows/publicar.yml`). Los dos valores anteriores se guardan como secretos del repositorio.
