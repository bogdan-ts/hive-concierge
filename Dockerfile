from node:26.14.0-bookworm-slim as build
workdir /app
run npm install -g pnpm@12.26.0
copy package.json pnpm-lock.yaml pnpm-workspace.yaml ./
run pnpm install --frozen-lockfile
copy tsconfig*.json ./
copy src ./src
run pnpm build && pnpm prune --prod

from node:26.14.0-bookworm-slim
workdir /app
env NODE_ENV=production HOST=0.0.0.0
copy --from=build --chown=node:node /app/node_modules ./node_modules
copy --from=build --chown=node:node /app/dist ./dist
copy --chown=node:node package.json ./
copy --chown=node:node db ./db
user node
expose 3000
cmd ["node", "dist/server.js"]
