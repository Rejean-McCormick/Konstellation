<script>
  import { onMount } from 'svelte';
  import { installAccessibility } from '../lib/koa-accessibility.mjs';
  import { words, display, searchEntries, neighborhood as findNeighborhood, previewEdges } from '../lib/c1-v11-navigation.mjs';
  let catalog=null, dataset='', locale='', view=null, selected=null, query='', error='', busy=false, token='';
  let page=null, detail=null, generation=0, paged=false, appliedQuery='', offset=0, history=[];
  const PAGE=100;
  $: t=words(locale);
  $: matches=paged?[]:searchEntries(view?.presentation||[],query);
  $: entries=paged?(view?.presentation||[]):matches.slice(offset,offset+PAGE);
  $: neighborhood=paged?(detail?.assertions||[]):selected&&view?findNeighborhood(view.assertions,selected):[];
  $: presentations=Object.fromEntries([...(view?.presentation||[]),...(detail?.presentation||[])].map(p=>[p.semantic_id,p]));
  $: edges=selected?previewEdges(neighborhood,selected):[];
  $: current=selected?presentations[selected]:null;
  $: chosen=display(current,selected||'',locale);
  $: listPage=paged?page:{offset,limit:PAGE,total:matches.length};
  function txt(index,id){return display(index[id],id,locale);}
  function languageName(l){return ({fr:'Français',en:'English',es:'Español',it:'Italiano',fi:'Suomi',de:'Deutsch'})[l]||l;}
  function count(n,l){return Number(n).toLocaleString(l||'fr');}
  async function request(url){
    const r=await fetch(url,{headers:token?{Authorization:`Bearer ${token}`}:{},cache:'no-store'});
    const j=await r.json();if(!r.ok)throw Error(j.error?.message||words(locale).error);return j;
  }
  async function start(){busy=true;error='';try{catalog=await request('/api/v11/catalog');dataset=catalog.datasets[0]?.id||'';locale=catalog.datasets[0]?.locales[0]||'';if(dataset)await refresh();}
    catch(e){error=e.message;}finally{busy=false;}}
  function chooseDataset(event){query='';history=[];dataset=event.currentTarget.value;const langs=catalog.datasets.find(d=>d.id===dataset)?.locales||[];if(!langs.includes(locale))locale=langs[0]||'';refresh();}
  function chooseLocale(event){locale=event.currentTarget.value;refresh(0,selected);}
  function params(extra={}){return new URLSearchParams({dataset,locale,...extra}).toString();}
  async function refresh(startOffset=0,keep=null){
    if(!dataset||!locale)return;if(startOffset===0)appliedQuery=query;const run=++generation;busy=true;error='';view=null;selected=null;detail=null;page=null;offset=startOffset;
    paged=catalog.datasets.find(d=>d.id===dataset)?.access_mode==='mesh-paged/1';
    try{const next=await request(paged?`/api/v11/page?${params({q:appliedQuery,offset:startOffset})}`:`/api/v11/view?${params()}`);
      if(run!==generation)return;view=next;page=next.page||null;if(keep)await chooseEntity(keep,0,false);
    }catch(e){if(run===generation)error=e.message;}finally{if(run===generation)busy=false;}}
  async function chooseEntity(id,startOffset=0,remember=true){
    if(!id)return;if(!paged&&!view?.presentation.some(p=>p.semantic_id===id&&p.kind==='entity'))return;
    if(remember&&selected&&selected!==id)history=[...history.slice(-49),selected];selected=id;
    if(!paged)return;const run=++generation;busy=true;detail=null;error='';
    try{const next=await request(`/api/v11/mesh-neighborhood?${params({id,offset:startOffset})}`);if(run===generation)detail=next;}
    catch(e){if(run===generation)error=e.message;}finally{if(run===generation)busy=false;}}
  function goBack(){const id=history[history.length-1];if(id){history=history.slice(0,-1);chooseEntity(id,0,false);}}
  function changePage(n){if(paged)refresh(n,selected);else offset=n;}
  function submitSearch(){if(paged)refresh(0,selected);else offset=0;}
  $: if (typeof document !== 'undefined') document.documentElement.lang = locale || 'fr';
  onMount(installAccessibility);
  onMount(start);
