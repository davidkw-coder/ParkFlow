import SwaggerParser from '@apidevtools/swagger-parser';
import { fileURLToPath } from 'node:url';

const spec = await SwaggerParser.validate(fileURLToPath(new URL('../docs/openapi.yaml', import.meta.url)));
const requiredRoutes = {
  '/health': ['get'],
  '/auth/login': ['post'],
  '/auth/register': ['post'],
  '/auth/me': ['get'],
  '/auth/logout': ['post'],
  '/facilities': ['get', 'post'],
  '/facilities/{id}': ['get', 'put'],
  '/facilities/{id}/status': ['patch'],
  '/slots': ['get', 'post'],
  '/slots/availability': ['get'],
  '/slots/{id}': ['get', 'put'],
  '/slots/{id}/status': ['patch'],
  '/vehicles': ['get', 'post'],
  '/vehicles/{id}': ['get'],
  '/sessions/active': ['get'],
  '/sessions/search': ['get'],
  '/sessions/{id}': ['get'],
  '/sessions/{id}/checkout': ['post'],
  '/payments': ['get', 'post'],
  '/payments/{id}': ['get'],
  '/payments/{id}/receipt': ['get'],
  '/payments/{id}/confirm': ['post'],
  '/payments/{id}/void': ['post'],
  '/dashboard/overview': ['get'],
  '/reports/revenue': ['get'],
  '/reports/sessions': ['get'],
  '/reports/vehicles': ['get'],
  '/reports/occupancy': ['get'],
  '/audit-logs': ['get'],
};

for (const [route, methods] of Object.entries(requiredRoutes)) {
  if (!spec.paths[route]) throw new Error(`OpenAPI is missing route ${route}.`);
  for (const method of methods) {
    if (!spec.paths[route][method]) throw new Error(`OpenAPI is missing ${method.toUpperCase()} ${route}.`);
    if (!Object.keys(spec.paths[route][method].responses ?? {}).length) {
      throw new Error(`${method.toUpperCase()} ${route} has no documented responses.`);
    }
  }
}

console.log(`OpenAPI ${spec.openapi}: valid, ${Object.keys(requiredRoutes).length} paths and ${Object.values(requiredRoutes).flat().length} operations checked.`);
