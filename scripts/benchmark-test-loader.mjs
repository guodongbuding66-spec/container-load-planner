// Minimal extension resolution for pure TypeScript modules under Node >=22.13.
// No mocks or replacement solver implementation are used.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function resolve(specifier, context, next) {
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const u = new URL(specifier, context.parentURL);
    if (!existsSync(fileURLToPath(u)) && existsSync(fileURLToPath(u)+'.ts')) return next(u.href+'.ts', context);
  }
  return next(specifier, context);
}
