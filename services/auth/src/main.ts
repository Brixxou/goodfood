import 'reflect-metadata';
import { creerApplication } from './app.js';
import { CONFIGURATION, Configuration } from './configuration.js';

const app = await creerApplication();
const { port } = app.get<Configuration>(CONFIGURATION);
await app.listen(port);
