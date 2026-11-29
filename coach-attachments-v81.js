'use strict';

// Local file preparation only. This module never sends a file to an AI provider.
// JPEGs are ephemeral; persist forDisplay() and the server's textual extraction,
// never dataUrl, to avoid resending image tokens on subsequent chat turns.
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.NutriTraceCoachAttachmentsV81=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 const LIMITS=Object.freeze({files:3,fileBytes:15*1024*1024,documentBytes:8*1024*1024,textChars:16000,pdfPages:24,documentXmlBytes:2*1024*1024,imageEdge:1800,imagePixels:60000000,imageDataChars:700000,prepareMs:25000});
 const ACCEPT='image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.txt,.md,.csv,.tsv,.json,.pdf,.docx';
 const baseUrl=root.document?.currentScript?.src;
 const resource=p=>baseUrl?new URL(p,baseUrl).href:'./'+p;
 let pdfPromise=null;
 function fail(code,message){const e=new Error(message);e.code=code;return e;}
 function check(signal){if(signal?.aborted){const e=fail('ATTACHMENT_ABORTED','Preparazione allegato annullata.');e.name='AbortError';throw e;}}
 function nameOf(value){return String(value||'Allegato').replace(/[\\/]/g,'_').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,120)||'Allegato';}
 function waitFor(promise,signal,dispose){
  check(signal);let ended=false,timer,abort;
  return new Promise((resolve,reject)=>{
   const finish=(err,value)=>{if(ended){if(!err&&dispose)dispose(value);return;}ended=true;clearTimeout(timer);signal?.removeEventListener?.('abort',abort);err?reject(err):resolve(value);};
   abort=()=>{const e=fail('ATTACHMENT_ABORTED','Preparazione allegato annullata.');e.name='AbortError';finish(e);};
   signal?.addEventListener?.('abort',abort,{once:true});
   timer=setTimeout(()=>finish(fail('ATTACHMENT_TIMEOUT','Il file richiede troppo tempo per essere letto. Prova un file più piccolo.')),LIMITS.prepareMs);
   Promise.resolve(promise).then(v=>finish(null,v),e=>finish(e));
  });
 }
 function textLimit(text){
  const s=String(text||'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\u0000/g,'').trim();
  if(!s)throw fail('ATTACHMENT_EMPTY','Il file non contiene testo leggibile.');
  if(s.length>LIMITS.textChars)throw fail('ATTACHMENT_TEXT_LIMIT','Il testo supera 16.000 caratteri. Allega solo le pagine o il passaggio da analizzare.');
  return s;
 }
 async function bytesOf(file,signal){
  check(signal);
  if(!file||typeof file.arrayBuffer!=='function'||!Number.isFinite(file.size)||file.size<=0)throw fail('ATTACHMENT_INVALID','File vuoto o non leggibile.');
  if(file.size>LIMITS.fileBytes)throw fail('ATTACHMENT_FILE_LIMIT','File troppo grande: massimo 15 MB.');
  const b=new Uint8Array(await waitFor(file.arrayBuffer(),signal));check(signal);
  if(!b.length||b.length>LIMITS.fileBytes)throw fail('ATTACHMENT_FILE_LIMIT','File vuoto o troppo grande.');
  return b;
 }
 function detectedKind(file,bytes){
  const ext=String(file.name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'',mime=String(file.type||'').toLowerCase();
  if(ext==='svg'||mime==='image/svg+xml')throw fail('ATTACHMENT_UNSUPPORTED','Per le immagini usa JPEG, PNG, WebP, GIF o una fotografia HEIC leggibile dal browser.');
  const head=String.fromCharCode(...bytes.subarray(0,12));
  if(head.startsWith('%PDF-'))return 'pdf';
  if(ext==='docx'&&bytes[0]===0x50&&bytes[1]===0x4b)return 'docx';
  if((bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)||head.startsWith('\x89PNG\r\n\x1a\n')||/^GIF8[79]a/.test(head)||(head.startsWith('RIFF')&&head.slice(8)==='WEBP'))return 'image';
  if(['heic','heif'].includes(ext)||/image\/hei[cf]/.test(mime))return 'image';
  if(['txt','md','csv','tsv','json'].includes(ext)||/^(?:text\/(?:plain|markdown|csv|tab-separated-values)|application\/json)$/.test(mime))return 'text';
  throw fail('ATTACHMENT_UNSUPPORTED','Formato non supportato. Usa una foto, TXT, Markdown, CSV, JSON, PDF con testo o DOCX.');
 }
 function decodeText(bytes){
  let encoding='utf-8',start=0;
  if(bytes[0]===0xff&&bytes[1]===0xfe){encoding='utf-16le';start=2;}
  else if(bytes[0]===0xfe&&bytes[1]===0xff){encoding='utf-16be';start=2;}
  try{return new TextDecoder(encoding,{fatal:true}).decode(bytes.subarray(start));}
  catch{throw fail('ATTACHMENT_ENCODING','Il testo non è leggibile. Esporta il documento come TXT UTF-8, PDF o DOCX.');}
 }
 async function prepareImage(file,options){
  const {signal}=options;let bitmap=null,img=null,url=null,canvas=null;
  try{
   check(signal);
   if(typeof root.createImageBitmap==='function'){
    try{bitmap=await waitFor(root.createImageBitmap(file,{imageOrientation:'from-image'}),signal,v=>v?.close?.());}catch(e){check(signal);if(e.code==='ATTACHMENT_TIMEOUT')throw e;}
   }
   if(!bitmap){
    if(!root.Image||!root.URL?.createObjectURL)throw fail('ATTACHMENT_IMAGE_READER','Questo browser non può leggere la fotografia. Salvala come JPEG o PNG.');
    url=root.URL.createObjectURL(file);img=new root.Image();
    await waitFor(new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(fail('ATTACHMENT_IMAGE_READER','Immagine non leggibile. Prova JPEG o PNG.'));img.src=url;}),signal);
   }
   check(signal);const source=bitmap||img,w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
   if(!w||!h||w*h>LIMITS.imagePixels)throw fail('ATTACHMENT_IMAGE_DIMENSIONS','La fotografia ha dimensioni non supportate. Ritaglia la parte utile.');
   const scale=Math.min(1,LIMITS.imageEdge/Math.max(w,h));
   canvas=root.document?.createElement('canvas');if(!canvas)throw fail('ATTACHMENT_IMAGE_READER','Elaborazione immagine non disponibile.');
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw fail('ATTACHMENT_IMAGE_READER','Elaborazione immagine non disponibile.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,canvas.width,canvas.height);
   for(const quality of [.9,.82,.74,.66,.58]){
    check(signal);const dataUrl=canvas.toDataURL('image/jpeg',quality);
    if(dataUrl.startsWith('data:image/jpeg;base64,')&&dataUrl.length<=LIMITS.imageDataChars){
     return {kind:'image',name:nameOf(file.name),mimeType:'image/jpeg',dataUrl,width:canvas.width,height:canvas.height,originalBytes:file.size,format:'JPEG',extraction:'pending'};
    }
   }
   throw fail('ATTACHMENT_IMAGE_LIMIT','La foto contiene troppi dettagli per l’invio. Ritaglia la zona utile: il testo resterà più leggibile.');
  }finally{bitmap?.close?.();if(img){img.onload=null;img.onerror=null;img.src='';}if(url)root.URL.revokeObjectURL(url);if(canvas){canvas.width=0;canvas.height=0;}}
 }
 function zipEntry(bytes,target){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=p=>dv.getUint16(p,true),u32=p=>dv.getUint32(p,true);let eocd=-1;
  for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--){if(u32(p)===0x06054b50&&p+22+u16(p+20)===bytes.length){eocd=p;break;}}
  if(eocd<0)throw fail('ATTACHMENT_DOCX','Documento DOCX non valido.');
  const count=u16(eocd+10),size=u32(eocd+12),start=u32(eocd+16);
  if(u16(eocd+4)||u16(eocd+6)||u16(eocd+8)!==count||count>2048||count===65535||start+size>eocd)throw fail('ATTACHMENT_DOCX','Il formato di questo DOCX non è supportato.');
  let p=start,found=null;
  for(let n=0;n<count;n++){
   if(p+46>start+size||u32(p)!==0x02014b50)throw fail('ATTACHMENT_DOCX','Documento DOCX danneggiato.');
   const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),length=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),offset=u32(p+42),end=p+46+nl+xl+cl;
   if(end>start+size)throw fail('ATTACHMENT_DOCX','Documento DOCX danneggiato.');
   const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+nl));
   if(name===target){
    if(found||flags&1||![0,8].includes(method)||length>LIMITS.documentXmlBytes||compressed>LIMITS.documentBytes||!length)throw fail('ATTACHMENT_DOCX','DOCX protetto o troppo complesso: esportalo come PDF con testo.');
    if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+8)!==method)throw fail('ATTACHMENT_DOCX','Documento DOCX danneggiato.');
    const dataStart=offset+30+u16(offset+26)+u16(offset+28);
    if(dataStart+compressed>start)throw fail('ATTACHMENT_DOCX','Documento DOCX danneggiato.');
    found={method,crc,length,data:bytes.subarray(dataStart,dataStart+compressed)};
   }
   p=end;
  }
  if(!found)throw fail('ATTACHMENT_DOCX','Il DOCX non contiene un documento leggibile.');
  return found;
 }
 function crc32(bytes){let crc=-1;for(const b of bytes){crc^=b;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
 async function inflateDocx(entry,signal){
  if(entry.method===0){if(entry.data.length!==entry.length||crc32(entry.data)!==entry.crc)throw fail('ATTACHMENT_DOCX','Documento DOCX danneggiato.');return entry.data;}
  if(!root.DecompressionStream)throw fail('ATTACHMENT_DOCX_BROWSER','Questo browser non può leggere DOCX. Esporta il file come PDF o TXT.');
  let reader;try{
   const stream=new Blob([entry.data]).stream().pipeThrough(new root.DecompressionStream('deflate-raw'));reader=stream.getReader();
   const chunks=[];let length=0;
   for(;;){check(signal);const result=await waitFor(reader.read(),signal);if(result.done)break;length+=result.value.length;if(length>entry.length||length>LIMITS.documentXmlBytes)throw fail('ATTACHMENT_DOCX','Documento DOCX troppo complesso.');chunks.push(result.value);}
   const out=new Uint8Array(length);let p=0;for(const c of chunks){out.set(c,p);p+=c.length;}
   if(length!==entry.length||crc32(out)!==entry.crc)throw fail('ATTACHMENT_DOCX','Documento DOCX danneggiato.');return out;
  }catch(e){if(e.code)throw e;throw fail('ATTACHMENT_DOCX_BROWSER','Questo DOCX non è leggibile nel browser. Esportalo come PDF o TXT.');}
  finally{try{await reader?.cancel();}catch{}}
 }
 function xmlText(xml){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<(?:[\w]+:)?document\b/.test(xml))throw fail('ATTACHMENT_DOCX','Documento DOCX non valido.');
  const decoded=s=>s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(all,key)=>{
   if(key[0]!=='#')return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[key.toLowerCase()]||all;
   const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'';
  });
  // Extract Word text runs, keeping paragraphs/table boundaries; never execute XML,
  // fields, macros, embedded files, links, or tracked deleted text.
  const body=xml.replace(/<(\w+:)?del\b[^>]*>[\s\S]*?<\/(?:\w+:)?del>/g,'');
  let out='';const re=/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>|<\/(?:\w+:)?(?:p|tr)\s*>|<\/(?:\w+:)?tc\s*>|<(?:\w+:)?(?:br|tab)\b[^>]*\/>/g;
  for(const m of body.matchAll(re)){out+=m[1]!==undefined?decoded(m[1].replace(/<[^>]*>/g,'')):/\b(?:tc|tab)\b/.test(m[0])?'\t':'\n';if(out.length>LIMITS.textChars+200)throw fail('ATTACHMENT_TEXT_LIMIT','Il testo supera 16.000 caratteri. Allega solo il passaggio da analizzare.');}
  return textLimit(out.replace(/\n+\t/g,'\t').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n'));
 }
 async function getPdf(options){
  if(options.pdfjs)return options.pdfjs;
  if(!pdfPromise)pdfPromise=import(resource('vendor/pdfjs/pdf.min.mjs')).then(lib=>{lib.GlobalWorkerOptions.workerSrc=resource('vendor/pdfjs/pdf.worker.min.mjs');return lib;}).catch(e=>{pdfPromise=null;throw fail('ATTACHMENT_PDF_READER','Lettore PDF non disponibile. Riprova online o carica il testo.');});
  return waitFor(pdfPromise,options.signal);
 }
 async function pdfText(bytes,options){
  const lib=await getPdf(options);check(options.signal);let task,document;
  try{
   task=lib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:false,disableFontFace:true,useWorkerFetch:false,stopAtErrors:true,enableXfa:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,standardFontDataUrl:resource('vendor/pdfjs/standard_fonts/')});
   // Password-protected files are rejected promptly; no hidden password dialog.
   const password=new Promise((resolve,reject)=>{task.onPassword=()=>reject(fail('ATTACHMENT_PDF_PASSWORD','Il PDF è protetto da password. Allega una copia leggibile.'));});
   document=await waitFor(Promise.race([task.promise,password]),options.signal,doc=>doc?.destroy?.());
   if(document.numPages>LIMITS.pdfPages)throw fail('ATTACHMENT_PDF_PAGES','Il PDF supera 24 pagine. Esporta solo le pagine da analizzare.');
   let text='';const empty=[];
   for(let n=1;n<=document.numPages;n++){
    check(options.signal);const page=await waitFor(document.getPage(n),options.signal);let line='';
    try{const content=await waitFor(page.getTextContent(),options.signal);for(const item of content.items||[]){if(typeof item.str==='string')line+=item.str+(item.hasEOL?'\n':' ');}}
    finally{page.cleanup?.();}
    line=line.trim();if(!line){empty.push(n);continue;}text+=(document.numPages>1?'Pagina '+n+'\n':'')+line+'\n\n';if(text.length>LIMITS.textChars)textLimit(text);
   }
   if(!text.trim())throw fail('ATTACHMENT_PDF_SCANNED','Questo PDF contiene immagini senza testo estraibile. Carica una foto o uno screenshot delle pagine utili.');
   return {text:textLimit(text),pages:document.numPages,...(empty.length?{warnings:['Pagine senza testo estraibile: '+empty.join(', ')+'. Le immagini e i grafici del PDF non sono stati analizzati.']}:{warnings:['È stato estratto il testo del PDF; le immagini e i grafici non sono stati analizzati.']})};
  }catch(e){if(e.code)throw e;if(e.name==='PasswordException')throw fail('ATTACHMENT_PDF_PASSWORD','Il PDF è protetto da password. Allega una copia leggibile.');throw fail('ATTACHMENT_PDF_INVALID','Il PDF non è leggibile. Esporta una copia con testo o allega le pagine come foto.');}
  finally{try{await task?.destroy();}catch{}}
 }
 async function prepareOne(file,options={}){
  const bytes=await bytesOf(file,options.signal),kind=detectedKind(file,bytes);check(options.signal);
  if(kind==='image')return prepareImage(file,options);
  if(bytes.length>LIMITS.documentBytes)throw fail('ATTACHMENT_FILE_LIMIT','Documento troppo grande: massimo 8 MB.');
  const common={kind:'text',name:nameOf(file.name),extraction:'local',originalBytes:bytes.length};
  if(kind==='pdf')return {...common,format:'PDF',...await pdfText(bytes,options)};
  if(kind==='docx'){const xml=decodeText(await inflateDocx(zipEntry(bytes,'word/document.xml'),options.signal));return {...common,format:'DOCX',text:xmlText(xml),warnings:['È stato estratto il testo del DOCX; immagini, commenti e allegati incorporati non sono stati analizzati.']};}
  const text=decodeText(bytes);if(/[\u0000-\u0008\u000e-\u001f]/.test(text))throw fail('ATTACHMENT_BINARY','Il file selezionato non sembra contenere testo leggibile.');
  return {...common,format:(String(file.name).split('.').pop()||'TXT').toUpperCase(),text:textLimit(text)};
 }
 async function prepareFile(file,options={}){
  check(options.signal);const controller=new AbortController();let timedOut=false;
  const abort=()=>controller.abort();options.signal?.addEventListener?.('abort',abort,{once:true});
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},LIMITS.prepareMs);
  try{return await prepareOne(file,{...options,signal:controller.signal});}
  catch(e){if(timedOut)throw fail('ATTACHMENT_TIMEOUT','Il file richiede troppo tempo per essere letto. Prova un file più piccolo.');throw e;}
  finally{clearTimeout(timer);options.signal?.removeEventListener?.('abort',abort);}
 }
 function forRequest(items){
  if(!Array.isArray(items)||items.length>LIMITS.files)throw fail('ATTACHMENT_COUNT','Puoi allegare al massimo tre file per messaggio.');
  let chars=0;const out=items.map(item=>{
   const name=nameOf(item?.name);
   if(item?.kind==='image'){
    if(typeof item.dataUrl!=='string'||item.dataUrl.length>LIMITS.imageDataChars||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(item.dataUrl))throw fail('ATTACHMENT_IMAGE_INVALID','Fotografia preparata non valida. Selezionala di nuovo.');
    return {kind:'image',name,mimeType:'image/jpeg',dataUrl:item.dataUrl};
   }
   if(item?.kind!=='text')throw fail('ATTACHMENT_INVALID','Allegato non valido.');
   const text=textLimit(item.text);chars+=text.length;return {kind:'text',name,text};
  });
  if(chars>LIMITS.textChars)throw fail('ATTACHMENT_TEXT_LIMIT','Gli allegati superano insieme 16.000 caratteri. Invia solo il passaggio da analizzare.');
  return out;
 }
 function forDisplay(items){return (Array.isArray(items)?items:[]).slice(0,LIMITS.files).map(item=>({kind:item.kind==='image'?'image':'text',name:nameOf(item.name),format:nameOf(item.format||''),...(Number.isInteger(item.pages)?{pages:item.pages}:{}),...(Number.isInteger(item.width)&&Number.isInteger(item.height)?{width:item.width,height:item.height}:{}),...(Array.isArray(item.warnings)?{warnings:item.warnings.map(s=>String(s).slice(0,250)).slice(0,3)}:{})}));}
 async function prepareFiles(files,options={}){
  const list=Array.from(files||[]);if(!list.length)return [];if(list.length>LIMITS.files)throw fail('ATTACHMENT_COUNT','Puoi allegare al massimo tre file per messaggio.');
  const out=[];for(const file of list){check(options.signal);out.push(await prepareFile(file,options));}check(options.signal);forRequest(out);return out;
 }
 return Object.freeze({LIMITS,ACCEPT,prepareFile,prepareFiles,forRequest,forDisplay,_test:Object.freeze({detectedKind,decodeText,zipEntry,inflateDocx,xmlText,pdfText,crc32,textLimit})});
});
