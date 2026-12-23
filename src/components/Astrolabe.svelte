<script>
  import { onDestroy } from 'svelte';
  import { normalizeTerm, rankOrientation, readableCode } from '../lib/semantic-display.mjs';
  import { isEnglishFallback } from '../lib/c1-ui.mjs';
  import { localizedEntityLabel } from '../lib/i18n.mjs';
  import { uiFinish as ui } from '../lib/i18n-finish.mjs';
  export let locale = 'fr';
  export let entities = [];
  export let corpusTitle = '';
  export let preferredType = '';
  export let typeLabels = {};
  export let onNavigate = () => {};
  export let graphFirst = false;
  export let onRemoteSearch = null;
  let term = '', remotePage=null, remoteTerm='', remoteBusy=false, remoteError='', remoteController, remoteRevision=0;
  const remoteWords={fr:['Rechercher','Recherche dans tout le Kristal','Précédente','Suivante'],en:['Search','Search across the entire Kristal','Previous','Next'],es:['Buscar','Buscar en todo el Kristal','Anterior','Siguiente'],it:['Cerca','Cerca in tutto il Kristal','Precedente','Successiva'],fi:['Hae','Hae koko Kristalista','Edellinen','Seuraava'],de:['Suchen','Im gesamten Kristal suchen','Zurück','Weiter']};
  $: remoteText=remoteWords[locale]||remoteWords.en;
  async function remoteSearch(offset=0){
    if(!onRemoteSearch||!term.trim())return;
    remoteController?.abort(); const current=++remoteRevision, q=term.trim(); remoteController=new AbortController();
    remoteBusy=true;remoteError='';remotePage=null;remoteTerm=q;
    try{const page=await onRemoteSearch(q,offset,remoteController.signal);if(current===remoteRevision&&term.trim()===q)remotePage=page;}
    catch(e){if(e.name!=='AbortError'&&current===remoteRevision)remoteError=e.message;}
    finally{if(current===remoteRevision)remoteBusy=false;}
  }
  onDestroy(()=>remoteController?.abort());

  const normalize = normalizeTerm;
  function humanize(value) { return typeLabels[value] || readableCode(value); }
  const isNamed = e => !!e?.label && !/^(?:K?[QP]|KA|KS)\d+(?:\s*\[[A-Z-]+\])?$/i.test(e.label.trim()) && (!e.c1Presentation || !!e.c1Presentation.selected);
  $: examples = (() => {
    const named = entities.filter(isNamed);
    const preferred = named.filter(e => e?.type === preferredType && e.label?.length >= 5 && e.label.length <= 42);
    const pool = preferred.length ? preferred : named.filter(e => e?.label && !['v9_state','v9_artifact'].includes(e.type) && e.label.length <= 42);
    // Diverse deterministic suggestions from the chosen category, never a random technical ID.
    return [...new Map(pool.filter(e=>!/^([PQ]\d+|urn:)/i.test(e.label))
      .map(e=>[normalize(e.label),e.label])).values()].slice(0,5);
  })();
  $: results = onRemoteSearch ? (remoteTerm===term.trim() ? (remotePage?.entities||[]).map(entity=>({entity})) : []) : rankOrientation(entities, term, 16, preferredType);
  function surprise(){const named=entities.filter(isNamed);if(!named.length)return;onNavigate(named[Math.floor(Math.random()*named.length)]);}
  function submit(){if(onRemoteSearch){remoteSearch();return;}if(results[0])onNavigate(results[0].entity);}
