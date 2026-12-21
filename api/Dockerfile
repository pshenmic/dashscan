FROM node:24-alpine AS build
WORKDIR /app
COPY yarn.lock /app/yarn.lock
COPY package.json /app/package.json
COPY index.ts /app/index.ts
COPY tsconfig.json /app/tsconfig.json
COPY src /app/src
COPY scripts /app/scripts

# RUN apk add git
RUN yarn
RUN yarn build
RUN yarn geoip

# Revalidate the release metadata even when the API source hasn't changed.
ADD https://api.github.com/repos/dashpay/docs/releases/latest /tmp/docs-release.json
RUN yarn docs /tmp/docs-release.json

FROM node:20-alpine AS api
WORKDIR /app
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/dist /app
COPY --from=build /app/geoip /app/geoip
COPY --from=build /app/docs-index /app/docs-index
CMD ["node", "index.js"]
