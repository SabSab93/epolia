import { readConfig } from './config/env.ts';
import { createServerApp } from './runtime.ts';

const { port } = readConfig(process.env);
createServerApp(process.env).listen(port, '127.0.0.1', (error) => {
  if (error) {
    console.error('Unable to start the Admin server');
    process.exitCode = 1;
    return;
  }
  console.log('Admin server listening on port ' + port);
});
