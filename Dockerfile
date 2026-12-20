FROM nginx:stable-alpine@sha256:<digest-mu>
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
COPY site ./site
COPY app ./app
COPY gallery ./gallery
COPY guide ./guide
COPY about ./about
COPY index.html favicon.svg robots.txt sitemap.xml ./

EXPOSE 80