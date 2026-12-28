module.exports = {
  apps: [
    {
      name: 'pune-metro-server',
      script: './server/cluster.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '2G',
      env: {
        NODE_ENV: 'production',
        PORT: 8080,
        WORKERS: 4,
        QUIET: 1,
        MAX_PER_IP: 64
      }
    }
  ]
};
