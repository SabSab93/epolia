import { createApp } from './app.ts';
import { readConfig } from './config/env.ts';

const config = readConfig(process.env);
createApp().listen(config.port, '127.0.0.1', (error) => {
  if (error) {
    console.error('Unable to start the Admin server');
    process.exitCode = 1;
    return;
  }
  console.log('Admin server listening on port ' + config.port);
});
