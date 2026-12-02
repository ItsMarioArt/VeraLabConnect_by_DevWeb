// PM2: mantiene viva la API y la reinicia si se cae. La configuración sale de backend/.env.
// Uso: pm2 startOrReload deploy/ecosystem.config.cjs --update-env
module.exports = {
  apps: [
    {
      name: 'veralab-api',
      cwd: '/srv/veralab/app/backend',
      script: 'src/server.js',
      exec_mode: 'fork',
      instances: 1,
      env: { NODE_ENV: 'production' },
      max_memory_restart: '400M',
      kill_timeout: 10000,
      time: true,
    },
  ],
};
