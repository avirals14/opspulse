import { createApp } from './app.js';

const port = Number(process.env.PORT || 3001);
const server = createApp().listen(port, '0.0.0.0', () => {
  console.log('OpsPulse API and server listening on port ' + port);
});
server.on('error', error => { console.error(error); process.exitCode = 1; });
