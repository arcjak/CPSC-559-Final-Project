const { defineConfig } = require('vite');
module.exports = defineConfig({
  server: { host: '127.0.0.1', proxy: { '/rpc': {
    target: 'http://127.0.0.1:7545', rewrite: () => '/', changeOrigin: true
  } } }
});
