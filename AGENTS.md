# Reglas del repo (público)

Este repositorio es **público**. Cualquier secreto que llegue a un commit se considera filtrado.

- Ninguna clave, token, contraseña ni URL con credenciales en el código. Todo sale de variables de entorno.
- `.env` nunca se sube; las variables nuevas se documentan en `.env.example` sin valor.
- Al navegador sólo llegan claves públicas (publishable/anon de Supabase). La `service_role` y cualquier clave secreta, sólo en código de servidor.
- El hook `.githooks/pre-commit` corre gitleaks y bloquea `.env`. No se desactiva ni se usa `--no-verify`.
- Si un secreto llega a un commit: se rota la clave primero; reescribir el historial no basta.
- Textos de la interfaz en español neutro; identificadores del código en inglés.
