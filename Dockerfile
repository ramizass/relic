FROM nginx:stable-alpine
LABEL org.opencontainers.image.source="https://github.com/ramizass/relic"

# Pull in security fixes released after the base image was built
RUN apk upgrade --no-cache

# NGINX configuration
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# App files, rarely-changing first so the layer cache helps the most
WORKDIR /usr/share/nginx/html
COPY libs ./libs
COPY fonts ./fonts
COPY projects ./projects
COPY css ./css
COPY js ./js
COPY index.html ./

EXPOSE 80