<script>
  import {onDestroy} from 'svelte';
  export let locale='fr', lookup, openTarget, disabled=false;
  const words={
    fr:['Autres Kristals','Référence externe commune · pas une équivalence d’identité.','Correspondances déclarées, vérifiées à l’ouverture.','Aucun autre Kristal trouvé.','Recherche…','Ouvrir','Candidate','Acceptée','Références techniques','Fermer','Résultats limités'],
    en:['Other Kristals','Shared external reference · not identity equivalence.','Declared mappings, checked on opening.','No other Kristal found.','Searching…','Open','Candidate','Accepted','Technical references','Close','Limited results'],
    es:['Otros Kristals','Referencia externa común · no implica equivalencia de identidad.','Correspondencias declaradas, verificadas al abrir.','No se encontró otro Kristal.','Buscando…','Abrir','Candidata','Aceptada','Referencias técnicas','Cerrar','Resultados limitados'],
    it:['Altri Kristals','Riferimento esterno comune · non equivale a identità.','Corrispondenze dichiarate, verificate all’apertura.','Nessun altro Kristal trovato.','Ricerca…','Apri','Candidata','Accettata','Riferimenti tecnici','Chiudi','Risultati limitati'],
    fi:['Muut Kristalit','Yhteinen ulkoinen viite · ei identiteettien vastaavuus.','Ilmoitetut vastaavuudet tarkistetaan avattaessa.','Muita Kristaleja ei löytynyt.','Haku…','Avaa','Ehdokas','Hyväksytty','Tekniset viitteet','Sulje','Rajoitetut tulokset'],
    de:['Andere Kristale','Gemeinsame externe Referenz · keine Identitätsgleichheit.','Deklarierte Zuordnungen, beim Öffnen geprüft.','Keine weiteren Kristale gefunden.','Suche…','Öffnen','Kandidat','Akzeptiert','Technische Referenzen','Schließen','Begrenzte Ergebnisse']};
  $: t=words[locale]||words.en;
  let result=null, busy=false, error='', expanded=false, controller;
  onDestroy(()=>controller?.abort());
  async function toggle(){
    if(expanded){expanded=false;controller?.abort();busy=false;return;}
    expanded=true;error='';result=null;busy=true;
    const c=new AbortController();controller=c;
    try{const value=await lookup(c.signal);if(controller===c&&!c.signal.aborted)result=value;}
    catch(e){if(controller===c&&e.name!=='AbortError')error=e.message;}
    finally{if(controller===c)busy=false;}
  }
  async function go(target){
    if(disabled||busy)return;
    busy=true;error='';
    try{await openTarget(target);}catch(e){error=e.message;}finally{busy=false;}
  }
</script>
<section class="utility-panel" aria-label={t[0]}>
  <button class="button" type="button" aria-expanded={expanded} disabled={disabled} on:click={toggle}>↗ {expanded?t[9]:t[0]}</button>
  {#if expanded}
    <div><p>{t[1]}</p><p>{t[2]}</p>
      {#if busy}<p role="status">{t[4]}</p>{/if}
      {#if error}<p role="alert">{error}</p>{/if}
      {#if result}
        {#if result.truncated}<p>{t[10]}: {result.targets.length}/{result.total}</p>{/if}
        {#if result.source}<details><summary>{t[8]} · {result.source.mapping_status==='candidate'?t[6]:t[7]}</summary><p>{result.source.local_id} · {result.source.external_id} · {result.source.mapping_id}</p></details>{/if}
        {#each result.targets as target (target.dataset+':'+target.local_id)}
          <div class="assertion-card"><button class="button" type="button" disabled={disabled||busy} on:click={()=>go(target)}>{target.title} · {target.mapping_status==='candidate'?t[6]:t[7]} → {t[5]}</button>
            <details><summary>{t[8]}</summary><p>{target.namespace_id} · {target.local_id} · {target.external_id} · {target.mapping_id}</p></details></div>
        {:else}<p>{t[3]}</p>{/each}
      {/if}
    </div>
  {/if}
</section>
