const $ = id => document.getElementById(id);
const input = $("inputSvg"), output = $("outputSvg"), extracted = $("extractedText");
let workerPromise = null;

function localName(node){return node.localName || node.nodeName.split(":").pop();}
function styleValue(style,key){
  for(const part of (style||"").split(";")){
    const pos=part.indexOf(":");
    if(pos>=0 && part.slice(0,pos).trim().toLowerCase()===key) return part.slice(pos+1).trim();
  }
  return "";
}
function attrOrStyle(el,key){return (el.getAttribute(key)||"").trim() || styleValue(el.getAttribute("style"),key);}
function isNoneFill(v){return ["none","transparent"].includes((v||"").trim().toLowerCase());}
function parseSvg(source){
  const doc=new DOMParser().parseFromString(source,"image/svg+xml");
  const error=doc.querySelector("parsererror");
  if(error) throw new Error("Invalid SVG/XML code: "+error.textContent.trim());
  if(localName(doc.documentElement).toLowerCase()!=="svg") throw new Error("The selected XML does not have an <svg> root element.");
  return doc;
}
function serializeSvg(doc){
  let value=new XMLSerializer().serializeToString(doc);
  if(!value.startsWith("<?xml")) value='<?xml version="1.0" encoding="UTF-8"?>\n'+value;
  return value;
}
function removeDecorativeLines(source){
  const doc=parseSvg(source), tags=new Set(["path","line","polyline","polygon"]);
  let count=0;
  function walk(parent){
    [...parent.children].forEach(child=>{
      const tag=localName(child).toLowerCase(), fill=attrOrStyle(child,"fill"), stroke=attrOrStyle(child,"stroke");
      if(tags.has(tag) && isNoneFill(fill) && stroke && stroke.toLowerCase()!=="none"){
        child.remove(); count++;
      }else walk(child);
    });
  }
  walk(doc.documentElement);
  return {svg:serializeSvg(doc),count};
}
function showStatus(message){$("status").textContent=message;}
function setBusy(show,title="Processing…",detail="Please wait"){
  $("busy").classList.toggle("hidden",!show);
  $("busyTitle").textContent=title;$("busyDetail").textContent=detail;
}
function updateCounts(text){
  $("charCount").textContent=String(text.length);
  $("compactCount").textContent=String(text.replace(/\s/g,"").length);
}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

$("fileInput").addEventListener("change",async e=>{
  const file=e.target.files?.[0]; if(!file)return;
  try{input.value=await file.text();output.value="";extracted.value="";updateCounts("");$("method").textContent="Extraction method: —";showStatus("Loaded: "+file.name);}
  catch(err){alert("Could not open file: "+err.message);}
  e.target.value="";
});
$("cleanBtn").addEventListener("click",()=>{
  if(!input.value.trim()){alert("Paste SVG code or open an SVG file first.");return;}
  try{const result=removeDecorativeLines(input.value);output.value=result.svg;showStatus(`Cleaned: ${result.count} decorative line element(s) removed.`);}
  catch(err){alert("SVG error: "+err.message);showStatus("Could not process SVG.");}
});
$("extractBtn").addEventListener("click",async()=>{
  const source=output.value.trim()||input.value.trim();
  if(!source){alert("Paste or open SVG code first.");return;}
  setBusy(true,"Extracting text","Reading SVG and preparing OCR…");
  try{
    const result=await extractSvgText(source);
    extracted.value=result.text;updateCounts(result.text);$("method").textContent="Extraction method: "+result.method;
    showStatus("Text extraction finished using "+result.method+".");
    if(!result.text) alert("No alphanumeric text could be detected.");
  }catch(err){alert("Text extraction error: "+err.message);showStatus("Text extraction could not run.");}
  finally{setBusy(false);}
});
$("clearBtn").addEventListener("click",()=>{
  input.value=output.value=extracted.value="";updateCounts("");$("method").textContent="Extraction method: —";showStatus("Cleared.");
});
$("copySvgBtn").addEventListener("click",()=>copyValue(output.value,"SVG"));
$("copyTextBtn").addEventListener("click",()=>copyValue(extracted.value,"extracted text"));
async function copyValue(value,label){
  if(!value.trim()){alert("No "+label+" available.");return;}
  try{await navigator.clipboard.writeText(value);}catch{
    const temp=document.createElement("textarea");temp.value=value;document.body.appendChild(temp);temp.select();document.execCommand("copy");temp.remove();
  }
  showStatus(label.charAt(0).toUpperCase()+label.slice(1)+" copied to clipboard.");
}
$("saveSvgBtn").addEventListener("click",()=>{
  if(!output.value.trim()){alert("Click REMOVE LINES first.");return;}
  const blob=new Blob([output.value],{type:"image/svg+xml;charset=utf-8"}),url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download="cleaned.svg";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);showStatus("Downloaded cleaned.svg");
});