</script>
<section class="astrolabe" id="astrolabe" data-testid="astrolabe" aria-labelledby="astrolabe-title">
  <div class="astrolabe-orbit" aria-hidden="true"><span class="orbit orbit-one"></span><span class="orbit orbit-two"></span><span class="astrolabe-star">✦</span></div>
  <div class="astrolabe-copy"><div class="eyebrow">ASTROLABE</div><h2 id="astrolabe-title">{ui(locale,'astrolabeTitle')}</h2><p>{ui(locale,'astrolabeDescription')} — {corpusTitle}</p>
    <form class="astrolabe-search" on:submit|preventDefault={submit}><span aria-hidden="true">⌖</span><input data-testid="astrolabe-search" aria-label={locale === 'fr' ? 'Orienter l’Astrolabe' : ui(locale,'astrolabeSearch')} bind:value={term} placeholder={examples.length?`Ex. ${examples.slice(0,3).join(', ')}…`:ui(locale,'astrolabeSearch')+'…'} autocomplete="off"/><button class="button primary" type="submit" disabled={onRemoteSearch ? remoteBusy||!term.trim() : !results.length}>{onRemoteSearch ? remoteText[0] : graphFirst ? '◈ '+ui(locale,'constellation') : ui(locale,'astrolabeAction')} →</button></form>
    <div class="astrolabe-examples" aria-label={ui(locale,'astrolabeExamples')}>{#each examples as example}<button class:lexical-fallback={graphFirst&&isEnglishFallback(example,locale)} class:active={normalize(term)===normalize(example)} on:click={()=>term=example}>{example}</button>{/each}<button class="surprise" on:click={surprise}>✦ {ui(locale,'astrolabeSurprise')}</button></div>
  </div>
  {#if term.trim()}<div class="astrolabe-reading" data-testid="astrolabe-reading" aria-live="polite"><div class="astrolabe-reading-head"><div><small>{ui(locale,'astrolabeReading')}</small><strong>{term}</strong></div><span class:direct={results.length} class:empty={!results.length} class="astrolabe-status">{onRemoteSearch ? (remoteTerm===term.trim() ? remotePage?.page.total ?? '—' : '—') : results.length} {ui(locale,'astrolabeTracks')}</span></div>
    {#if onRemoteSearch && remoteBusy}<p class="astrolabe-note" role="status">{ui(locale,'loading')}</p>{:else if onRemoteSearch && remoteError && remoteTerm===term.trim()}<p role="alert">{remoteError}</p>{:else if results.length}<div class="astrolabe-caps" data-testid="astrolabe-caps">{#each (onRemoteSearch ? results : results.slice(0,12)) as item}<button class="astrolabe-cap" data-entity-id={item.entity.id} data-entity-type={item.entity.type} on:click={()=>onNavigate(item.entity)}><span class="cap-mark" aria-hidden="true">✦</span><span class="cap-copy"><small>{ui(locale,'astrolabeMatch')} · {humanize(item.entity.type)}</small><strong class:lexical-fallback={graphFirst&&isEnglishFallback(localizedEntityLabel(item.entity,locale),locale)}>{localizedEntityLabel(item.entity,locale)}</strong>{#if item.entity.description && !item.entity.c1Presentation}<em>{item.entity.description}</em>{/if}</span><span class="cap-arrow" aria-hidden="true">→</span></button>{/each}</div>{:else}<p class="astrolabe-note">{onRemoteSearch && (!remotePage||remoteTerm!==term.trim()) ? remoteText[1] : ui(locale,'astrolabeNoResults')}</p>{/if}
    {#if onRemoteSearch && remotePage && remoteTerm===term.trim()}
      <div class="constellation-footer"><span>{remotePage.page.total ? remotePage.page.offset+1 : 0}–{Math.min(remotePage.page.offset+remotePage.entities.length,remotePage.page.total)} / {remotePage.page.total}</span><div><button class="button" disabled={remoteBusy||!remotePage.page.offset} on:click={()=>remoteSearch(Math.max(0,remotePage.page.offset-remotePage.page.limit))}>← {remoteText[2]}</button><button class="button" disabled={remoteBusy||remotePage.page.offset+remotePage.page.limit>=remotePage.page.total} on:click={()=>remoteSearch(remotePage.page.offset+remotePage.page.limit)}>{remoteText[3]} →</button></div></div>
    {/if}
  </div>{/if}
</section>

<style> .lexical-fallback { font-style: italic; } </style>
