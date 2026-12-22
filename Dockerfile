# Serves the static site with Caddy. Railway sets $PORT at runtime.
FROM caddy:2.8-alpine

COPY index.html styles.css script.js favicon.svg /srv/
COPY Caddyfile /etc/caddy/Caddyfile
COPY images /srv/images
COPY css /srv/css
COPY js /srv/js
COPY fonts /srv/fonts
COPY vendor /srv/vendor

EXPOSE 8080