function getTextNodes(doc){
  return [...doc.getElementsByTagNameNS("*","text")].map(el=>el.textContent.trim()).filter(Boolean);
}
function findGlyphElements(root){
  const shapes=[...root.querySelectorAll("path,polygon")];
  return shapes.filter(el=>{
    const fill=attrOrStyle(el,"fill"),stroke=attrOrStyle(el,"stroke");
    if(fill) return !isNoneFill(fill);
    return !stroke||stroke.toLowerCase()==="none";
  });
}
async function getWorker(){
  if(!window.Tesseract) throw new Error("OCR library could not load. Check your internet connection and refresh the page.");
  if(!workerPromise) workerPromise=Tesseract.createWorker("eng",1,{logger:m=>{
    if(m.status==="recognizing text") $("busyDetail").textContent="OCR "+Math.round((m.progress||0)*100)+"%";
    else if(m.status) $("busyDetail").textContent=m.status;
  }});
  return workerPromise;
}
async function renderSvgToCanvas(svgText){
  const blob=new Blob([svgText],{type:"image/svg+xml;charset=utf-8"}),url=URL.createObjectURL(blob);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error("Browser could not render this SVG."));img.src=url;});
    const scale=Math.min(3,Math.max(1,1200/Math.max(img.naturalWidth||600,1)));
    const width=Math.max(1,Math.round((img.naturalWidth||600)*scale)),height=Math.max(1,Math.round((img.naturalHeight||200)*scale));
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);ctx.drawImage(img,0,0,width,height);
    return canvas;
  }finally{URL.revokeObjectURL(url);}
}
function cropArtwork(canvas){
  const ctx=canvas.getContext("2d"),{width,height}=canvas;
  const data=ctx.getImageData(0,0,width,height).data;let minX=width,minY=height,maxX=-1,maxY=-1;
  for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){
    const i=(y*width+x)*4;
    if(data[i]<237||data[i+1]<237||data[i+2]<237){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  if(maxX<0)return canvas;
  const padX=Math.max(12,Math.round((maxX-minX)*.08)),padY=Math.max(12,Math.round((maxY-minY)*.18));
  const x=Math.max(0,minX-padX),y=Math.max(0,minY-padY),w=Math.min(width-x,maxX-minX+2*padX),h=Math.min(height-y,maxY-minY+2*padY);
  const out=document.createElement("canvas");out.width=w;out.height=h;out.getContext("2d").drawImage(canvas,x,y,w,h,0,0,w,h);return out;
}
function canvasToDataUrl(canvas){return canvas.toDataURL("image/png");}
async function recognize(canvas,psm=7){
  const worker=await getWorker();
  await worker.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"});
  const {data}=await worker.recognize(canvasToDataUrl(canvas));
  return {text:(data.text||"").replace(/[^A-Za-z0-9]/g,""),confidence:data.confidence||0};
}
async function perGlyphOcr(doc,glyphs){
  if(glyphs.length<2||glyphs.length>16)return null;
  const root=doc.documentElement,results=[];
  for(let i=0;i<glyphs.length;i++){
    $("busyDetail").textContent=`Reading character ${i+1} of ${glyphs.length}…`;
    const clone=doc.cloneNode(true),cloneGlyphs=findGlyphElements(clone.documentElement);
    cloneGlyphs.forEach((el,index)=>{if(index!==i)el.remove();else{el.removeAttribute("style");el.removeAttribute("stroke");el.setAttribute("fill","#000");}});
    try{
      const canvas=cropArtwork(await renderSvgToCanvas(serializeSvg(clone)));
      const readings=[];
      for(const psm of [10,8,7]){
        const r=await recognize(canvas,psm);if(r.text)readings.push(r);
      }
      if(readings.length){
        const tally={};readings.forEach(r=>{for(const ch of r.text)tally[ch]=(tally[ch]||0)+Math.max(1,r.confidence);});
        results.push(Object.entries(tally).sort((a,b)=>b[1]-a[1])[0][0]);
      }else results.push("?");
    }catch{results.push("?");}
  }
  return results.join("");
}
async function extractSvgText(source){
  const doc=parseSvg(source),nodes=getTextNodes(doc);
  if(nodes.length)return {text:nodes.join("\n"),method:"SVG text elements"};
  const glyphs=findGlyphElements(doc.documentElement);
  if(glyphs.length>=2&&glyphs.length<=16){
    const glyphText=await perGlyphOcr(doc,glyphs);
    if(glyphText&&glyphText.replace(/\?/g,"").length>=2)return {text:glyphText,method:`Per-glyph OCR (${glyphText.length} characters)`};
  }
  $("busyDetail").textContent="Rendering SVG for OCR…";
  const canvas=cropArtwork(await renderSvgToCanvas(source));
  const readings=[];
  for(const psm of [7,8,13]){
    $("busyDetail").textContent=`Recognizing text (mode ${psm})…`;
    const r=await recognize(canvas,psm);if(r.text)readings.push({...r,psm});
  }
  if(!readings.length)return {text:"",method:"OCR (no alphanumeric characters recognized)"};
  const grouped={};
  readings.forEach(r=>{if(!grouped[r.text])grouped[r.text]=[];grouped[r.text].push(r);});
  const ranked=Object.entries(grouped).map(([text,items])=>({
    text,confidence:items.reduce((s,x)=>s+x.confidence,0)/items.length,support:items.length,
    score:items.reduce((s,x)=>s+x.confidence,0)/items.length+(items.length-1)*5
  })).sort((a,b)=>b.score-a.score);
  const best=ranked[0],alternatives=ranked.slice(1,4).map(x=>x.text);
  return {text:best.text,method:`Enhanced OCR; confidence ${Math.round(best.confidence)}%; agreement ${best.support}/3${alternatives.length?"; other readings: "+alternatives.join(" / "):""}`};
}
