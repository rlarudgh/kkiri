// Server-only segment: the admin console never calls the API from the browser.
export { type ActionResult, adminApi, adminRead, adminWrite, publicApi } from './server';
