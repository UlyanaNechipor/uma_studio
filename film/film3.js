// Рендер со смазом в движении: на каждый выходной кадр снимается несколько подкадров
// внутри интервала «открытой шторки», потом они усредняются (см. blur.py).
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{
 const FPS=25, SUB=+process.argv[4]||10, SHUTTER=0.52;   // 0,52 кадра — близко к 180° у кинокамеры; SUB подкадров, чтобы смаз был гладким, а не рваным
 const a=+process.argv[2], b=+process.argv[3], out='sub';
 fs.mkdirSync(out,{recursive:true});
 const br=await chromium.launch({channel:'chrome'});const p=await br.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 await p.goto('http://localhost:8781/scene2.html',{waitUntil:'networkidle'});
 await p.evaluate(()=>window.__ready);
 for(let i=a;i<b;i++){
   for(let j=0;j<SUB;j++){
     const t=(i + (j/SUB)*SHUTTER)/FPS;
     await p.evaluate(x=>window.__set(x),t);
     await p.screenshot({path:`${out}/${String(i).padStart(4,'0')}_${j}.jpg`,type:'jpeg',quality:92});
   }
 }
 console.log('кадры',a,'—',b);await br.close();})();
