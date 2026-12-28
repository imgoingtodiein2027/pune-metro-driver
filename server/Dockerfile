FROM node:22-alpine
WORKDIR /app
COPY . .
ENV PORT=8080
ENV QUIET=1
EXPOSE 8080
CMD ["node", "server/cluster.js"]
