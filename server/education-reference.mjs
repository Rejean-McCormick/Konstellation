/** Use the existing verified PUBLIC catalogue and bundle reader only. */
import { publicKristalsProvider } from './public-kristals.mjs';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export async function educationReference(slug,observation,{provider=publicKristalsProvider}={}){
  if(typeof slug!=='string'||!/^[a-z0-9][a-z0-9._-]{0,100}$/.test(slug)||typeof observation!=='string'||!observation.trim()||observation.length>1000)throw Error('Référence publique et observation requises.');
  const row=(await provider.catalog()).entries.find(e=>e.slug===slug&&e.available);
  if(!row)throw Error('Référence publique indisponible');
  // Verify the actual bytes using the owner's public reader. No private corpus.
  await provider.serve('/kristals-publics/'+row.path);
  return {format:'koa.education-artifact/1',tool:'konstellation',status:'candidate',
    summary:'Référence publique : '+row.slug+' · '+row.revision+' · '+row.sha256+' — Observation à vérifier : '+observation.trim()};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [,,slug,observation,output]=process.argv;
  if(!output||!output.endsWith('.json'))throw Error('Usage : node server/education-reference.mjs slug "observation" sortie.json');
  writeFileSync(output,JSON.stringify(await educationReference(slug,observation),null,2)+'\n',{flag:'wx'});
}
