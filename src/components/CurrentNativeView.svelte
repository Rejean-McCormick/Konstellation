<script>
  import {currentUI} from '../lib/current-ui.mjs';
  export let data;
  export let locale;
  export let load;
  let search='', page=null, selected=null, previous=[], busy=false, error='';
  $: copy=currentUI(locale);
  $: items=(data?.items||[]).filter(a=>[a.path,a.contract_id,a.kind].join(' ').toLocaleLowerCase(locale).includes(search.toLocaleLowerCase(locale)));
  async function open(item,offset=0,back=false){
    if(busy)return;
    if(selected!==item.index){page=null;previous=[];selected=item.index;}
    busy=true;error='';
    try{
      const next=await load(item.index,offset);
      if(page&&!back&&next.offset!==page.offset)previous=[...previous,page.offset];
      if(back)previous=previous.slice(0,-1);
      page=next;
    }catch(e){error=e.message;}finally{busy=false;}
  }
</script>
<section class="native-panel" aria-label={copy.native}>
  <h2>{copy.artifacts} · {data.items.length}</h2>
  <p class="subtle">{copy.original}</p>
  {#if !data.items.length}<p>{copy.unavailable}</p>{:else}
    <input type="search" bind:value={search} placeholder={copy.search} aria-label={copy.search}/>
    <ul>
      {#each items as item (item.index)}
        <li>
          <button class="button" disabled={busy} aria-pressed={selected===item.index} on:click={()=>open(item)}>{item.path}</button>
          <small>{item.path} · {item.contract_id || item.kind}{#if item.kind==='unrecognized'} · {copy.unknown}{/if}</small>
        </li>
      {/each}
    </ul>
  {/if}
  {#if busy}<p role="status">{copy.loading}</p>{/if}
  {#if error}<p role="alert">{copy.error}: {error}</p>{/if}
  {#if page}
    <h3>{page.path}</h3>
    <small>{page.revision} · {page.sha256}</small>
    <pre tabindex="0">{page.text}</pre>
    <div class="native-paging">
      <button class="button" disabled={busy||!previous.length} on:click={()=>open(data.items[selected],previous.at(-1),true)}>{copy.previous}</button>
      <span>{page.offset+1} / {page.total}</span>
      <button class="button" disabled={busy||page.next===null} on:click={()=>open(data.items[selected],page.next)}>{copy.next}</button>
    </div>
  {/if}
  {#if data.observedAssertions?.length}
    <details><summary>{copy.original} · {data.observedAssertions.length} / {data.assertions_total}</summary>
      {#each data.observedAssertions as row}
        <article><small>{row.id}</small><p>{row.subject} → {row.predicate}</p><pre>{JSON.stringify(row.object,null,2)}</pre></article>
      {/each}
    </details>
  {/if}
  {#if data.documents?.length}
    <details><summary>{copy.documents} · {data.documents.length}</summary>
      <p class="subtle">{copy.original}</p>
      {#each data.documents as doc}
        <article><h3>{doc.title||doc.path}</h3><small>{doc.path}</small>{#if doc.excerpt}<p>{doc.excerpt}</p>{/if}</article>
      {/each}
    </details>
  {/if}
</section>
<style>
.native-panel{padding:1.25rem;border:1px solid #dce1d5;border-radius:.8rem;margin:1rem 0;overflow-wrap:anywhere;background:var(--paper,#fff)}
.native-panel ul{list-style:none;display:grid;gap:.55rem;padding:0}
.native-panel li{display:grid;gap:.2rem}
.native-panel li button{text-align:left;white-space:normal}
.native-panel input{width:100%;max-width:42rem;padding:.7rem;border:1px solid #c6cebf;border-radius:.35rem}
.native-panel pre{overflow:auto;max-height:36rem;white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f7f2;padding:1rem;font-size:.83rem}
.native-paging{display:flex;gap:1rem;align-items:center;justify-content:space-between}
.native-panel article{border-bottom:1px solid #dce1d5;padding:.55rem 0}
</style>
