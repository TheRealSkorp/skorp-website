# Serves the static site with Caddy. Railway sets $PORT at runtime.
FROM caddy:2.8-alpine

COPY index.html styles.css script.js favicon.svg /srv/
COPY images /srv/images

EXPOSE 8080
CMD ["sh", "-c", "caddy file-server --root /srv --listen :${PORT:-8080}"]
