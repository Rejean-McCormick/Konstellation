import fs from 'node:fs';
import {loadCurrentReader} from '../../server/integrations/current-native.mjs';
import {Engine} from '../../server/engine.mjs';
import {loadLenses} from '../../server/index.mjs';
import assert from 'node:assert/strict';
const [file,seal,report]=process.argv.slice(2);
const reader=await loadCurrentReader(file,seal),langs=['fr','en','es','it','fi','de'];
const result={format:'konstellation.current-native-audit/1',publication_authorized:false,qualification:'NOT_EVALUATED',registry_digest:reader.manifest.registry_digest,manifest_sha256:seal,repositories:45,kristals:127,scopes:0,graph_scopes:0,native_scopes:0,raw_artifacts_checked:0,graph_assertions:0,omitted_assertions:0,by_locale:Object.fromEntries(langs.map(l=>[l,{graph:0,native:0,selected:0,missing:0,fallback_en:0}])),browser_tested:false};
for(const l of langs)assert.equal(reader.items(l).length,127);
for(const [i,r] of reader.manifest.members.entries()){
  try{
    for(const l of langs){
      const n=reader.native(r.id,l);
      if(r.kind==='graph'){
        const pack=reader.graphPack(r.id,l),engine=new Engine(pack),lenses=loadLenses(engine,false),boot=engine.bootstrap(lenses),c=pack.integration.c1;
        assert.equal(boot.entities.length,pack.entities.length);assert.equal(c.declared_assertions,c.assertion_count+c.omitted);
        assert.equal(c.source.revision,r.revision);
        const q={schemaVersion:'0.2',context:boot.context,selection:{entityType:'kristal_entity',filters:[],links:[]},order:'entity_id_asc',pageSize:24};
        const res=engine.query(q);assert.equal(res.total.value,pack.entities.length);
        if(c.entrypoint){
          const view=engine.constellation({focus:{kind:'entity',id:c.entrypoint.id},context:boot.context,lensRef:lenses[0].id,limit:8,c1Neighbors:true,neighborOffset:0,neighborRelation:null,neighborDirection:'all'},lenses);
          assert(view.neighborPage.total>0);assert.equal(view.center.label,engine.entities.get(c.entrypoint.id).label);
        }
        result.graph_scopes++;result.by_locale[l].graph++;
        result.by_locale[l].selected+=c.coverage.selected;result.by_locale[l].missing+=c.coverage.missing;
        result.by_locale[l].fallback_en+=pack.entities.filter(e=>l!=='en'&&e.c1Presentation.selected?.locale==='en').length;
        if(l==='fr'){result.graph_assertions+=c.declared_assertions;result.omitted_assertions+=c.omitted;}
      }else{assert.equal(n.kind,'native');result.native_scopes++;result.by_locale[l].native++;}
      if(l==='fr')for(const d of n.items){const b=reader.artifact(r.id,l,d.index,0);assert.equal(b.sha256,d.sha256);result.raw_artifacts_checked++;}
      result.scopes++;
    }
    console.log('AUDIT '+(i+1)+'/127 '+r.id+' '+result.scopes+'/762 scopes');
  }catch(e){throw new Error('Scope refused: '+r.id+' ('+result.scopes+'/762): '+e.message,{cause:e});}
}
assert.equal(result.graph_scopes,462);assert.equal(result.native_scopes,300);assert.equal(result.scopes,762);
fs.writeFileSync(report,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result,null,2));
