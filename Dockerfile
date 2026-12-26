FROM scratch AS site
COPY index.html style.css manifest.webmanifest /www/
COPY gallery/ /www/gallery/
COPY src/ /www/src/
COPY icons/ /www/icons/
COPY docs/ /www/docs/

# Only reachable by a trusted reverse proxy in the same pod.
FROM python:3.12-slim AS studio
COPY --from=site /www/ /www/
COPY server.py projects.py /app/
USER 10001:10001
CMD ["python", "-B", "/app/server.py"]

FROM nginx:alpine AS static
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=site /www/ /usr/share/nginx/html/
COPY sw.js /usr/share/nginx/html/
EXPOSE 80