</script>
<svelte:head><title>{t.title} — Konstellation</title></svelte:head>
<main class="v11-shell" lang={locale||'fr'}>
  <header><a href="http://127.0.0.1:47653/" target="_blank" rel="noopener noreferrer" aria-label={locale.startsWith('en') ? 'Open Wormhole' : 'Ouvrir Wormhole'} title={locale.startsWith('en') ? 'Open Wormhole' : 'Ouvrir Wormhole'}><img src="/brand-logo.svg" alt="" width="54" height="34" /></a><a href="/">← {t.back}</a><h1>{t.title}</h1></header>
  <p class="private">{t.private} · {t.candidate} ≠ {t.accepted}</p>
  {#if !catalog}<section><label for="v11-token">{t.token}</label><input id="v11-token" type="password" bind:value={token} autocomplete="off"/><button type="button" on:click={start} disabled={busy}>{t.open}</button></section>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if catalog}
    <section class="controls">
      <label for="v11-dataset">{t.dataset}</label><select id="v11-dataset" value={dataset} on:change={chooseDataset} disabled={busy}>{#each catalog.datasets as d}<option value={d.id}>{d.title}</option>{/each}</select>
      <label for="v11-locale">{t.language}</label><select id="v11-locale" value={locale} on:change={chooseLocale} disabled={busy}>{#each catalog.datasets.find(d=>d.id===dataset)?.locales||[] as l}<option value={l}>{languageName(l)}</option>{/each}</select>
      <button type="button" on:click={()=>refresh(0,selected)} disabled={busy}>{t.refresh}</button>
    </section>
  {/if}
  {#if busy}<p role="status">{t.loading}</p>{/if}
  {#if view}
    <div class="metrics">
      <div><strong>{count(view.totals?.identities??view.presentation.length,locale)}</strong> {t.total}</div>
      <div><strong>{count(view.totals?.assertions??view.assertions.length,locale)}</strong> {t.relationsTotal}</div>
      {#if view.external_observation_counts}<div><strong>{count(view.external_observation_counts.selected,locale)}</strong> {t.selected}</div>{/if}
    </div>
    <details class="diagnostics"><summary>{t.technical}</summary><p>Namespace: {view.source.namespace_id} · Graph: {view.source.graph_id} · Framework: {view.source.framework_version}</p><p>Native: {view.requested_locale} · direct: {view.coverage_counts.direct} · fallback: {view.coverage_counts.fallback} · missing: {view.coverage_counts.missing}</p>{#if view.external_observation_counts}<p>External: {view.external_requested_locale} · missing: {view.external_observation_counts.missing} · publication_authorized: false · canonical_admission: false</p>{/if}</details>
    <section class="layout">
      <div class="entities"><h2>{t.entities}</h2><form class="search" on:submit|preventDefault={submitSearch}><label for="v11-search">{t.search}</label><input id="v11-search" type="search" maxlength="160" bind:value={query} on:input={()=>{if(!paged)offset=0;}}/><button type="submit" disabled={busy}>{t.searchAction}</button></form>
      <ul>{#each entries as item (item.semantic_id)}<li><button class:selected={selected===item.semantic_id} type="button" aria-pressed={selected===item.semantic_id} disabled={busy} on:click={()=>chooseEntity(item.semantic_id)}><span class:fallback={display(item,item.semantic_id,locale).fallback}>{display(item,item.semantic_id,locale).term}</span>{#if display(item,item.semantic_id,locale).fallback}<small> [{display(item,item.semantic_id,locale).locale.toUpperCase()}]</small>{:else if display(item,item.semantic_id,locale).source==='missing'}<small> · {t.missing}</small>{/if}</button></li>{/each}</ul>
      {#if !entries.length}<p>{t.empty}</p>{/if}
      {#if listPage}<p role="status">{count(listPage.total,locale)} {t.results} · {listPage.total?listPage.offset+1:0}–{Math.min(listPage.offset+listPage.limit,listPage.total)}</p><div class="buttons"><button type="button" disabled={busy||listPage.offset===0} on:click={()=>changePage(listPage.offset-listPage.limit)}>{t.previous}</button><button type="button" disabled={busy||listPage.offset+listPage.limit>=listPage.total} on:click={()=>changePage(listPage.offset+listPage.limit)}>{t.next}</button></div>{/if}
      </div>
      <div class="entity-detail"><h2>{t.detail}</h2>
      {#if history.length}<button type="button" disabled={busy} on:click={goBack}>← {t.history}</button>{/if}
      {#if selected&&(!paged||detail)}
        <h3 aria-live="polite" class:fallback={chosen.fallback}>{chosen.term}{#if chosen.fallback} [{chosen.locale.toUpperCase()}]{/if}</h3>
        {#if current?.external_observation?.term}<p class="origin">{t.reference}: {current.external_observation.external_id} · {current.external_observation.mapping_status==='candidate'?t.candidate:t.accepted} · {chosen.source==='R7_INTERNAL_ATTESTED_TERM_NOT_PREFERRED_LABEL'?t.r7:chosen.fallback?t.fallback:t.direct} · {chosen.locale}</p>{/if}
        <details class="diagnostics"><summary>{t.technical}</summary><p>{selected} · {t.native}: {current?.lexical?.term||t.missing}</p>{#if current?.external_observation}<p>{current.external_observation.external_id} · {current.external_observation.mapping_status} · {current.external_observation.status} · {current.external_observation.relation}</p>{/if}{#if current?.accepted_external_exact}<p>accepted exactMatch: {current.accepted_external_exact.system} {current.accepted_external_exact.id}</p>{/if}</details>
        {#if edges.length}<h3>{t.graph}</h3><p class="origin">{t.graphLimit} ({edges.length})</p><div class="graph" role="group" aria-label={t.graph}>
          {#each edges as edge (edge.id)}<div class="edge"><span class="focus-node" class:fallback={chosen.fallback}>{chosen.term}{#if chosen.fallback} [{chosen.locale.toUpperCase()}]{/if}</span><span class="predicate" class:fallback={txt(presentations,edge.predicate).fallback}>{edge.direction==='out'?'→':'←'} {txt(presentations,edge.predicate).term}{#if txt(presentations,edge.predicate).fallback} [{txt(presentations,edge.predicate).locale.toUpperCase()}]{/if}</span><button class:fallback={txt(presentations,edge.target).fallback} type="button" disabled={busy} on:click={()=>chooseEntity(edge.target)}>{txt(presentations,edge.target).term}{#if txt(presentations,edge.target).fallback} [{txt(presentations,edge.target).locale.toUpperCase()}]{/if}</button></div>{/each}
        </div>{/if}
        <h3>{t.relations} ({count(paged?detail.page.total:neighborhood.length,locale)})</h3>
        <ul class="assertions">{#each neighborhood as a (a.id)}<li>
          <div class="statement"><button class:fallback={txt(presentations,a.subject).fallback} type="button" disabled={busy} on:click={()=>chooseEntity(a.subject)}>{txt(presentations,a.subject).term}{#if txt(presentations,a.subject).fallback} [{txt(presentations,a.subject).locale.toUpperCase()}]{/if}</button><span class:fallback={txt(presentations,a.predicate).fallback}> → {txt(presentations,a.predicate).term}{#if txt(presentations,a.predicate).fallback} [{txt(presentations,a.predicate).locale.toUpperCase()}]{/if} :</span>
          {#if a.object.kind==='entity'}<button class:fallback={txt(presentations,a.object.id).fallback} type="button" disabled={busy} on:click={()=>chooseEntity(a.object.id)}>{txt(presentations,a.object.id).term}{#if txt(presentations,a.object.id).fallback} [{txt(presentations,a.object.id).locale.toUpperCase()}]{/if}</button>{:else}<span>{typeof a.object.value==='object'?JSON.stringify(a.object.value):String(a.object.value)}</span>{/if}</div>
          <details><summary>{t.source} · {a.sources.length}</summary><p>{t.assertion}: {a.id} · {a.subject} · {a.predicate}</p><p>{a.sources.join(', ')||t.unknown}</p>{#if a.qualifiers?.length}<p>{t.qualifiers}: {JSON.stringify(a.qualifiers)}</p>{/if}{#if a.object.kind!=='entity'}<p>{JSON.stringify(a.object)}</p>{/if}</details>
        </li>{/each}</ul>
        {#if !neighborhood.length}<p>{t.noRelations}</p>{/if}
        {#if paged&&detail?.page}<div class="buttons"><button type="button" disabled={busy||detail.page.offset===0} on:click={()=>chooseEntity(selected,detail.page.offset-detail.page.limit,false)}>{t.previous}</button><button type="button" disabled={busy||detail.page.offset+detail.page.limit>=detail.page.total} on:click={()=>chooseEntity(selected,detail.page.offset+detail.page.limit,false)}>{t.next}</button></div>{/if}
      {:else}<p>{t.select}</p>{/if}
      </div>
    </section>
  {/if}
</main>
<style>
  .v11-shell{max-width:1380px;margin:0 auto;padding:1.5rem;font-family:system-ui,sans-serif;line-height:1.5}
  header,.controls,.buttons,.statement{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
  h1,h2,h3{line-height:1.2}h1{font-size:1.65rem}h2{font-size:1.2rem}h3{font-size:1.05rem}
  .private{border-left:4px solid #93713b;padding:.6rem .85rem;font-weight:600}
  section{border:1px solid #bcc8c1;border-radius:10px;padding:1rem;margin:1rem 0}
  label{font-weight:600}input,select,button{padding:.5rem;max-width:100%;font:inherit}button{cursor:pointer}button:disabled{cursor:default}
  .metrics{display:flex;flex-wrap:wrap;gap:1rem}.metrics div{border:1px solid #bcc8c1;border-radius:8px;padding:.7rem 1rem}.metrics strong{font-size:1.2rem}
  .layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:1.25rem}.layout>div{min-width:0}
  .search{display:grid;gap:.35rem}ul{list-style:none;padding:0;max-height:65vh;overflow:auto}li{padding:.45rem 0;border-bottom:1px solid #bbc6be;overflow-wrap:anywhere}
  .entities li button{width:100%;text-align:left}.selected{font-weight:700;outline:2px solid currentColor}.fallback{font-style:italic}.origin{font-size:.85rem}.diagnostics{margin:.75rem 0;font-size:.85rem;overflow-wrap:anywhere}
  .edge{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:.35rem;align-items:center;margin:.35rem 0;overflow-wrap:anywhere}.focus-node{border:1px solid currentColor;border-radius:6px;padding:.45rem}.predicate{text-align:center;font-size:.85rem}.edge button{overflow-wrap:anywhere}.assertions button{padding:.25rem .45rem;overflow-wrap:anywhere}summary{cursor:pointer}small{font-size:.75rem}
  @media(max-width:850px){.layout{grid-template-columns:minmax(0,1fr)}.entities ul{max-height:35vh}.v11-shell{padding:.8rem}}
</style>
