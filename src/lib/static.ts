import { fill } from './tokens';

const files = import.meta.glob('/src/content/static/*', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

/** Read a template from src/content/static and fill its %%tokens%%. */
export const staticFile = (name: string): string => fill(files[`/src/content/static/${name}`]);
