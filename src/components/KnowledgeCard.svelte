<script>
  import {onMount} from 'svelte';
  import {knowledgeText} from '../lib/knowledge-native-ui.mjs';
  export let locale, lookup;
  let card=null, unavailable=false;
  const t=k=>knowledgeText(k,locale);
  onMount(()=>{const c=new AbortController();lookup(c.signal).then(x=>{if(!c.signal.aborted&&x?.format==='koa.knowledge-card/2'&&x.publication_authorized===false)card=x;}).catch(()=>{if(!c.signal.aborted)unavailable=true;});return()=>c.abort();});
</script>
{#if card}
  <section class="assertion-card">
    <h3>{t('nativeHeading')}</h3>
    {#if card.definitions.length}<p>{t('nativeNotice')}</p>{/if}
    {#each [...card.definitions].sort((a,b)=>Number(b.locale===locale)-Number(a.locale===locale)) as d}
      <small>{d.locale==='und'?t('nativeUnknownLanguage'):d.locale.toUpperCase()}</small>
      <p lang={d.locale==='und'?undefined:d.locale}>{d.text}</p>
      <details><summary>{t('nativeEvidence')}</summary><pre>{JSON.stringify({namespace_id:card.namespace_id,graph_sha256:card.graph_sha256,...d,text:undefined},null,2)}</pre></details>
    {:else}<p>{t('nativeNone')}</p>{/each}
  </section>
  <section class="assertion-card">
    <h3>{t('externalHeading')}</h3>
    {#if card.external}
      <p>{t(card.external.mapping_status==='candidate'?'externalCandidate':'externalAccepted')}</p>
      {#if card.external.description}<small>{t('externalDescription')} · {card.external.description.locale.toUpperCase()}</small><p lang={card.external.description.locale}>{card.external.description.value}</p>{/if}
      {#if card.external.aliases}<small>{t('externalAliases')} · {card.external.aliases.locale.toUpperCase()}</small><p lang={card.external.aliases.locale}>{card.external.aliases.value.join(' · ')}</p>{/if}
      {#if !card.external.description&&!card.external.aliases}<p>{t('externalNoText')}</p>{/if}
      <p><a href={'https://www.wikidata.org/wiki/'+card.external.external_id} target="_blank" rel="noopener noreferrer">Wikidata · {card.external.external_id}</a></p>
      <p>{t('externalNoWiki')}</p>
    {:else}<p>{t('externalNoRef')}</p>{/if}
  </section>
{:else if unavailable}<p>{t('nativeUnavailable')}</p>{/if}
<style>pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:16rem;overflow:auto} p{overflow-wrap:anywhere}</style>
