import { extname } from 'node:path';

export type SourceLanguage = 'csharp' | 'javascript' | 'typescript' | 'vue' | 'sql' | 'json' | 'yaml' | 'xml' | 'markdown' | 'text' | 'unknown';
/** Classification is a filename hint, never a syntax or content validation. */
export function classifySource(identity: string): SourceLanguage {
  const ext = extname(identity).toLowerCase();
  switch (ext) {
    case '.cs': return 'csharp';
    case '.js': case '.jsx': case '.mjs': case '.cjs': return 'javascript';
    case '.ts': case '.tsx': case '.mts': case '.cts': return 'typescript';
    case '.vue': return 'vue';
    case '.sql': return 'sql';
    case '.json': return 'json';
    case '.yaml': case '.yml': return 'yaml';
    case '.xml': case '.csproj': return 'xml';
    case '.md': return 'markdown';
    case '.txt': case '.sln': return 'text';
    default: return 'unknown';
  }
}
