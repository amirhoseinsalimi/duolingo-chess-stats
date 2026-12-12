import { ESLint } from 'eslint';
import { expect, it } from 'vitest';

it('rejects unsafe sinks and cross-layer imports', async () => {
  const lint = new ESLint();
  for (const [filePath, code] of [
    ['packages/shared/src/example.ts', "import 'react';"],
    ['packages/shared/src/example.ts', "import 'idb';"],
    ['apps/app/src/example.ts', "import '../../extension/src/worker';"],
    ['apps/extension/src/example.ts', "import 'react-dom/client';"],
    ['apps/app/src/example.tsx', 'document.body.innerHTML = "";'],
    ['apps/app/src/example.tsx', 'const node = <div dangerouslySetInnerHTML={{__html:""}}/>; void node;'],
    ['apps/app/src/example.tsx', 'const node = <img src="local.png"/>; void node;'],
  ] as const) {
    const [result] = await lint.lintText(code,{filePath});
    expect(result?.messages.some(m => m.ruleId?.startsWith('no-restricted') ||
      m.ruleId === 'jsx-a11y/alt-text'), code).toBe(true);
  }
});
