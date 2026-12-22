import { proposePinFormat } from '../src/format-repair.mjs';
import { tirionProvider } from '../src/provider.mjs';
if (import.meta.main) {
  try {
    const [root,...extra]=process.argv.slice(2);
    if (!root || extra.length) throw new Error('Expected checkout');
    const result=await proposePinFormat({root,model:tirionProvider()});
    console.log(JSON.stringify(result,null,2));
    if(result.verdict!=='SKIP')process.exitCode=2;
  } catch {
    console.error('Format inspection failed; use a trusted checkout with an exact runtime pin.');
    process.exitCode=1;
  }
}
