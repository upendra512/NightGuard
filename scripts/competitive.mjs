import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tirionProvider } from '../src/provider.mjs';
import { proposePinFormat } from '../src/format-repair.mjs';
import { investigatePortfolio } from '../src/portfolio.mjs';

const model = tirionProvider();
const root = mkdtempSync(join(tmpdir(),'ng-live-format-'));
try {
  writeFileSync(join(root,'.nvmrc'),'22.18.0');
  writeFileSync(join(root,'package.json'),JSON.stringify({engines:{node:'>=22.18.0'}}));
  const format = await proposePinFormat({root,model});
  console.log(JSON.stringify({event:'format-receipt',result:format}));
  if(readFileSync(join(root,'.nvmrc'),'utf8')!=='22.18.0')throw Error('Fixture mutated');
  const targets = JSON.parse(readFileSync(new URL('../examples/portfolio.json',import.meta.url),'utf8'));
  const portfolio = await investigatePortfolio({targets,model});
  console.log(JSON.stringify({event:'portfolio-receipt',result:portfolio}));
  if(format.verdict!=='PROPOSE' || portfolio.rows.length!==2 ||
    portfolio.rows[1].decision!=='REVIEW' || portfolio.rows[0].decision!=='KEEP')process.exitCode=2;
} finally {rmSync(root,{recursive:true,force:true});}
