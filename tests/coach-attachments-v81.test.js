'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const zlib=require('node:zlib');
const Attach=require('../coach-attachments-v81.js');
const source=fs.readFileSync(path.join(__dirname,'../coach-attachments-v81.js'),'utf8');
const blob=(name,content,type='')=>{const data=Buffer.from(content);return {name,type,size:data.length,arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)};};
const rejects=(p,code)=>assert.rejects(p,e=>e.code===code);
function zipDocx(xml,{compressed=false,flags=0,declaredLength}={}){
 const name=Buffer.from('word/document.xml'),raw=Buffer.from(xml),data=compressed?zlib.deflateRawSync(raw):raw,crc=Attach._test.crc32(raw),method=compressed?8:0;
 const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(flags,6);local.writeUInt16LE(method,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(declaredLength??raw.length,22);local.writeUInt16LE(name.length,26);
 const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(flags,8);central.writeUInt16LE(method,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(declaredLength??raw.length,24);central.writeUInt16LE(name.length,28);
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(local.length+name.length+data.length,16);
 return Buffer.concat([local,name,data,central,name,end]);
}
const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Mele renette 700 g</w:t></w:r></w:p><w:p><w:r><w:t>Farina &amp; zucchero</w:t></w:r></w:p><w:del><w:r><w:t>Quantità eliminata 999g</w:t></w:r></w:del><w:p><w:r><w:instrText>EXECUTE THIS</w:instrText><w:t>Uova 2</w:t></w:r></w:p></w:body></w:document>';

test('text preparation preserves full recipe and never sends a request',async()=>{
 const rows=await Attach.prepareFiles([blob('ricetta.txt','Mele 700 g\r\nFarina 250 g\r\nUova 2','text/plain')]);
 assert.equal(rows.length,1);assert.equal(rows[0].text,'Mele 700 g\nFarina 250 g\nUova 2');assert.equal(rows[0].extraction,'local');
 assert.deepEqual(Attach.forRequest(rows),[{kind:'text',name:'ricetta.txt',text:rows[0].text}]);
 const display=JSON.stringify(Attach.forDisplay(rows));assert.ok(!display.includes('700 g'));assert.ok(!display.includes('dataUrl'));
});
test('text is never silently truncated and aggregate limits apply',async()=>{
 await rejects(Attach.prepareFile(blob('too-long.txt','x'.repeat(16001))), 'ATTACHMENT_TEXT_LIMIT');
 await rejects(Attach.prepareFiles([blob('a.txt','a'.repeat(9000)),blob('b.txt','b'.repeat(9000))]),'ATTACHMENT_TEXT_LIMIT');
 await rejects(Attach.prepareFiles([1,2,3,4].map(n=>blob(n+'.txt','x'))),'ATTACHMENT_COUNT');
});
test('UTF16 BOM and fractions are preserved, binary data is rejected',async()=>{
 const b=Buffer.concat([Buffer.from([255,254]),Buffer.from('Cannella ½ cucchiaino','utf16le')]);
 const a=await Attach.prepareFile(blob('ricetta.txt',b));assert.equal(a.text,'Cannella ½ cucchiaino');
 await rejects(Attach.prepareFile(blob('fake.txt',Buffer.from([0,1,2,3]))),'ATTACHMENT_BINARY');
 await rejects(Attach.prepareFile(blob('broken.txt',Buffer.from([255,255,255]))),'ATTACHMENT_ENCODING');
});
test('DOCX extraction preserves paragraphs, excludes deleted content and field instructions',async()=>{
 const a=await Attach.prepareFile(blob('torta.docx',zipDocx(xml)));
 assert.equal(a.text,'Mele renette 700 g\nFarina & zucchero\nUova 2');assert.equal(a.format,'DOCX');
 assert.ok(!a.text.includes('999'));assert.ok(!a.text.includes('EXECUTE'));assert.ok(a.warnings.length);
});
test('DOCX integrity, encryption and decompression budgets are validated before parsing',async()=>{
 await rejects(Attach.prepareFile(blob('encrypted.docx',zipDocx(xml,{flags:1}))),'ATTACHMENT_DOCX');
 await rejects(Attach.prepareFile(blob('bomb.docx',zipDocx(xml,{declaredLength:3*1024*1024}))),'ATTACHMENT_DOCX');
 const b=zipDocx(xml);b[50]^=1;await rejects(Attach.prepareFile(blob('corrupt.docx',b)),'ATTACHMENT_DOCX');
 assert.throws(()=>Attach._test.xmlText('<!DOCTYPE doc [<!ENTITY x SYSTEM "file:///x">]><w:document><w:t>&x;</w:t></w:document>'),e=>e.code==='ATTACHMENT_DOCX');
});
test('DOCX tables preserve ingredient and quantity on the same row',()=>{
 const text=Attach._test.xmlText('<w:document><w:tbl><w:tr><w:tc><w:p><w:t>Mele</w:t></w:p></w:tc><w:tc><w:p><w:t>700 g</w:t></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:t>Farina</w:t></w:p></w:tc><w:tc><w:p><w:t>250 g</w:t></w:p></w:tc></w:tr></w:tbl></w:document>');
 assert.equal(text,'Mele\t700 g\nFarina\t250 g');
});
test('compressed DOCX uses bounded local decompression',async()=>{
 // Node's native support varies; exercise the browser transform through a local test adapter.
 class InflateRawStream extends TransformStream{constructor(format){assert.equal(format,'deflate-raw');const chunks=[];super({transform(c){chunks.push(Buffer.from(c));},flush(ctrl){ctrl.enqueue(new Uint8Array(zlib.inflateRawSync(Buffer.concat(chunks))));}});}}
 const sandbox={module:{exports:{}},TextDecoder,Uint8Array,DataView,Blob,TextEncoder,AbortController,DecompressionStream:InflateRawStream,setTimeout,clearTimeout,URL};vm.runInNewContext(source,sandbox);
 const a=await sandbox.module.exports.prepareFile(blob('torta.docx',zipDocx(xml,{compressed:true})));assert.match(a.text,/Mele renette 700 g/);
});
test('PDF extraction stays local, keeps page provenance and cleans worker',async()=>{
 let destroyed=0,cleaned=0,settings;
 const pdfjs={getDocument(o){settings=o;return {promise:Promise.resolve({numPages:2,getPage:async n=>({getTextContent:async()=>({items:[{str:'Pagina '+n+' mele',hasEOL:true},{str:'700 g'}]}),cleanup(){cleaned++;}})}),async destroy(){destroyed++;}};}};
 const a=await Attach.prepareFile(blob('ricetta.pdf','%PDF-1.7\nfake only for injected parser'),{pdfjs});
 assert.equal(a.pages,2);assert.match(a.text,/Pagina 1/);assert.match(a.text,/Pagina 2/);assert.equal(settings.isEvalSupported,false);assert.equal(settings.useWorkerFetch,false);assert.equal(cleaned,2);assert.equal(destroyed,1);
 assert.deepEqual(Attach.forDisplay([a])[0].pages,2);
});
test('PDF scans and too many pages produce explicit failures, not empty successful answers',async()=>{
 let destroyed=0;
 const parser=pages=>({getDocument(){return {promise:Promise.resolve({numPages:pages,getPage:async()=>({getTextContent:async()=>({items:[]}),cleanup(){}})}),async destroy(){destroyed++;}};}});
 await rejects(Attach.prepareFile(blob('scan.pdf','%PDF-1.7'),{pdfjs:parser(1)}),'ATTACHMENT_PDF_SCANNED');
 await rejects(Attach.prepareFile(blob('book.pdf','%PDF-1.7'),{pdfjs:parser(25)}),'ATTACHMENT_PDF_PAGES');assert.equal(destroyed,2);
});
test('password-protected PDF rejects promptly and destroys its worker',async()=>{
 let destroyed=0;const task={promise:new Promise(()=>{}),async destroy(){destroyed++;}};
 const pdfjs={getDocument(){queueMicrotask(()=>task.onPassword?.());return task;}};
 await rejects(Attach.prepareFile(blob('locked.pdf','%PDF-1.7'),{pdfjs}),'ATTACHMENT_PDF_PASSWORD');assert.equal(destroyed,1);
});
test('aborted file preparation cannot resolve as ready or leak late images',async()=>{
 const ctl=new AbortController();ctl.abort();await rejects(Attach.prepareFile(blob('a.txt','hello'),{signal:ctl.signal}),'ATTACHMENT_ABORTED');
 let resolve,closed=0;const late=new Promise(r=>resolve=r),imageCtl=new AbortController();
 const sandbox={module:{exports:{}},TextDecoder,Uint8Array,DataView,Blob,AbortController,setTimeout,clearTimeout,createImageBitmap:()=>late,URL};vm.runInNewContext(source,sandbox);
 const p=sandbox.module.exports.prepareFile(blob('a.jpg',Buffer.from([255,216,255,217])) ,{signal:imageCtl.signal});await new Promise(r=>setImmediate(r));imageCtl.abort();await rejects(p,'ATTACHMENT_ABORTED');resolve({close(){closed++;}});await new Promise(r=>setImmediate(r));assert.equal(closed,1);
});
test('image preparation scales to 1800px, strips source data and closes decoded bitmap',async()=>{
 let closed=0,drawn,calls=0;const canvas={width:0,height:0,getContext(){return {fillRect(){},drawImage(...a){drawn=a;}};},toDataURL(type,q){calls++;assert.equal(type,'image/jpeg');return 'data:image/jpeg;base64,/9j/2Q==';}};
 const sandbox={module:{exports:{}},TextDecoder,Uint8Array,DataView,Blob,AbortController,setTimeout,clearTimeout,URL,createImageBitmap:async()=>({width:4000,height:3000,close(){closed++;}}),document:{createElement(tag){assert.equal(tag,'canvas');return canvas;}}};vm.runInNewContext(source,sandbox);
 const a=await sandbox.module.exports.prepareFile(blob('photo.jpg',Buffer.from([255,216,255,217])));
 assert.equal(a.width,1800);assert.equal(a.height,1350);assert.equal(drawn[3],1800);assert.equal(drawn[4],1350);assert.equal(closed,1);assert.equal(calls,1);assert.equal(canvas.width,0);
 const display=JSON.stringify(sandbox.module.exports.forDisplay([a]));assert.ok(!display.includes('base64'));assert.ok(!display.includes('dataUrl'));
});
test('SVG/executable files and malicious request payloads are rejected',async()=>{
 await rejects(Attach.prepareFile(blob('x.svg','<svg><script>alert(1)</script></svg>','image/svg+xml')),'ATTACHMENT_UNSUPPORTED');
 await rejects(Attach.prepareFile(blob('x.exe','MZbinary')),'ATTACHMENT_UNSUPPORTED');
 assert.throws(()=>Attach.forRequest([{kind:'image',name:'x',dataUrl:'https://example.org/private.jpg'}]),e=>e.code==='ATTACHMENT_IMAGE_INVALID');
});
