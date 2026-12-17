// Test helper: lets node (strip-types) resolve the '.js' import specifiers of the TypeScript sources to their '.ts' files.
import { register } from 'node:module'
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  try { return await next(specifier, context) } catch (error) {
    if (/^\\.{1,2}\\/.*\\.js$/.test(specifier)) return next(specifier.replace(/\\.js$/, '.ts'), context)
    throw error
  }
}`), import.meta.url)
