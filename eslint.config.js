import js from '@eslint/js';
import a11y from 'eslint-plugin-jsx-a11y';
import ts from 'typescript-eslint';

const sinks = ['innerHTML','outerHTML','dangerouslySetInnerHTML','insertAdjacentHTML','srcdoc','srcDoc','write','writeln','eval','Function'];
const syntax = sinks.flatMap(name => [
  "MemberExpression[property.name='"+name+"']",
  "MemberExpression[property.value='"+name+"']",
  "JSXAttribute[name.name='"+name+"']",
  "Property[key.name='"+name+"']",
  "Property[key.value='"+name+"']",
]).map(selector => ({selector, message:'Use safe DOM construction and text nodes.'}));

function boundary(files, blocked, globals = []) {
  return {
    files: [files],
    rules: {
      'no-restricted-imports': ['error', {patterns: [{group: blocked, message:'Respect the workspace boundary.'}]}],
      'no-restricted-globals': ['error', 'eval', 'Function', ...globals],
      'no-restricted-syntax': ['error', ...syntax,
        {selector:'ImportExpression', message:'Use static imports inside the extension workspace.'},
        ...globals.map(name => ({selector:"MemberExpression[property.name='"+name+"']",message:'Unavailable in this layer.'})),
      ],
    },
  };
}

export default [
  {ignores:['**/dist/**','**/coverage/**']},
  js.configs.recommended,
  ...ts.configs.recommended,
  {files:['**/*.{ts,tsx,js,mjs}'],rules:{
    'no-eval':'error','no-implied-eval':'error','no-new-func':'error',
    'no-restricted-syntax':['error',...syntax],
  }},
  {...a11y.flatConfigs.recommended,files:['**/*.tsx']},
  boundary('packages/shared/src/**/*.{ts,tsx}', ['@dcs/browser','**/browser/**','react','react-dom','idb','chrome','@dcs/app','@dcs/extension','**/apps/**','@radix-ui/**','@tanstack/**','d3*','recharts','chart.js'], ['chrome','window','document','indexedDB']),
  boundary('packages/browser/src/**/*.{ts,tsx}', ['react','react-dom','@dcs/app','@dcs/extension','**/apps/**']),
  boundary('apps/app/src/**/*.{ts,tsx}', ['@dcs/extension','**/extension/**']),
  boundary('apps/extension/src/**/*.{ts,tsx}', ['react','react-dom','@dcs/app','**/app/**','@radix-ui/**']),
];
