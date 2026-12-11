import {valid,resolve,pack,unpack,ARTBOARD,zoomView,reorderSelection,alignAnchors,transformSelection,unionBounds,alignBounds,snapDelta,groupMembers,topGroup,selectionUnits,groupingPlan,createGroup,removeGroup,pruneGroups,duplicateGrouped,normalizeWorkspace,workspaceLayout,resizeWorkspace,PANEL_LIMITS,DEFAULT_BOARD,artboardsOf,boardOf,boardObjects,boardMotion,setBoardMotion,addArtboard,deleteArtboard,duplicateArtboard,replaceBoardObjects,reorderBoardSelection,captureAsset,instantiateAsset,appendBoardObjects,selectionLocked} from './core.mjs';

const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg',modules=['Color','Typography','Geometry','Pattern','Effects','Icon','Emblem','Composition','Motion','Interface'];let mode='Composition',selected='',past=[],future=[],t=1,drag=null,motion='Impact Pop';const selection=new Set(),geometryBounds=new Map();let focusedGroup='',activeBoard=DEFAULT_BOARD;
const make=(type,x=480,y=270)=>({id:crypto.randomUUID(),type,name:type,x,y,w:220,h:100,rotation:0,scale:1,fill:'#5D4ACF',stroke:'#FFD84A',outline:4,depth:6,text:'LOSTUNE',size:64,visible:true,points:5,opacity:1});
const initial=()=>({schemaVersion:'0.1.0',width:960,height:540,objects:[{...make('rectangle',480,270),w:960,h:540,fill:'#EAE5FF',outline:0,depth:0,name:'Background'},{...make('star',250,280),w:300,h:300,fill:'#FFD84A',stroke:'#5D4ACF'},{...make('text',530,170),rotation:-8,fill:'#FFD84A',stroke:'#5D4ACF',size:95},{...make('button',620,360),text:'CONTINUE',size:30}]});
let doc=initial();try{let d=JSON.parse(localStorage.getItem('lostune-design-core')||'null');if(valid(d))doc=d}catch{}resetBoard();

function persist(){projectPersist();try{localStorage.setItem('lostune-design-core',JSON.stringify(doc))}catch{}}
function snapshot(){past.push(JSON.stringify(doc));if(past.length>100)past.shift();future=[]}
function el(tag,attrs={},content){let n=document.createElementNS(NS,tag);for(let [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(content!==undefined)n.textContent=content;return n}
function currentObjects(){return boardObjects(doc,activeBoard)}
function reconcileBoard(){if(!artboardsOf(doc).some(b=>b.id===activeBoard))activeBoard=artboardsOf(doc)[0].id}
function resetBoard(){activeBoard=artboardsOf(doc)[0].id;selectOnly(currentObjects().at(-1)?.id)}
function placeOnBoard(o){if(activeBoard!==DEFAULT_BOARD)o.artboardId=activeBoard;return o}
function currentMotion(){return boardMotion(doc,activeBoard)}
function obj(){return currentObjects().find(o=>o.id===selected)}
function renderArtboards(){
 reconcileBoard();const picker=$('artboards');picker.replaceChildren();
 for(const b of artboardsOf(doc))picker.add(new Option(b.name,b.id));
 picker.value=activeBoard;$('deleteArtboard').disabled=artboardsOf(doc).length<=1||currentObjects().some(o=>o.locked);
 $('addArtboard').disabled=$('duplicateArtboard').disabled=artboardsOf(doc).length>=100;
}
function enterBoard(id){
 if(!artboardsOf(doc).some(b=>b.id===id))return;
 if(drag||pan)finishDrag({pointerId:(drag||pan).pointer},true);
 activeBoard=id;run++;t=1;$('time').value=100;selectOnly(currentObjects().at(-1)?.id);fitView();refresh()
}
function commitBoard(next,id){if(!next||!valid(next))return;snapshot();doc=next;enterBoard(id);persist()}
function createBoardUI(){
 const name=prompt('Artboard name','Artboard '+(artboardsOf(doc).length+1));if(!name?.trim())return;
 const id=crypto.randomUUID();commitBoard(addArtboard(doc,id,name),id)
}
function duplicateBoardUI(){
 const b=artboardsOf(doc).find(b=>b.id===activeBoard),name=prompt('Artboard name',b.name+' copy');if(!name?.trim())return;
 const id=crypto.randomUUID();commitBoard(duplicateArtboard(doc,activeBoard,id,name,()=>crypto.randomUUID()),id)
}
function renameBoardUI(){
 const boards=artboardsOf(doc),b=boards.find(b=>b.id===activeBoard),name=prompt('Artboard name',b.name);
 if(!name?.trim()||name.trim()===b.name)return;
 snapshot();doc.artboards=boards.map(x=>x.id===activeBoard?{...x,name:name.trim()}:x);persist();refresh()
}
function deleteBoardUI(){
 const boards=artboardsOf(doc),b=boards.find(b=>b.id===activeBoard);
 if(boards.length<=1||currentObjects().some(o=>o.locked)||!confirm('Delete artboard "'+b.name+'"? You can undo this change.'))return;
 const next=deleteArtboard(doc,activeBoard);if(next)commitBoard(next,artboardsOf(next)[0].id)
}
function selectOnly(id){focusedGroup='';selection.clear();selected=id||'';if(selected)selection.add(selected)}
function selectMany(ids,primary=ids.at(-1)){focusedGroup='';selection.clear();for(const id of ids)selection.add(id);selected=selection.has(primary)?primary:(ids.at(-1)||'')}
function selectedObjects(){return currentObjects().filter(o=>selection.has(o.id))}
function hasLockedSelection(){return selectionLocked(doc,selection)}
function toggleLayerLock(){
 const chosen=selectedObjects();if(!chosen.length)return;
 const lock=chosen.some(o=>o.locked!==true);snapshot();
 for(const o of chosen){if(lock)o.locked=true;else delete o.locked}
 persist();refresh();
}
function renderAssets(){
 const picker=$('assets'),previous=picker.value;picker.replaceChildren(new Option('Saved assets',''));
 for(const a of doc.assets||[])picker.add(new Option(a.name+' · '+a.objects.length,a.id));
 if([...picker.options].some(o=>o.value===previous))picker.value=previous;
 $('captureAsset').disabled=!selectedObjects().length||selectedObjects().length>200||(doc.assets||[]).length>=100;
 const chosen=doc.assets?.find(a=>a.id===picker.value);
 $('insertAsset').disabled=!chosen;$('deleteAsset').disabled=!chosen;
 const preview=$('assetPreview');preview.replaceChildren();
 if(!chosen){preview.setAttribute('hidden','');return}
 preview.removeAttribute('hidden');renderScope='asset-preview';clipCounter=0;
 for(const o of chosen.objects){if(!o.visible)continue;const g=el('g',{transform:'translate('+o.x+' '+o.y+') rotate('+o.rotation+') scale('+o.scale+')',opacity:o.opacity});artwork(g,o);preview.append(g)}
 const b=preview.getBBox();preview.setAttribute('viewBox',[b.x-12,b.y-12,Math.max(24,b.width+24),Math.max(24,b.height+24)].join(' '));
}
function captureAssetUI(){
 const name=prompt('Asset name',selectedObjects().length===1?obj()?.name||'Asset':'Asset');if(!name?.trim())return;
 const id=crypto.randomUUID(),next=captureAsset(doc,selection,id,name);if(!next){$('status').textContent='Asset limit reached or invalid selection';return}
 snapshot();doc=next;persist();refresh();$('assets').value=id;renderAssets()
}
function insertAssetUI(){
 const next=instantiateAsset(doc,$('assets').value,activeBoard,()=>crypto.randomUUID());if(!next)return;
 snapshot();doc=next.document;run++;t=1;$('time').value=100;selectMany(next.ids);persist();refresh()
}
function deleteAssetUI(){
 const asset=doc.assets?.find(a=>a.id===$('assets').value);if(!asset||!confirm('Delete asset "'+asset.name+'"? Placed copies will remain.'))return;
 snapshot();doc.assets=doc.assets.filter(a=>a.id!==asset.id);persist();refresh()
}
function toggleSelection(id){focusedGroup='';if(selection.has(id)){selection.delete(id);if(selected===id)selected=[...selection].at(-1)||''}else{selection.add(id);selected=id}}
function reconcileSelection(){const ids=new Set(currentObjects().map(o=>o.id));for(const id of selection)if(!ids.has(id))selection.delete(id);if(!selection.has(selected))selected=[...selection].at(-1)||''}
function pickLayer(id,event){if(event.shiftKey||event.ctrlKey||event.metaKey)toggleSelection(id);else selectOnly(id);refresh()}
function chooseGroup(id,additive=false){
 const members=groupMembers(doc,id).map(o=>o.id);if(!members.length)return;
 if(additive){const ids=new Set(selection),remove=members.every(id=>ids.has(id));for(const id of members)remove?ids.delete(id):ids.add(id);selectMany([...ids])}
 else{selectMany(members);focusedGroup=id}
}
function exactGroup(){
 if(focusedGroup&&doc.groups?.some(g=>g.id===focusedGroup)){
  const ids=groupMembers(doc,focusedGroup).map(o=>o.id);if(ids.length===selection.size&&ids.every(id=>selection.has(id)))return focusedGroup
 }
 const units=selectionUnits(doc,selection);return units.length===1&&units[0].kind==='group'?units[0].id:'';
}
function groupSelection(){
 const plan=groupingPlan(doc,selection);if(!plan||hasLockedSelection())return;
 const name=prompt('Group name','Group');if(!name?.trim())return;
 const id=crypto.randomUUID(),next=createGroup(doc,selection,id,name);
 if(!next||!valid(next))return;snapshot();doc=next;focusedGroup=id;persist();refresh();
}
function ungroupSelection(){
 const id=exactGroup();if(!id||hasLockedSelection())return;
 const next=removeGroup(doc,id);if(!next)return;snapshot();doc=next;focusedGroup='';persist();refresh();
}
function renameGroup(){
 const id=exactGroup(),group=doc.groups?.find(g=>g.id===id);if(!group||hasLockedSelection())return;
 const name=prompt('Group name',group.name);if(!name?.trim()||name.trim()===group.name)return;
 snapshot();group.name=name.trim();persist();refresh();
}
function renderGroupTree(){
 const tree=$('groupTree');tree.replaceChildren();
 const groups=(doc.groups||[]).filter(g=>groupMembers(doc,g.id).some(o=>boardOf(o)===activeBoard)),chosen=exactGroup();
 function branch(parent,depth){
  for(const g of groups.filter(g=>g.parentId===parent)){
   const members=groupMembers(doc,g.id),b=document.createElement('button');b.type='button';b.dataset.groupId=g.id;
   b.textContent=g.name+' · '+members.length;b.style.paddingLeft=(8+depth*12)+'px';b.className=members.length&&members.every(o=>selection.has(o.id))?'active':'';
   b.setAttribute('aria-pressed',String(b.className==='active'));b.onclick=e=>{chooseGroup(g.id,e.shiftKey||e.ctrlKey||e.metaKey);refresh()};tree.append(b);branch(g.id,depth+1)
  }
 }
 branch(undefined,0);
 $('group').disabled=hasLockedSelection()||!groupingPlan(doc,selection);$('ungroup').disabled=hasLockedSelection()||!chosen;$('renameGroup').disabled=hasLockedSelection()||!chosen;
 tree.hidden=!groups.length;
}
function applyAlignment(axis,operation){if(hasLockedSelection())return;
 const patches=alignAnchors(selectedObjects(),axis,operation);
 const changes=patches.filter(p=>doc.objects.find(o=>o.id===p.id)?.[axis]!==p[axis]);
 if(!changes.length)return;snapshot();for(const patch of changes)doc.objects.find(o=>o.id===patch.id)[axis]=patch[axis];persist();refresh();
}
function applyBoundsAlignment(axis,edge){if(hasLockedSelection())return;
 const items=selectedObjects().filter(o=>geometryBounds.has(o.id)).map(o=>({...o,bounds:geometryBounds.get(o.id)}));
 const patches=alignBounds(items,axis,edge);
 if(!patches.some(p=>doc.objects.find(o=>o.id===p.id)[axis]!==p[axis]))return;
 snapshot();for(const patch of patches)doc.objects.find(o=>o.id===patch.id)[axis]=patch[axis];persist();refresh();
}
function multiInspector(p,objects){
 const title=document.createElement('p');title.textContent='Transform selection · object anchors';p.append(title);
 const buttons=[['Align X centers','alignX','x','center'],['Align Y centers','alignY','y','center'],['Distribute X','distributeX','x','distribute'],['Distribute Y','distributeY','y','distribute']];
 const grid=document.createElement('div');grid.className='multiActions';
 for(const [label,id,axis,operation] of buttons){const b=document.createElement('button');b.textContent=label;b.id=id;b.disabled=operation==='distribute'&&objects.length<3;b.onclick=()=>applyAlignment(axis,operation);grid.append(b)}
 p.append(grid);
 const edges=document.createElement('div');edges.className='multiActions';
 for(const [label,id,axis,edge] of [['Align left','alignLeft','x','min'],['Align right','alignRight','x','max'],['Align top','alignTop','y','min'],['Align bottom','alignBottom','y','max'],['Align visual X','alignBoundsX','x','center'],['Align visual Y','alignBoundsY','y','center']]){
  const b=document.createElement('button');b.textContent=label;b.id=id;b.onclick=()=>applyBoundsAlignment(axis,edge);edges.append(b);
 }
 p.append(edges);
 const note=document.createElement('small');note.textContent='Drag or use arrow keys to move all selected objects. Master editing requires one selection.';p.append(note)
}
function resolved(o){return resolve(doc,o)}
function originalShape(o){let a={fill:o.fill,stroke:o.stroke,'stroke-width':o.outline,'stroke-linejoin':'round'};if(o.type==='text')return el('text',{...a,'paint-order':'stroke','font-size':o.size,'font-weight':900,'font-family':(o.font||'Rammetto One')+',Arial,sans-serif','text-anchor':'middle','dominant-baseline':'central'},o.text);if(o.type==='circle'||o.type==='emblem')return el('ellipse',{...a,rx:o.w/2,ry:o.h/2});if(o.type==='star'||o.type==='icon'){let p=Array.from({length:Math.max(3,Math.min(20,o.points))*(o.polygon?1:2)},(_,i)=>{let a=i*Math.PI*(o.polygon?2:1)/Math.max(3,Math.min(20,o.points))-Math.PI/2,r=o.polygon?1:i%2?.48:1;return [Math.cos(a)*o.w/2*r,Math.sin(a)*o.h/2*r].join(',')}).join(' ');return el('polygon',{...a,points:p})}return el('rect',{...a,x:-o.w/2,y:-o.h/2,width:o.w,height:o.h,rx:o.type==='button'?24:0})}

let clipCounter=0,renderScope='stage';

const emblemDefaults={domain:'Offense',silhouette:'Star',symbol:'Fist',tier:1,metalWidth:5,relief:2.5,symbolScale:65,symbolRotation:0,modifier:'None',modifierScale:25,shine:25,symbolColor:'#FFD84A'};
function emblemShape(o){
 const v={...emblemDefaults,...o},g=el('g',{transform:'scale('+o.w/100+' '+o.h/100+')'}),root=el('g');root.append(g);
 const metals=[['#F2B58B','#B4774B','#99552F'],['#F1F5F9','#A4B0BE','#65717D'],['#FFF0B5','#C9A363','#99703A']],metal=metals[Math.max(0,Math.min(2,Math.round(v.tier)-1))],rb=v.domain==='Rhythm Bonus';
 const outline=(fill,stroke,sw,offset=0)=>{let attrs={fill,stroke,'stroke-width':sw,'stroke-linejoin':'round',transform:'translate(0 '+offset+')'};if(v.silhouette==='Circle'||rb)return el('circle',{...attrs,r:43});if(v.silhouette==='Free')return el('path',{...attrs,d:'M-36 -23 Q-20 -48 4 -39 Q35 -50 43 -16 L36 27 Q14 48 -12 39 Q-46 38 -42 5Z'});let n=({Star:5,Radial:12,Triangle:3,Diamond:4,Square:4,Hexagon:6,Octagon:8})[v.silhouette]||6,star=['Star','Radial'].includes(v.silhouette),count=n*(star?2:1),angle=v.silhouette==='Square'?Math.PI/4:-Math.PI/2;return el('polygon',{...attrs,points:Array.from({length:count},(_,i)=>{let a=angle+i*Math.PI*2/count,r=star&&i%2?32:43;return Math.cos(a)*r+','+Math.sin(a)*r}).join(' ')})};
 if(rb){g.append(outline('#24213B','#5D4ACF',3));for(let i=0;i<2;i++)g.append(el('ellipse',{rx:48,ry:25,fill:'none',stroke:i?'#FFD84A':'#A05BE8','stroke-width':4,transform:'rotate('+(i?45:-45)+')'}))}
 else{
 const defs=el('defs'),uid=renderScope+'-enamel-'+(++clipCounter);g.append(defs);
 const gradient=(name,stops)=>{const id=uid+'-'+name,n=el('linearGradient',{id,x1:'12%',y1:'0%',x2:'88%',y2:'100%'});for(const [offset,color,opacity=1] of stops)n.append(el('stop',{offset,'stop-color':color,'stop-opacity':opacity}));defs.append(n);return 'url(#'+id+')'};
 const rim=gradient('rim',[['0%',metal[2]],['18%',metal[0]],['38%',metal[1]],['52%',metal[2]],['72%',metal[0]],['100%',metal[2]]]);
 const enamel=gradient('face',[['0%',tone(v.fill,2)],['42%',v.fill],['100%',tone(v.fill,6)]]);
 const gloss=gradient('gloss',[['0%','#FFFFFF',Math.min(.45,v.shine/100)],['42%','#FFFFFF',.04],['65%','#FFFFFF',0],['100%','#FFFFFF',0]]);
 g.append(outline(metal[2],metal[2],v.metalWidth,v.relief));
 g.append(outline(enamel,rim,v.metalWidth));
 g.append(outline(gloss,'none',0));
 g.append(outline('none',metal[2],.65));
 g.append(outline('none',rim,Math.max(.5,v.metalWidth*.24)));
 }
 const sym=detailedShape({...o,type:'icon',symbol:v.symbol,w:v.symbolScale,h:v.symbolScale,fill:v.symbolColor,stroke:rb?'#5D4ACF':metal[1],outline:2});sym.setAttribute('transform','rotate('+v.symbolRotation+')');g.append(sym);
 if(v.modifier!=='None'){let m=el('g',{transform:'translate(30 30) scale('+v.modifierScale/25+')'});m.append(el('circle',{r:12,fill:'#24213B',stroke:rb?'#FFD84A':metal[0],'stroke-width':2}));m.append(el('text',{'font-size':18,'font-weight':900,fill:'#FAF9FF','text-anchor':'middle','dominant-baseline':'central'},({Increase:'+',Reduction:'−',Recovery:'↶',Duplication:'×2',Reflect:'↩',Protection:'●'})[v.modifier]||'+'));g.append(m)}
 return root
}

function detailedShape(o){
 if(o.type==='emblem')return emblemShape(o);
 const g=el('g'),w=o.w,h=o.h, f=o.fill,s=o.stroke;
 const add=(tag,a)=>g.append(el(tag,a));
 const path=(d,fill=f,stroke=s,sw=3)=>add('path',{d,fill,stroke,'stroke-width':sw,'stroke-linejoin':'round','stroke-linecap':'round'});
 if(o.type==='pattern'){
 add('rect',{x:-w/2,y:-h/2,width:w,height:h,fill:f});
 const id=renderScope+'-clip-'+(++clipCounter),clip=el('clipPath',{id});clip.append(el('rect',{x:-w/2,y:-h/2,width:w,height:h}));g.append(clip);
 const p=el('g',{'clip-path':'url(#'+id+')'});g.append(p);const step=Math.max(12,Math.sqrt(w*h/2500),Math.min(120,o.spacing||32)),n=o.pattern||'Halftone';
 const put=(tag,a)=>p.append(el(tag,a));
 if(n==='Concentric Circles'){for(let r=step;r<Math.hypot(w,h)/2;r+=step)put('circle',{r,fill:'none',stroke:s,'stroke-width':step/5})}
 else if(n==='Diagonal Stripes'){for(let x=-w/2-h;x<w/2+h;x+=step)put('path',{d:'M'+x+' '+(-h/2)+' l'+h+' '+h,stroke:s,'stroke-width':step/3})}
 else for(let x=-w/2;x<w/2;x+=step)for(let y=-h/2;y<h/2;y+=step){let i=Math.round((x+w/2)/step),j=Math.round((y+h/2)/step);if(n==='Checkerboard'){if((i+j)%2===0)put('rect',{x,y,width:step,height:step,fill:s})}else if(n==='Grid'){put('rect',{x,y,width:step,height:step,fill:'none',stroke:s,'stroke-width':1})}else if(n==='Star Pattern'){put('path',{d:'M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z',transform:'translate('+ (x+step/2)+' '+(y+step/2)+')',fill:s})}else put('circle',{cx:x+step/2,cy:y+step/2,r:step*.28,fill:s})}return g}
 if(o.type==='icon'&&o.symbol){let k=el('g',{transform:'scale('+w/100+' '+h/100+')'});g.append(k);const p=(d,fill=f,stroke=s,sw=2)=>k.append(el('path',{d,fill,stroke,'stroke-width':sw,'stroke-linejoin':'round','stroke-linecap':'round'}));const c=(cx,cy,r,fill=f)=>k.append(el('circle',{cx,cy,r,fill,stroke:s,'stroke-width':2}));const line=(d)=>p(d,'none',f,7);
 switch(o.symbol){
 case 'Heart':p('M0 38 C-80 -10 -34 -65 0 -28 C34 -65 80 -10 0 38Z');break;
 case 'Candy':p('M-25 -12 L-48 -30 L-48 30 L-25 12 M25 -12 L48 -30 L48 30 L25 12');p('M-30 0 Q-30 -24 0 -24 Q30 -24 30 0 Q30 24 0 24 Q-30 24 -30 0Z');p('M-12 -22 L12 22 M4 -23 L26 12','none',s,5);break;
 case 'Fist':p('M-35 8 L-35 -17 Q-35 -28 -24 -28 L-18 -17 L-18 -33 Q-8 -43 0 -32 L0 -36 Q12 -44 18 -30 L18 -26 Q35 -35 36 -18 L36 13 L22 36 H-18Z');break;
 case 'Palm':p('M-17 40 L-37 5 Q-43 -10 -32 -12 L-18 3 V-32 Q-12 -45 -5 -32 V-8 V-40 Q4 -48 10 -38 V-8 V-33 Q19 -43 24 -31 V-5 V-22 Q35 -32 39 -18 V15 L20 40Z');break;
 case 'Speed Arrow':p('M-44 -14 H5 V-34 L45 0 L5 34 V14 H-44Z');break;
 case 'Target':c(0,0,42);c(0,0,28,s);c(0,0,13,f);break;
 case 'Smile':c(0,0,42);p('M-20 8 Q0 32 20 8','none',s,5);c(-15,-12,4,s);c(15,-12,4,s);break;
 case 'Flower':case 'Clover':for(let i=0;i<(o.symbol==='Flower'?5:4);i++){let a=i*Math.PI*2/(o.symbol==='Flower'?5:4);c(Math.cos(a)*23,Math.sin(a)*23,19)}c(0,0,13,s);break;
 case 'Musical Note':p('M-8 24 V-38 L35 -45 V-24 L4 -18 V24 Q0 43 -20 39 Q-38 33 -24 20 Q-17 15 -8 24Z');break;
 case 'Lightning':p('M10 -48 L-35 8 H-5 L-14 48 L38 -13 H8Z');break;
 case 'Thorns':p('M-45 35 L-30 -30 L-12 10 L0 -45 L15 10 L33 -30 L45 35Z');break;
 case 'Coin':c(0,0,43);c(0,0,33,s);p('M0 -23 L16 0 L0 23 L-16 0Z');break;
 case 'Clock':c(0,0,43);p('M0 -28 V0 L22 13','none',s,6);break;
 case 'Repeat':line('M-30 -10 A32 32 0 0 1 30 -10 M30 10 A32 32 0 0 1 -30 10');p('M30 -30 L43 -7 L17 -7Z');p('M-30 30 L-43 7 L-17 7Z');break;
 case 'Speaker':p('M-43 -15 H-22 L7 -38 V38 L-22 15 H-43Z');line('M20 -20 Q40 0 20 20 M32 -33 Q60 0 32 33');break;
 case 'Key':c(-22,-16,20);p('M-9 -3 L40 38 L29 48 L15 34 L5 42 L-5 31 L5 22 L-18 0Z');break;
 case 'Keyboard':p('M-46 -25 H46 V25 H-46Z');for(let i=0;i<7;i++)p('M'+(-34+i*12)+' -25 V25','none',s,2);break;
 case 'Sparkle':p('M0 -48 Q7 -7 48 0 Q7 7 0 48 Q-7 7 -48 0 Q-7 -7 0 -48Z');break;
 case 'Shock Ring':c(0,0,42,'none');break;
 case 'Motion Arc':line('M-42 20 Q0 -60 42 20');break;
 case 'Speed Lines':for(let i=0;i<5;i++)line('M-45 '+(-30+i*15)+' H'+(25-i*5));break;
 case 'Bubble Cluster':c(-20,10,20);c(20,-15,24);c(25,27,12);break;
 case 'Confetti':for(let i=0;i<8;i++){let a=i*2.4;p('M'+(Math.cos(a)*35)+' '+(Math.sin(a)*35)+' l8 -6 l5 9 l-8 6Z')}break;
 case 'Zigzag':line('M-45 20 L-25 -20 L-5 20 L15 -20 L35 20');break;
 case 'Rhythm Wave':line('M-45 0 Q-30 -45 -15 0 T15 0 T45 0');break;
 case 'Energy Rays':for(let i=0;i<10;i++){let a=i*Math.PI/5;line('M'+Math.cos(a)*18+' '+Math.sin(a)*18+' L'+Math.cos(a)*45+' '+Math.sin(a)*45)}break;
 case 'Halftone Burst':for(let i=0;i<25;i++){let a=i*2.4,r=Math.sqrt(i)*8;c(Math.cos(a)*r,Math.sin(a)*r,Math.max(2,6-i*.15))}break;
 default:let n=o.symbol==='Pop Star'?5:12;p(Array.from({length:n*2},(_,i)=>{let a=i*Math.PI/n-Math.PI/2,r=i%2?20:46;return (i?'L':'M')+Math.cos(a)*r+' '+Math.sin(a)*r}).join(' ')+'Z');}
 return g}
 return originalShape(o)
}

const typographyDefaults={font:'Rammetto One',tracking:-2,glyphRotation:0,glyphScale:0,curve:0,skew:0,weight:400,outerOutline:0,outerColor:'#FAF9FF',shadowColor:'#24213B',effect:'Flat'};
const metricsContext=document.createElement('canvas').getContext('2d');
function textShape(o){const v={...typographyDefaults,...o},g=el('g',{transform:'skewX('+v.skew+')'}),chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(v.text||''),x=>x.segment):Array.from(v.text||''),font=v.font+',Arial,sans-serif';let ctx=metricsContext;ctx.font=v.weight+' '+v.size+'px "'+v.font+'"';let widths=chars.map(c=>ctx.measureText(c).width),kern=chars.map((c,i)=>i+1<chars.length?ctx.measureText(c+chars[i+1]).width-widths[i]-widths[i+1]:0),total=widths.reduce((a,b)=>a+b,0)+kern.reduce((a,b)=>a+b,0)+Math.max(0,chars.length-1)*v.tracking,x=-total/2;chars.forEach((c,i)=>{let center=x+widths[i]/2,y=v.curve*Math.pow((i-(chars.length-1)/2)/Math.max(1,chars.length/2),2),scale=1+v.glyphScale/100*Math.sin(i*2.4),rot=v.glyphRotation*Math.sin(i*2.4),a={'font-family':font,'font-size':v.size,'font-weight':v.weight,'text-anchor':'middle','dominant-baseline':'central','paint-order':'stroke','stroke-linejoin':'round'},p=el('g',{transform:'translate('+center+' '+y+') rotate('+rot+') scale('+scale+')'});if(v.outerOutline>0)p.append(el('text',{...a,fill:v.fill,stroke:v.outerColor,'stroke-width':v.outline+v.outerOutline*2},c));p.append(el('text',{...a,fill:v.fill,stroke:v.stroke,'stroke-width':v.outline},c));g.append(p);x+=widths[i]+kern[i]+v.tracking});return g}

function rgb(hex){return hex.match(/[0-9a-f]{2}/gi).map(x=>parseInt(x,16)/255)}
function linear(x){return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}
function lab(hex){let [r,g,b]=rgb(hex).map(linear),l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]}
function fromLab(L,A,B){let l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,s=(L-.0894841775*A-1.291485548*B)**3;return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]}
function tone(hex,i){if(i===4)return hex;let [L,A,B]=lab(hex),target=i<4?L+(.97-L)*(4-i)/4:L-(L-.19)*(i-4)/4,c=1,v;for(let j=0;j<40;j++){v=fromLab(target,A*c,B*c);if(v.every(x=>x>=0&&x<=1))break;c*=.9}return '#'+v.map(x=>Math.round(Math.max(0,Math.min(1,x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))*255).toString(16).padStart(2,'0')).join('')}
function contrast(a,b){let lum=x=>rgb(x).map(linear).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function colorTools(){let p=$('props'),o=obj();if(!o||mode!=='Color')return;let title=document.createElement('p');title.textContent='OKLCH tonal scale · 100–900';p.append(title);for(let i=0;i<9;i++){let c=tone(resolved(o).fill,i),b=document.createElement('button');b.style.background=c;b.style.color=contrast(c,'#FFFFFF')>=4.5?'white':'black';b.textContent=(i+1)*100+' · '+c;b.onclick=()=>{snapshot();if(o.masterId)o.overrides={...o.overrides,fill:c};else o.fill=c;persist();refresh()};p.append(b)}let t=document.createElement('p'),ratio=contrast(resolved(o).fill,resolved(o).stroke);t.textContent='Fill / stroke contrast: '+ratio.toFixed(2)+':1 · '+(ratio>=4.5?'AA normal text':ratio>=3?'Large text / graphics':'Below reference');p.append(t)}
const uiDefaults={component:'Button',state:'Default',surface:'Solid',radius:24,progress:65};
function componentShape(o){let v={...uiDefaults,...o},g=el('g'),w=v.w,h=v.h,fill=v.state==='Disabled'?'#918AA8':v.fill,stroke=v.state==='Focused'?'#FFD84A':v.stroke,sw=v.state==='Focused'?Math.max(6,v.outline):v.outline;
const rect=(x,y,w,h,f=fill,r=v.radius)=>el('rect',{x,y,width:w,height:h,rx:Math.min(r,h/2,w/2),fill:f,stroke,'stroke-width':sw});
if(v.surface!=='Surface Free'&&v.component!=='Dialogue'){
 let face=fill;
 if(v.surface==='Solid'&&/^#[0-9a-f]{6}$/i.test(fill)){
 const id=renderScope+'-ui-'+(++clipCounter),defs=el('defs'),grad=el('linearGradient',{id,x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
 const colors=v.state==='Pressed'?[tone(fill,6),fill,tone(fill,3)]:[tone(fill,3),fill,tone(fill,6)];
 colors.forEach((color,i)=>grad.append(el('stop',{offset:[0,42,100][i]+'%','stop-color':color})));defs.append(grad);g.append(defs);face='url(#'+id+')';
 }
 let b=rect(-w/2,-h/2,w,h,v.surface==='Outline Only'?'none':face);
 if(v.surface==='Translucent')b.setAttribute('fill-opacity','.55');g.append(b);
 if(v.surface==='Solid'&&v.state!=='Disabled'&&v.state!=='Locked'){
 const inset=Math.min(5,w/8,h/8);g.append(el('rect',{x:-w/2+inset,y:-h/2+inset,width:w-2*inset,height:h-2*inset,rx:Math.max(0,Math.min(v.radius-inset,h/2-inset,w/2-inset)),fill:'none',stroke:'#FFFFFF','stroke-opacity':v.state==='Pressed'?.08:.24,'stroke-width':1.5}));
 }
 if(v.state==='Selected')g.append(el('rect',{x:-w/2+4,y:-h/2+4,width:Math.max(0,w-8),height:Math.max(0,h-8),rx:Math.max(0,Math.min(v.radius-4,h/2-4,w/2-4)),fill:'none',stroke:'#24CBB0','stroke-width':3}));
 }
if(v.component==='Gauge'){g.append(rect(-w*.44,-h*.12,w*.88,h*.24,'#24213B'));g.append(rect(-w*.44,-h*.12,w*.88*v.progress/100,h*.24,'#FFD84A'))}
if(v.component==='Tabs'){for(let i=0;i<3;i++)g.append(rect(-w/2+i*w/3,-h/2,w/3-4,h,i===0?'#FFD84A':fill))}
if(v.component==='Control'){g.append(rect(-w*.4,-h*.08,w*.8,h*.16,'#24213B'));g.append(el('circle',{cx:-w*.4+w*.8*v.progress/100,r:h*.22,fill:'#FFD84A'}))}
if(v.component==='Focus Indicator')g.append(rect(-w/2,-h/2,w,h,'none'));
if(v.component==='Input Prompt')g.append(el('circle',{cx:-w*.38,r:h*.3,fill:'#20D68B'}));
if(v.component==='Slot')g.append(el('circle',{cx:-w*.32,r:h*.28,fill:'#EF59A5'}));
if(v.state==='Locked')g.append(el('text',{x:w*.4,y:-h*.25,fill:'#FFD84A','font-size':20},'×'));
return g}

function shape(o){if(o.type==='button')return componentShape(o);let v={...typographyDefaults,...o};if(o.type==='text')return textShape(v);let g=el('g');if(v.outerOutline>0){let outer=detailedShape({...v,fill:v.outerColor,stroke:v.outerColor,outline:v.outline+v.outerOutline*2});g.append(outer)}g.append(detailedShape(v));return g}
function motionState(o,i){
const m=currentMotion()||{},kind=m.name||'Impact Pop',a=t===1?1:Math.max(0,Math.min(1,(t-i*Math.min(m.stagger??.04,.7/Math.max(1,currentObjects().length)))/.7)),u=1-a,k=m.intensity??1,w=Math.sin(a*Math.PI*2),back=1+2.5*(a-1)**3+1.5*(a-1)**2;
let sx=1,sy=1,dx=0,dy=0,dr=0,sk=0,alpha=Math.min(1,a*5),tracking=0;
if(t===1)return {sx,sy,dx,dy,dr,sk,alpha:1,tracking};
switch(kind){
case 'Impact Pop':sx=sy=back;break;
case 'Letter Cascade':dy=-90*u*k;dr=-15*u*k;break;
case 'Elastic Title':sx=sy=1-Math.cos(a*14)*Math.exp(-a*7)*k;break;
case 'Tracking Reveal':tracking=40*u*k;break;
case 'Perspective Entry':sk=45*u*k;sx=1-.6*u*k;dx=100*u*k;break;
case 'Wave Letters':dy=60*Math.sin(a*8+i*.7)*u*k;break;
case 'Squash & Stretch':sx=1+.5*Math.sin(a*10)*u*k;sy=1-.5*Math.sin(a*10)*u*k;break;
case 'Elastic Bounce':dy=-130*Math.abs(Math.sin(a*10))*u*k;break;
case 'Rhythmic Pulse':sx=sy=1+.25*w*k;alpha=1;break;
case 'Impact Shake':dx=35*Math.sin(a*45)*u*k;dy=12*Math.cos(a*39)*u*k;alpha=1;break;
case 'Spin':dr=360*u*k;break;
case 'Float & Drift':dy=30*w*k;dx=15*Math.sin(a*4)*u*k;alpha=1;break;
case 'Radial Burst':dx=(o.x-480)*u*k;dy=(o.y-270)*u*k;sx=sy=back;break;
case 'Converge':dx=(480-o.x)*u*k;dy=(270-o.y)*u*k;break;
case 'Flicker':alpha=a>.8?1:(Math.floor(a*20)%2?.25:1);break;
case 'Directional Sweep':dx=500*u*k;break;
case 'Dissolve':alpha=a;break;
case 'Compositional Assembly':dx=(i%2?1:-1)*300*u*k;dy=100*u*k;dr=(i%2?1:-1)*15*u*k;sx=sy=back;break;
case 'Shared Element':dx=(480-o.x)*u*k;dy=(270-o.y)*u*k-100*Math.sin(a*Math.PI)*k;sx=sy=.4+.6*a;break;
case 'Graphic Wipe':dx=960*u*k;alpha=1;break;
}return {sx:Math.max(.01,sx),sy:Math.max(.01,sy),dx,dy,dr,sk,alpha,tracking}}
function componentInk(o){
 const v={...uiDefaults,...o},base=v.state==='Disabled'?'#918AA8':v.fill;
 if(v.surface==='Surface Free'||v.surface==='Outline Only'||v.component==='Dialogue'||!/^#[0-9a-f]{6}$/i.test(base))return '#FAF9FF';
 const backgrounds=v.surface==='Solid'?[tone(base,3),base,tone(base,6)]:[base];
 const candidates=['#FAF9FF','#24213B','#FFFFFF','#000000'];
 return candidates.reduce((best,c)=>Math.min(...backgrounds.map(b=>contrast(c,b)))>Math.min(...backgrounds.map(b=>contrast(best,b)))?c:best);
}
function componentLabels(g,o){
 const v={...uiDefaults,...o},w=v.w,h=v.h;
 const label=(text,x,y,maxWidth,maxHeight,ink=componentInk(v))=>{
  const ctx=metricsContext;ctx.font='800 '+v.size+'px Nunito';
  const measured=ctx.measureText(text).width;
  const size=Math.max(1,Math.min(v.size,maxHeight,measured>0?v.size*maxWidth/measured:v.size));
  g.append(el('text',{x,y,'font-size':size,'font-weight':800,'font-family':'Nunito,Arial,sans-serif',fill:ink,'text-anchor':'middle','dominant-baseline':'central'},text));
 };
 if(v.component==='Tabs'){
  const names=String(v.text||'').split('|').slice(0,3);
  names.forEach((name,i)=>label(name,-w/2+(i+.5)*w/3-2,0,w/3-14,h*.6,i===0?'#24213B':componentInk({...v,surface:'Translucent'})));
 }else if(v.component==='Gauge'||v.component==='Control'){
  label(String(v.text||''),0,-h*.32,w*.84,h*.3);
 }else if(v.component==='Input Prompt'||v.component==='Slot'){
  label(String(v.text||''),w*.15,0,w*.58,h*.6);
 }else if(v.component!=='Focus Indicator'){
  label(String(v.text||''),0,0,w*.84,h*.7);
 }
}
function artwork(g,o){const depth=Math.max(0,Math.min(100,Number(o.depth)||0));if(depth&&o.type!=='emblem'&&o.type!=='pattern'&&!(o.type==='button'&&(o.surface==='Surface Free'||o.surface==='Outline Only'||o.component==='Dialogue'))){const steps=Math.min(24,Math.ceil(depth));let cachedShadow=null;for(let i=steps;i>=1;i--){const d=depth*i/steps,color=o.shadowColor||'#24213B',shadow=o.type==='text'&&cachedShadow?cachedShadow.cloneNode(true):o.type==='button'?el('rect',{x:-o.w/2,y:-o.h/2,width:o.w,height:o.h,rx:Math.min(o.radius??24,o.w/2,o.h/2),fill:color}):shape({...o,fill:color,stroke:color,outerOutline:0});if(o.type==='text'&&!cachedShadow)cachedShadow=shadow.cloneNode(true);const intrinsic=shadow.getAttribute('transform');shadow.setAttribute('transform','translate('+d+' '+d+')'+(intrinsic?' '+intrinsic:''));g.append(shadow)}}g.append(shape(o));if(o.type==='button')componentLabels(g,o)}
function documentBounds(g,stage){
 const box=g.getBBox(),matrix=stage.getScreenCTM()?.inverse().multiply(g.getScreenCTM());
 if(!matrix)return null;
 const corners=[[box.x,box.y],[box.x+box.width,box.y],[box.x,box.y+box.height],[box.x+box.width,box.y+box.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(matrix));
 return {left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
}
function selectionBounds(){return unionBounds([...selection].map(id=>geometryBounds.get(id)).filter(Boolean))}
function drawEditorOverlay(){
 const s=$('stage');s.querySelector('[data-editor-overlay]')?.remove();
 if(t!==1)return;
 const b=selectionBounds(),overlay=el('g',{'data-editor-overlay':'true','pointer-events':'none'});
 const ctm=s.getScreenCTM(),unit=ctm?1/Math.max(.0001,Math.hypot(ctm.a,ctm.b)):1;
 if($('snapGrid').checked){
  const step=Number($('gridStep').value),vb=s.viewBox.baseVal;
  if(step>0){
   const spacing=step*Math.max(1,Math.ceil(12/(step/unit)));
   const lines=el('g',{stroke:'#625C78','stroke-width':unit*.7,opacity:.35});
   for(let x=Math.ceil(vb.x/spacing)*spacing;x<vb.x+vb.width;x+=spacing)lines.append(el('line',{x1:x,x2:x,y1:vb.y,y2:vb.y+vb.height}));
   for(let y=Math.ceil(vb.y/spacing)*spacing;y<vb.y+vb.height;y+=spacing)lines.append(el('line',{x1:vb.x,x2:vb.x+vb.width,y1:y,y2:y}));
   overlay.append(lines);
  }
 }
 if(b&&!hasLockedSelection()&&selectedObjects().every(o=>resolved(o).visible)){
  const pad=5*unit,l=b.left-pad,r=b.right+pad,top=b.top-pad,bottom=b.bottom+pad;
  overlay.append(el('rect',{x:l,y:top,width:r-l,height:bottom-top,fill:'none',stroke:'#39BCEB','stroke-width':unit}));
  const handle=(x,y,kind,corner)=>{
   const node=el('rect',{x:x-4.5*unit,y:y-4.5*unit,width:9*unit,height:9*unit,rx:unit,fill:'#FAF9FF',stroke:'#5D4ACF','stroke-width':unit,'data-transform-handle':kind,'data-corner':corner,'pointer-events':'all',cursor:corner==='nw'||corner==='se'?'nwse-resize':corner==='ne'||corner==='sw'?'nesw-resize':'grab'});
   overlay.append(node);
  };
  for(const [corner,x,y] of [['nw',l,top],['ne',r,top],['sw',l,bottom],['se',r,bottom]])handle(x,y,'scale',corner);
  const ry=top-22*unit;
  overlay.append(el('line',{x1:b.cx,y1:top,x2:b.cx,y2:ry,stroke:'#39BCEB','stroke-width':unit}));
  overlay.append(el('circle',{cx:b.cx,cy:ry,r:5*unit,fill:'#FFD84A',stroke:'#5D4ACF','stroke-width':unit,'data-transform-handle':'rotate','pointer-events':'all',cursor:'grab'}));
  overlay.append(el('circle',{cx:b.cx,cy:b.cy,r:2.5*unit,fill:'#39BCEB',stroke:'#24213B','stroke-width':unit*.7}));
 }
 if(drag?.guides){const vb=s.viewBox.baseVal;
  for(const [axis,value] of Object.entries(drag.guides))overlay.append(el('line',axis==='x'?{x1:value,x2:value,y1:vb.y,y2:vb.y+vb.height,stroke:'#EF59A5','stroke-width':unit,'stroke-dasharray':(4*unit)+' '+(3*unit)}:{x1:vb.x,x2:vb.x+vb.width,y1:value,y2:value,stroke:'#EF59A5','stroke-width':unit,'stroke-dasharray':(4*unit)+' '+(3*unit)}));
 }
 if(overlay.childNodes.length)s.append(overlay);
}
function render(){
 renderScope='stage';clipCounter=0;const s=$('stage');s.replaceChildren();geometryBounds.clear();
 currentObjects().forEach((raw,i)=>{
  const o=resolved(raw);if(!o.visible)return;
  const v=motionState(o,i),g=el('g',{'data-id':o.id,transform:'translate('+(o.x+v.dx)+' '+(o.y+v.dy)+') rotate('+(o.rotation+v.dr)+') skewX('+v.sk+') scale('+(o.scale*v.sx)+' '+(o.scale*v.sy)+')',opacity:o.opacity*v.alpha});
  artwork(g,o.type==='text'?{...o,tracking:(o.tracking??typographyDefaults.tracking)+v.tracking}:o);s.append(g);
  if(t===1){const b=documentBounds(g,s);if(b)geometryBounds.set(o.id,b)}
  if(selection.has(o.id)&&t===1){const b=g.getBBox();g.append(el('rect',{'data-selection':'true',x:b.x-5,y:b.y-5,width:b.width+10,height:b.height+10,fill:'none',stroke:'#39BCEB','stroke-dasharray':'5 4','pointer-events':'none'}))}
 });
 drawEditorOverlay();
}
function renderLayers(){
 let l=$('layers');l.replaceChildren();const query=$('layerSearch').value.trim().toLocaleLowerCase();const rows=[...currentObjects()].reverse().filter(o=>{const g=doc.groups?.find(g=>g.id===o.groupId);return !query||[o.name,resolved(o).type,g?.name].some(v=>String(v||'').toLocaleLowerCase().includes(query))});rows.forEach(o=>{let b=document.createElement('button');b.textContent=(resolved(o).visible?'● ':'○ ')+o.name;const group=doc.groups?.find(g=>g.id===o.groupId);if(group){b.title='Group: '+group.name;b.dataset.memberOf=group.id;const tag=document.createElement('small');tag.className='layerGroup';tag.textContent=group.name;b.append(tag)}b.className=selection.has(o.id)?'active':'';b.dataset.layerId=o.id;if(o.locked){b.dataset.locked='true';const lock=document.createElement('small');lock.className='layerLock';lock.textContent='LOCKED';b.append(lock)}b.setAttribute('aria-pressed',String(selection.has(o.id)));b.onclick=e=>pickLayer(o.id,e);l.append(b)});
 const chosen=selectedObjects(),visible=chosen.some(o=>resolved(o).visible);
 $('layerCount').textContent=rows.length+' / '+currentObjects().length+' layers';
 $('layerVisibility').textContent=visible?'Hide selection':'Show selection';
 $('layerVisibility').disabled=!chosen.length;
 $('layerRename').disabled=chosen.length!==1||hasLockedSelection();
 $('layerLock').disabled=!chosen.length;$('layerLock').textContent=chosen.length&&chosen.every(o=>o.locked)?'Unlock selection':'Lock selection';
 $('clearLayerSearch').disabled=!query;
}
function toggleLayerVisibility(){
 const chosen=selectedObjects();if(!chosen.length)return;
 const visible=!chosen.some(o=>resolved(o).visible);snapshot();
 for(const raw of chosen){if(raw.masterId)raw.overrides={...raw.overrides,visible};else raw.visible=visible}
 persist();refresh();
}
function renameLayer(){
 const raw=selection.size===1?obj():null;if(!raw||raw.locked)return;
 const name=prompt('Layer name',raw.name||'Layer');if(!name?.trim()||name.trim()===raw.name)return;
 snapshot();raw.name=name.trim();persist();refresh();
}
$('layerSearch').oninput=renderLayers;
$('clearLayerSearch').onclick=()=>{$('layerSearch').value='';renderLayers();$('layerSearch').focus()};
$('layerVisibility').onclick=toggleLayerVisibility;$('layerRename').onclick=renameLayer;$('layerLock').onclick=toggleLayerLock;
$('assets').onchange=renderAssets;$('captureAsset').onclick=captureAssetUI;$('insertAsset').onclick=insertAssetUI;$('deleteAsset').onclick=deleteAssetUI;
function refresh(){renderArtboards();reconcileSelection();renderGroupTree();const chosen=selectedObjects(),multiple=chosen.length>1;$('selectionInfo').textContent=multiple?chosen.length+' objects selected':obj()?obj().name+(obj().masterId?' · Linked instance':' · '+resolved(obj()).type):'No selection';if(typeof masterOptions==='function')masterOptions();if(typeof syncMotion==='function')syncMotion();renderLayers();renderAssets();let p=$('props');p.replaceChildren();const locked=hasLockedSelection();for(const id of ['master','detach','resetOverrides'])$(id).disabled=multiple||locked;editMaster.disabled=multiple||locked;for(const id of ['del','up','down'])$(id).disabled=locked;if(locked){const note=document.createElement('p');note.className='lockedNotice';note.textContent='Selection locked. Unlock it in Layers to edit or transform.';p.append(note);render();return}if(multiple){multiInspector(p,chosen);render();return}let raw=obj(),o=raw?{...resolved(raw)}:null;if(o){if(o.type==='emblem')for(let [k,v] of Object.entries(emblemDefaults))if(o[k]===undefined)o[k]=v;for(let [k,v] of Object.entries(typographyDefaults))if(o[k]===undefined)o[k]=v;if(o.type==='button')for(let [k,v] of Object.entries(uiDefaults))if(o[k]===undefined)o[k]=v;let keys=o.type==='button'&&mode==='Interface'?['component','state','surface','radius','progress','text','size','fill','stroke','outline','depth','w','h','rotation']:o.type==='emblem'?['name','domain','silhouette','symbol','tier','fill','symbolColor','metalWidth','relief','symbolScale','symbolRotation','modifier','modifierScale','shine','w','h','rotation','scale']:mode==='Pattern'?['fill','stroke','spacing','w','h','rotation']:mode==='Color'?['fill','stroke','opacity']:mode==='Effects'?['fill','outline','stroke','outerOutline','outerColor','depth','shadowColor']:mode==='Typography'?['text','font','weight','size','tracking','glyphRotation','glyphScale','curve','skew','fill','outline','stroke','outerOutline','outerColor','depth','shadowColor','rotation']:['name','type','x','y','w','h','rotation','scale','fill','stroke','outline','depth','text','size','points','opacity','visible'];for(let k of [...new Set([...keys,'name','x','y','w','h','rotation','scale','opacity','visible'])]){if(k==='spacing'&&o.spacing===undefined)o.spacing=32;if(k==='text'&&o.type==='button'&&o.component==='Tabs'){
 const names=String(o.text||'').split('|').slice(0,3);while(names.length<3)names.push('');
 for(let index=0;index<3;index++){const label=document.createElement('label');label.textContent='Tab '+(index+1);const input=document.createElement('input');input.type='text';input.value=names[index];input.onchange=()=>{snapshot();const current=String(resolved(raw).text||'').split('|').slice(0,3);while(current.length<3)current.push('');current[index]=input.value.replaceAll('|',' ');const value=current.join('|');if(raw.masterId)raw.overrides={...raw.overrides,text:value};else raw.text=value;persist();refresh()};label.append(input);p.append(label)}continue
 }let label=document.createElement('label');label.textContent=k;let opts=({component:ui,state:['Default','Focused','Pressed','Selected','Disabled','Locked'],surface:['Solid','Translucent','Outline Only','Surface Free'],font:['Rammetto One','Chango','Fredoka','Nunito','M PLUS Rounded 1c','Patrick Hand','Caveat'],type:['rectangle','circle','star','text','button','pattern','icon','emblem'],domain:domains,silhouette:['Star','Octagon','Circle','Triangle','Radial','Hexagon','Diamond','Square','Free'],symbol:symbols,modifier:['None','Increase','Reduction','Recovery','Duplication','Reflect','Protection']})[k];let input=document.createElement(opts?'select':'input');if(opts){for(let v of opts)input.add(new Option(v,v));input.value=o[k]}else{input.type=typeof o[k]==='boolean'?'checkbox':typeof o[k]==='number'?'number':['fill','stroke','symbolColor','outerColor','shadowColor'].includes(k)?'color':'text';input.value=o[k];input.checked=!!o[k];input.step='any'}input.onchange=()=>{snapshot();let v=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;if(typeof v==='number'&&!Number.isFinite(v))return;o[k]=v;if(['w','h','size','scale'].includes(k))o[k]=Math.max(.01,Math.min(k==='scale'?100:10000,v));if(k==='opacity')o[k]=Math.max(0,Math.min(1,v));let bounds={radius:[0,200],progress:[0,100],weight:[100,900],tracking:[-20,100],glyphRotation:[-45,45],glyphScale:[0,50],curve:[-200,200],skew:[-60,60],outerOutline:[0,30],tier:[1,3],metalWidth:[3,8],relief:[0,6],symbolScale:[45,80],symbolRotation:[-45,45],modifierScale:[15,35],shine:[0,50]};if(bounds[k])o[k]=Math.max(bounds[k][0],Math.min(bounds[k][1],v));if(raw.masterId&&!['id','name','x','y','masterId','overrides','groupId','artboardId'].includes(k)){raw.overrides={...raw.overrides,[k]:o[k]};}else raw[k]=o[k];persist();refresh()};label.append(input);p.append(label)}}colorTools();render()}
for(let m of modules){let b=document.createElement('button');b.textContent=m;b.onclick=()=>{mode=m;document.querySelectorAll('#tabs button').forEach(x=>x.className=x===b?'active':'');refresh();library()};$('tabs').append(b)}
$('add').onclick=()=>{snapshot();let o=make(({Typography:'text',Pattern:'pattern',Icon:'icon',Emblem:'emblem',Interface:'button'})[mode]||'rectangle');doc.objects.push(placeOnBoard(o));selectOnly(o.id);persist();refresh()};
$('del').onclick=()=>{if(!selectedObjects().length||hasLockedSelection())return;snapshot();doc.objects=doc.objects.filter(o=>!selection.has(o.id));doc=pruneGroups(doc);selectOnly(currentObjects().at(-1)?.id);persist();refresh()};
function reorder(d){if(hasLockedSelection())return;const next=reorderBoardSelection(doc,activeBoard,selection,d);if(next.every((o,i)=>o===doc.objects[i]))return;snapshot();doc.objects=next;persist();refresh()}$('up').onclick=()=>reorder(1);$('down').onclick=()=>reorder(-1);
function history(a,b){if(!a.length)return;b.push(JSON.stringify(doc));doc=JSON.parse(a.pop());run++;t=1;$('time').value=100;reconcileBoard();reconcileSelection();if(!obj())selectOnly(currentObjects().at(-1)?.id);persist();refresh()}$('undo').onclick=()=>history(past,future);$('redo').onclick=()=>history(future,past);
// Viewport state remains independent of artwork, history and persistence.
const stage=$('stage');
let view={...ARTBOARD},pan=null,spaceHeld=false,panMode=false;
function applyView(){
 stage.setAttribute('viewBox',[view.x,view.y,view.width,view.height].join(' '));
 $('zoomValue').textContent=Math.round(ARTBOARD.width/view.width*100)+'%';drawEditorOverlay();
}
function updateCursor(){stage.classList.toggle('hand-mode',spaceHeld||panMode);stage.classList.toggle('panning',!!pan);$('panMode').setAttribute('aria-pressed',String(panMode));}
function fitView(){view={...ARTBOARD};applyView()}
function zoomAt(factor,anchor={x:view.x+view.width/2,y:view.y+view.height/2}){
 if(drag||pan)return;view=zoomView(view,ARTBOARD.width/view.width*factor,anchor);applyView()
}
function point(e,matrix=stage.getScreenCTM()?.inverse()){
 const p=stage.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return matrix?p.matrixTransform(matrix):p;
}
$('zoomIn').onclick=()=>zoomAt(1.25);
$('zoomOut').onclick=()=>zoomAt(.8);
$('fitView').onclick=fitView;
$('panMode').onclick=()=>{panMode=!panMode;updateCursor()};
$('snapGrid').onchange=()=>drawEditorOverlay();
$('gridStep').onchange=()=>drawEditorOverlay();
function transformState(raw){
 return {raw,original:{x:raw.x,y:raw.y,scale:raw.scale,rotation:raw.rotation,overrides:raw.overrides===undefined?undefined:{...raw.overrides}},effective:{...resolved(raw)}};
}
function restoreTransform(item){
 const {raw,original}=item;raw.x=original.x;raw.y=original.y;raw.scale=original.scale;raw.rotation=original.rotation;
 if(original.overrides===undefined)delete raw.overrides;else raw.overrides={...original.overrides};
}
function applyTransformPatch(raw,patch){
 raw.x=patch.x;raw.y=patch.y;
 for(const key of ['scale','rotation'])if(patch[key]!==undefined){if(raw.masterId)raw.overrides={...raw.overrides,[key]:patch[key]};else raw[key]=patch[key]}
}
stage.addEventListener('wheel',e=>{e.preventDefault();zoomAt(Math.exp(-Math.max(-300,Math.min(300,e.deltaY))*.002),point(e))},{passive:false});
stage.onpointerdown=e=>{
 if(drag||pan||!e.isPrimary||![0,1].includes(e.button))return;
 stage.focus({preventScroll:true});
 if(e.button===1||spaceHeld||panMode){
  e.preventDefault();const inverse=stage.getScreenCTM()?.inverse();if(!inverse)return;
  pan={pointer:e.pointerId,inverse,start:point(e,inverse),view:{...view}};
  stage.setPointerCapture(e.pointerId);updateCursor();return;
 }
 const handle=e.target.closest('[data-transform-handle]');
 if(handle&&t===1&&!hasLockedSelection()){
  const b=selectionBounds();if(!b)return;
  const p=point(e),pivot={x:b.cx,y:b.cy},items=selectedObjects().map(transformState),kind=handle.dataset.transformHandle;
  drag={pointer:e.pointerId,items,x:p.x,y:p.y,pivot,kind};
  stage.setPointerCapture(e.pointerId);return;
 }
 const g=e.target.closest('[data-id]');
 if(!g){if(!e.shiftKey&&!e.ctrlKey&&!e.metaKey)selectOnly('');refresh();return}
 const id=g.dataset.id,additive=e.shiftKey||e.ctrlKey||e.metaKey;
 const groupId=topGroup(doc,doc.objects.find(o=>o.id===id));
 if(additive){if(groupId)chooseGroup(groupId,true);else toggleSelection(id);refresh();return}
 if(!selection.has(id)){if(groupId)chooseGroup(groupId);else selectOnly(id)}else selected=id;
 if(hasLockedSelection()){refresh();return}
 const p=point(e),items=selectedObjects().map(transformState);
 if(!items.length)return;
 drag={pointer:e.pointerId,items,x:p.x,y:p.y,kind:'move',anchor:{x:obj().x,y:obj().y}};
 stage.setPointerCapture(e.pointerId);refresh();
};
stage.onpointermove=e=>{
 if(pan&&e.pointerId===pan.pointer){
  const p=point(e,pan.inverse);view={...pan.view,x:pan.view.x+pan.start.x-p.x,y:pan.view.y+pan.start.y-p.y};applyView();return;
 }
 if(!drag||e.pointerId!==drag.pointer)return;
 const p=point(e),items=drag.items.filter(i=>doc.objects.includes(i.raw));
 for(const item of items)restoreTransform(item);
 let patches=[];
 if(drag.kind==='move'){
  let dx=p.x-drag.x,dy=p.y-drag.y;drag.guides=null;
  if($('snapGrid').checked&&!e.altKey&&(dx!==0||dy!==0)){
   const step=Number($('gridStep').value);dx=snapDelta(drag.anchor.x,dx,step);dy=snapDelta(drag.anchor.y,dy,step);drag.guides={x:drag.anchor.x+dx,y:drag.anchor.y+dy};
  }
  patches=items.map(i=>({id:i.raw.id,x:i.original.x+dx,y:i.original.y+dy}));
 }else{
  const {pivot}=drag;let amount;
  if(drag.kind==='scale'){
   const start=Math.hypot(drag.x-pivot.x,drag.y-pivot.y);amount=start>0?Math.max(.001,Math.hypot(p.x-pivot.x,p.y-pivot.y)/start):1;
  }else{
   amount=(Math.atan2(p.y-pivot.y,p.x-pivot.x)-Math.atan2(drag.y-pivot.y,drag.x-pivot.x))*180/Math.PI;
   amount=((amount+540)%360)-180;if(e.shiftKey)amount=Math.round(amount/15)*15;
  }
  if((drag.kind==='scale'&&Math.abs(amount-1)>1e-9)||(drag.kind==='rotate'&&Math.abs(amount)>1e-9))patches=transformSelection(items.map(i=>i.effective),pivot,drag.kind,amount);
 }
 for(const patch of patches){const item=items.find(i=>i.raw.id===patch.id);if(item)applyTransformPatch(item.raw,patch)}
 render();
};
function finishDrag(e,cancel=false){
 if(pan&&e.pointerId===pan.pointer){if(cancel){view=pan.view;applyView()}pan=null;updateCursor();return}
 if(!drag||e.pointerId!==drag.pointer)return;
 const items=drag.items.filter(item=>doc.objects.includes(item.raw)).map(item=>({...item,after:{x:item.raw.x,y:item.raw.y,scale:item.raw.scale,rotation:item.raw.rotation,overrides:item.raw.overrides===undefined?undefined:{...item.raw.overrides}}}));drag=null;
 for(const item of items)restoreTransform(item);
 if(!cancel&&items.some(i=>JSON.stringify(i.after)!==JSON.stringify(i.original))){
  snapshot();for(const i of items)restoreTransform({...i,original:i.after});persist();
 }
 refresh();
}
stage.addEventListener('dblclick',e=>{const g=e.target.closest('[data-id]');if(g&&!panMode){selectOnly(g.dataset.id);refresh()}});
stage.onpointerup=e=>finishDrag(e);
stage.onpointercancel=e=>finishDrag(e,true);
stage.onlostpointercapture=e=>finishDrag(e,true);
const editing=e=>e.target instanceof HTMLElement&&(e.target.matches('input,select,textarea')||e.target.isContentEditable);
window.addEventListener('keydown',e=>{
 if(editing(e)||e.isComposing)return;
 const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
 if(e.code==='Space'&&!mod&&!e.altKey&&!(e.target instanceof HTMLElement&&e.target.closest('button,a'))){
  e.preventDefault();spaceHeld=true;updateCursor();return;
 }
 if(e.repeat||e.altKey)return;
 if(key==='escape'){
  if(drag||pan)finishDrag({pointerId:(drag||pan).pointer},true);
  else{selectOnly('');refresh()}
  return;
 }
 if(drag||pan)return;
 if(mod&&key==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();return}
 if(mod&&key==='y'){e.preventDefault();$('redo').click();return}
 if(mod&&key==='d'){e.preventDefault();$('duplicate').click();return}
 if(mod&&key==='a'){e.preventDefault();selectMany(currentObjects().map(o=>o.id));refresh();return}
 if(mod&&key==='g'){e.preventDefault();(e.shiftKey?ungroupSelection:groupSelection)();return}
 if(mod)return;
 if(key==='f2'){e.preventDefault();renameLayer();return}
 if(key==='f'){e.preventDefault();fitView();return}
 if(key==='+'||key==='='){e.preventDefault();zoomAt(1.25);return}
 if(key==='-'){e.preventDefault();zoomAt(.8);return}
 if(key==='delete'||key==='backspace'){e.preventDefault();$('del').click();return}
 const delta={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[key];
 if(delta&&obj()){e.preventDefault();if(hasLockedSelection())return;snapshot();const amount=e.shiftKey?10:1;for(const o of selectedObjects()){o.x+=delta[0]*amount;o.y+=delta[1]*amount}persist();refresh()}
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){spaceHeld=false;updateCursor()}});
window.addEventListener('blur',()=>{spaceHeld=false;if(drag||pan)finishDrag({pointerId:(drag||pan).pointer},true);updateCursor()});
applyView();updateCursor();
function download(blob,name){let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('save').onclick=()=>download(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}),'design.json');$('load').onclick=()=>$('file').click();$('file').onchange=async()=>{try{let d=unpack(JSON.parse(await $('file').files[0].text()));snapshot();run++;t=1;$('time').value=100;doc=d;resetBoard();persist();refresh()}catch(e){$('status').textContent=e.message}$('file').value=''};
async function svg(){
 await document.fonts.ready;
 let previous=t,s;try{t=1;render();s=$('stage').cloneNode(true)}finally{t=previous;render()}
 s.querySelectorAll('[data-selection],[data-editor-overlay]').forEach(n=>n.remove());s.setAttribute('width','960');s.setAttribute('height','540');s.setAttribute('viewBox','0 0 960 540');s.removeAttribute('tabindex');s.removeAttribute('aria-label');s.removeAttribute('class');
 const families=new Set([...s.querySelectorAll('text[font-family]')].map(n=>n.getAttribute('font-family').split(',')[0].trim()));
 if(families.size){
 const sheet=document.querySelector('link[href*="fonts.googleapis.com/css2"]');
 if(!sheet)throw Error('Font stylesheet unavailable');
 const response=await fetch(sheet.href);if(!response.ok)throw Error('Font stylesheet unavailable');
 const css=await response.text(),rules=[...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map(m=>m[0]).filter(rule=>families.has(rule.match(/font-family:\s*['"]?([^;'"]+)/)?.[1]?.trim()));
 for(const family of families)if(!rules.some(rule=>rule.match(/font-family:\s*['"]?([^;'"]+)/)?.[1]?.trim()===family))throw Error('Missing font: '+family);
 const cache=new Map(),embedded=[];
 for(const rule of rules){let result=rule;for(const match of rule.matchAll(/url\(([^)]+)\)/g)){const url=match[1].replace(/['"]/g,'');if(!cache.has(url)){const res=await fetch(new URL(url,sheet.href));if(!res.ok)throw Error('Font download failed');const blob=await res.blob();cache.set(url,await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)}))}result=result.replace(match[0],'url("'+cache.get(url)+'")')}embedded.push(result)}
 const style=el('style',{},embedded.join('\n'));s.prepend(style);
 }
 return new XMLSerializer().serializeToString(s)
}
async function exportArtwork(kind){try{const source=await svg();if(kind==='svg'){download(new Blob([source],{type:'image/svg+xml'}),'design.svg');return}const u=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));try{const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=u});const c=document.createElement('canvas');c.width=1920;c.height=1080;c.getContext('2d').drawImage(im,0,0,1920,1080);const blob=await new Promise(resolve=>c.toBlob(resolve));if(!blob)throw Error('PNG encoding failed');download(blob,'design.png')}finally{URL.revokeObjectURL(u)}}catch(e){$('status').textContent=kind.toUpperCase()+' export failed — '+(e.message||'image rendering failed')}}
$('svgExport').onclick=()=>exportArtwork('svg');$('pngExport').onclick=()=>exportArtwork('png');
let run=0;function syncMotion(){let m=currentMotion()||{};$('duration').value=m.duration??1.5;$('intensity').value=m.intensity??1;$('stagger').value=m.stagger??.04;$('loop').checked=!!m.loop}
function readMotion(){return {name:currentMotion()?.name||'Impact Pop',duration:Math.max(.1,Math.min(30,Number($('duration').value)||1.5)),intensity:Math.max(0,Math.min(3,Number($('intensity').value)||0)),stagger:Math.max(0,Math.min(.5,Number($('stagger').value)||0)),loop:$('loop').checked}}
for(let id of ['duration','intensity','stagger','loop'])$(id).onchange=()=>{snapshot();setBoardMotion(doc,activeBoard,readMotion());persist();render()};
$('time').oninput=()=>{run++;t=+$('time').value/100;render()};$('stop').onclick=()=>{run++;t=1;$('time').value=100;render()};$('play').onclick=()=>{const settings=readMotion();setBoardMotion(doc,activeBoard,settings);persist();let id=++run,start=performance.now(),duration=settings.duration*1000;function tick(now){if(id!==run)return;let elapsed=(now-start)/duration;t=settings.loop?elapsed%1:Math.min(1,elapsed);$('time').value=t*100;render();if(t<1)requestAnimationFrame(tick)}requestAnimationFrame(tick)};
let userPresets=[];try{userPresets=JSON.parse(localStorage.getItem('lostune-user-presets')||'[]');if(!Array.isArray(userPresets))userPresets=[]}catch{}
function presetOptions(){let s=$('userPresets');s.replaceChildren(new Option('My presets',''));userPresets.forEach((p,i)=>s.add(new Option(p.name,String(i))))}
$('savePreset').onclick=()=>{let name=prompt('Preset name');if(!name?.trim())return;userPresets.push({name:name.trim(),document:JSON.parse(JSON.stringify(doc))});try{localStorage.setItem('lostune-user-presets',JSON.stringify(userPresets));presetOptions()}catch{$('status').textContent='Preset storage full'}};
$('userPresets').onchange=()=>{let i=$('userPresets').value;if(i==='')return;let d=userPresets[+i]?.document;if(!valid(d))return;snapshot();doc=JSON.parse(JSON.stringify(d));resetBoard();t=1;run++;syncMotion();persist();refresh()};presetOptions();syncMotion();
const C=['#5D4ACF','#FFD84A','#EF59A5','#39BCEB','#24CBB0','#24213B','#FAF9FF'];
const R=(x,y,w,h,fill=C[0],type='rectangle',more={})=>({...make(type,x,y),w,h,fill,outline:0,depth:0,...more});
const T=(text,x,y,size=42,fill=C[6])=>R(x,y,200,70,fill,'text',{text,size,outline:0});
const B=(text,x,y,w=250)=>R(x,y,w,60,C[0],'button',{text,size:26,outline:3,depth:5});
const S=(x,y,w=120,fill=C[1])=>R(x,y,w,w,fill,'star',{outline:3,stroke:C[0],depth:4});
const base=()=>[R(480,270,960,540,C[5], 'rectangle',{name:'Template backdrop'})];
const layouts=['Diagonal Split','Curved Flow','Graphic Collage','Modular Overlay','Editorial Grid','Radial Focus','Environmental Integration','Directional Stream','Tabbed Workspace','Annotated Focus','Editorial Showcase'];
function composition(i){let a=base();switch(i){
case 0:a.push(R(130,270,480,850,C[0],'rectangle',{rotation:24}),R(365,270,20,850,C[1],'rectangle',{rotation:24}),S(180,280,210),T('LOSTUNE',650,110,65),B('PLAY',650,260),B('OPTIONS',650,350));break;
case 1:a.push(R(100,270,680,680,C[0],'circle'),R(100,270,550,550,C[2],'circle'),S(180,270,180),T('EXPLORE',650,140,65),B('CONTINUE',650,330));break;
case 2:a.push(R(300,250,430,340,C[0],'rectangle',{rotation:-9}),R(670,300,350,350,C[2],'circle'),S(160,360,140),R(480,105,700,95,C[1],'rectangle',{rotation:5}),T('ADVENTURE',480,105,64,C[5]),B('START',650,350));break;
case 3:for(let j=0;j<4;j++)a.push(R(250+j%2*460,145+Math.floor(j/2)*245,430,210,C[j],'button',{text:['STATUS','ITEMS','BADGES','OPTIONS'][j],size:38}));break;
case 4:a.push(T('COLLECTION',480,65,58));for(let j=0;j<6;j++)a.push(R(175+j%3*305,195+Math.floor(j/3)*180,270,155,C[j%4],'button',{text:'ITEM '+(j+1),size:25}));break;
case 5:for(let j=0;j<4;j++)a.push(R(480,270,460-j*90,460-j*90,C[j],'circle'));a.push(S(480,270,170),T('RHYTHM BONUS',480,65,48));break;
case 6:a.push(R(480,270,960,540,C[0]),R(720,180,190,190,C[1],'circle'),R(480,430,960,220,C[4]),T('HAVENN',200,80,50),B('CONTINUE',760,460));break;
case 7:for(let j=0;j<4;j++)a.push({...B(['PLAY','GALLERY','OPTIONS','BACK'][j],380+j*65,100+j*110,420),rotation:-7,fill:C[j]});break;
case 8:for(let j=0;j<3;j++)a.push(B(['ITEMS','BADGES','GEAR'][j],170+j*305,60,280));a.push(R(480,305,900,390,C[0]),R(230,305,320,320,C[2],'circle'),T('DETAILS',680,200,48),T('Description',680,300,30));break;
case 9:a.push(R(480,270,350,350,C[0],'circle'),S(480,270,210),R(750,150,210,4,C[1]),R(210,390,210,4,C[1]),T('POWER',760,120,35),T('EFFECT',190,420,35));break;
case 10:a.push(R(180,270,440,800,C[0],'rectangle',{rotation:15}),R(230,270,350,350,C[2],'circle'),S(230,270,190),T('CHARACTER',650,110,54),T('HP  120 / 150',650,230,35),T('ATK  24',650,300,35),B('DETAILS',650,420));break;}return a}
const ui=['Button','Panel','Tabs','Gauge','Card','Slot','Dialogue','Modal','Notification','Tooltip','Control','Focus Indicator','Description Bar','Input Prompt'];
const screens=['Splash','Main Menu','Save Files','Status','Inventory','Equipment','Badges','Options','Gallery','Tutorial','Battle HUD','Rhythm Bonus','Results'];
const motions=['Impact Pop','Letter Cascade','Elastic Title','Tracking Reveal','Perspective Entry','Wave Letters','Squash & Stretch','Elastic Bounce','Rhythmic Pulse','Impact Shake','Spin','Float & Drift','Radial Burst','Converge','Flicker','Directional Sweep','Dissolve','Compositional Assembly','Shared Element','Graphic Wipe'];
const symbols=['Heart','Candy','Fist','Palm','Speed Arrow','Target','Smile','Flower','Musical Note','Clover','Lightning','Thorns','Coin','Clock','Repeat','Impact Burst','Speaker','Key','Keyboard','Sparkle'];
const patterns=['Grid','Checkerboard','Star Pattern','Halftone','Diagonal Stripes','Concentric Circles'];
const palettes=['Signature','Electric','Candy','Sunset','Fresh','Cosmic','Monochrome','High Contrast'];
const colorsets=[[C[0],C[1],C[2]],[C[3],C[0],C[1]],[C[2],C[1],C[6]],['#FF7848','#F04462',C[1]],[C[4],C[3],C[6]],[C[5],C[0],C[2]],['#24213B','#625C78','#FAF9FF'],['#000000','#FFFFFF',C[1]]];
const expressive=['Impact Burst','Sparkle','Pop Star','Speed Lines','Shock Ring','Motion Arc','Energy Rays','Bubble Cluster','Confetti','Zigzag','Rhythm Wave','Halftone Burst'];
const domains=['Offense','Defense','Vitality','Friendship','Mobility','Retaliation','Tempo','Rhythm','Economy','Cosmetic','Command Unlock','Special','Rhythm Bonus'];
const libs={Composition:layouts,Interface:[...screens,...ui],Motion:motions,Color:palettes,Typography:['Signature','Impact','Heading','Functional','Numeric','Diegetic'],Geometry:['Rectangle','Circle','Star','Triangle','Diamond','Hexagon','Octagon'],Pattern:patterns,Effects:['Flat','Outline','Double Outline','Sticker','Extruded','Luminous','Halftone','Duotone'],Icon:[...symbols,...expressive],Emblem:domains};
function template(m,i){let n=libs[m][i];if(m==='Composition')return composition(i);if(m==='Interface'){if(i<screens.length){let a=composition([5,7,3,10,8,10,4,8,10,9,6,5,10][i]);a.push(T(n.toUpperCase(),480,32,30,C[1]),R(220,510,390,42,C[5],'button',{text:'Information',size:18,outline:2}),R(790,510,270,42,C[5],'button',{text:'A  Confirm   B  Back',size:18,outline:2}));return a}return [...base(),R(480,270,420,['Panel','Card','Slot','Modal'].includes(n)?260:100,C[0],'button',{...uiDefaults,component:n,text:n==='Tabs'?'General|Audio|Video':n,size:38,outline:4,depth:6,surface:n==='Dialogue'?'Surface Free':'Solid'})]}
if(m==='Color')return [...base(),...colorsets[i].map((c,j)=>R(180+j*300,270,260,300,c)),T(n,480,60,50)];
if(m==='Typography')return [...base(),{...T('LOSTUNE',480,260,110,C[1]),rotation:i<2?-8:0,outline:i<2?5:0,stroke:C[0],depth:i<2?8:0,font:['Rammetto One','Chango','Fredoka','Nunito','M PLUS Rounded 1c','Patrick Hand'][i],weight:[400,400,700,800,800,400][i],tracking:i===0?-2:0,glyphRotation:i===0?6:0,glyphScale:i===0?10:0,outerOutline:i<2?3:0,outerColor:'#FAF9FF'}];
if(m==='Geometry')return [...base(),R(480,270,300,300,C[1],i===0?'rectangle':i===1?'circle':'star',{points:[5,5,5,3,4,6,8][i],polygon:i>=3,outline:4})];
if(m==='Pattern')return [...base(),R(480,270,850,460,C[0],'pattern',{pattern:n,stroke:C[1],spacing:32})];
if(m==='Effects')return [...base(),S(480,270,300,C[2]),T(n,480,60,45)].map(o=>o.type==='star'?{...o,outline:[0,4,9,12,4,7,3,5][i],depth:i===4?25:i===3?8:0,outerOutline:i===2||i===3?6:0,outerColor:'#FAF9FF'}:o);
if(m==='Icon')return [...base(),R(480,270,260,260,C[1],'icon',{symbol:n,outline:4}),T(n,480,65,42)];
if(m==='Emblem')return [...base(),R(480,270,340,340,['#FF7848','#3478ED','#F04462','#EF59A5','#39BCEB','#A05BE8','#24CBB0','#5D4ACF','#FFD84A','#EF59A5','#5D4ACF','#FFD84A','#5D4ACF'][i],'emblem',{...emblemDefaults,domain:n,silhouette:['Star','Octagon','Circle','Circle','Triangle','Radial','Hexagon','Diamond','Square','Free','Free','Radial','Circle'][i],symbol:['Fist','Palm','Heart','Flower','Speed Arrow','Thorns','Clock','Musical Note','Coin','Smile','Keyboard','Sparkle','Musical Note'][i],outline:0,depth:0}),T(n,480,55,42)];
return composition(2)}
function library(){let cards=$('cards');cards.replaceChildren();$('libTitle').textContent=mode+' Library';libs[mode].forEach((n,i)=>{renderScope='preview-'+i;clipCounter=0;let b=document.createElement('button');b.style.cssText='text-align:left;padding:6px;min-width:0';let preview=el('svg',{viewBox:'0 0 960 540',width:'100%',height:'80'});for(let o of template(mode,i)){if(!o.visible)continue;let g=el('g',{transform:'translate('+o.x+' '+o.y+') rotate('+o.rotation+') scale('+o.scale+')',opacity:o.opacity});artwork(g,o);preview.append(g)}b.append(preview,document.createTextNode(n));b.onclick=()=>{const append=mode!=='Motion'&&$('templateAction').value==='append';if(mode!=='Motion'&&!append&&currentObjects().some(o=>o.locked)){ $('status').textContent='Unlock layers or use Insert artwork';return }if(mode!=='Motion'&&!append&&currentObjects().length&&!confirm('Replace the current composition? You can undo this change.'))return;if(append){const elements=template(mode,i).filter(o=>o.name!=='Template backdrop');const next=appendBoardObjects(doc,activeBoard,elements);if(!next)return;snapshot();doc=next;run++;t=1;$('time').value=100;selectMany(elements.map(o=>o.id));persist();refresh();return}snapshot();if(mode==='Motion'){setBoardMotion(doc,activeBoard,{...readMotion(),name:n});if(!currentObjects().length)doc=replaceBoardObjects(doc,activeBoard,template(mode,i));$('play').click()}else{run++;doc=replaceBoardObjects(doc,activeBoard,template(mode,i));const objects=currentObjects();selectOnly((mode==='Color'?objects[1]:mode==='Emblem'?objects[1]:objects.at(-1))?.id);t=1;$('time').value=100}persist();refresh()};cards.append(b)})}

let projectList=[],activeProject=null,db=null;const deletedProjects=new Set();
function projectOptions(){let s=$('projects');s.replaceChildren();for(let p of projectList)s.add(new Option(p.name,p.id));s.value=activeProject||''}
let saveGeneration=0;
function projectPersist(){if(!activeProject)return;let p=projectList.find(p=>p.id===activeProject);if(!p)return;const generation=++saveGeneration;const report=message=>{if(generation===saveGeneration)$('status').textContent=message};p.document=JSON.parse(JSON.stringify(doc));p.updated=Date.now();let localSaved=false;try{localStorage.setItem('lostune-project-index',JSON.stringify({activeProject,projectList,deletedProjects:[...deletedProjects]}));localSaved=true}catch{}report(localSaved?'Saved locally':db?'Saving backup…':'Project not saved — export a copy');if(db){try{let tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(p);tx.oncomplete=()=>report(localSaved?'Saved locally and backed up':'Saved to IndexedDB only');tx.onabort=tx.onerror=()=>report(localSaved?'Saved locally — backup failed':'Project not saved — export a copy')}catch{report(localSaved?'Saved locally — backup failed':'Project not saved — export a copy')}}}
function openProject(id){let p=projectList.find(p=>p.id===id);if(!p||!valid(p.document))return;projectPersist();activeProject=id;doc=JSON.parse(JSON.stringify(p.document));past=[];future=[];resetBoard();run++;t=1;$('time').value=100;projectOptions();fitView();persist();refresh()}
function newProject(name,d){let p={id:crypto.randomUUID(),name,document:JSON.parse(JSON.stringify(d)),updated:Date.now()};projectList.push(p);openProject(p.id)}
try{let saved=JSON.parse(localStorage.getItem('lostune-project-index')||'null');if(saved&&Array.isArray(saved.projectList)){projectList=saved.projectList.filter(p=>valid(p.document));activeProject=saved.activeProject;for(const id of saved.deletedProjects||[])deletedProjects.add(id)}}catch{}
const provisionalProject=!projectList.length;
if(!projectList.length){let p={id:crypto.randomUUID(),name:'Untitled project',document:JSON.parse(JSON.stringify(doc)),updated:Date.now()};projectList.push(p);activeProject=p.id}
if(!projectList.some(p=>p.id===activeProject))activeProject=projectList[0].id;
doc=JSON.parse(JSON.stringify(projectList.find(p=>p.id===activeProject).document));resetBoard();
$('projects').onchange=()=>openProject($('projects').value);
$('newProject').onclick=()=>{let n=prompt('Project name','Untitled project');if(n?.trim())newProject(n.trim(),initial())};
$('renameProject').onclick=()=>{let p=projectList.find(p=>p.id===activeProject),n=prompt('Project name',p.name);if(n?.trim()){p.name=n.trim();projectOptions();persist()}};
$('deleteProject').onclick=()=>{if(projectList.length<=1){$('status').textContent='Keep at least one project';return}let p=projectList.find(p=>p.id===activeProject);if(!confirm('Delete '+p.name+'?'))return;deletedProjects.add(p.id);projectList=projectList.filter(x=>x.id!==p.id);if(db)db.transaction('projects','readwrite').objectStore('projects').put({id:p.id,deleted:true,updated:Date.now()});activeProject=null;openProject(projectList[0].id)};
$('duplicate').onclick=()=>{const originals=selectedObjects();if(!originals.length||doc.objects.length+originals.length>2000)return;const next=duplicateGrouped(doc,selection,()=>crypto.randomUUID());if(!valid(next.document))return;snapshot();doc=next.document;selectMany(next.ids);persist();refresh()};
if(window.indexedDB){let req=indexedDB.open('LostuneDesignLab',1);req.onerror=()=>persist();req.onblocked=()=>persist();req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'id'});req.onsuccess=()=>{db=req.result;let read=db.transaction('projects','readonly').objectStore('projects').getAll();read.onerror=()=>persist();read.onsuccess=()=>{for(const p of read.result){if(p.deleted===true)deletedProjects.add(p.id)}projectList=projectList.filter(p=>!deletedProjects.has(p.id));if(!projectList.length){const p={id:crypto.randomUUID(),name:'Untitled project',document:initial(),updated:Date.now()};projectList.push(p)}if(!projectList.some(p=>p.id===activeProject))activeProject=projectList[0].id;for(let p of read.result){if(deletedProjects.has(p.id)||!valid(p.document))continue;let i=projectList.findIndex(x=>x.id===p.id);if(i<0)projectList.push(p);else if(p.updated>projectList[i].updated)projectList[i]=p}if(provisionalProject&&projectList.length>1){const provisional=projectList.find(p=>p.id===activeProject);if(provisional&&JSON.stringify(provisional.document)===JSON.stringify(doc)){const recoveredProjects=projectList.filter(p=>p.id!==activeProject);if(recoveredProjects.length){projectList=recoveredProjects;activeProject=projectList.reduce((a,b)=>a.updated>b.updated?a:b).id}}}const recovered=projectList.find(p=>p.id===activeProject);if(recovered&&JSON.stringify(recovered.document)!==JSON.stringify(doc)){doc=JSON.parse(JSON.stringify(recovered.document));past=[];future=[];resetBoard();run++;t=1;$('time').value=100;refresh()}projectOptions();persist()}}}
projectOptions();
if(!window.indexedDB)persist();
$('savePackage').onclick=()=>{let name=projectList.find(p=>p.id===activeProject)?.name||'design';download(new Blob([JSON.stringify(pack(doc,name),null,2)],{type:'application/json'}),name.replace(/[^a-z0-9_-]/gi,'_')+'.lostune.json')};

$('artboards').onchange=()=>enterBoard($('artboards').value);$('addArtboard').onclick=createBoardUI;$('duplicateArtboard').onclick=duplicateBoardUI;$('renameArtboard').onclick=renameBoardUI;$('deleteArtboard').onclick=deleteBoardUI;
$('group').onclick=groupSelection;$('ungroup').onclick=ungroupSelection;$('renameGroup').onclick=renameGroup;
function masterOptions(){let s=$('masters'),prev=s.value;s.replaceChildren(new Option('Component library',''));for(let m of doc.masters||[])s.add(new Option(m.name,m.id));if([...s.options].some(o=>o.value===prev))s.value=prev}
$('master').onclick=()=>{let o=obj();if(!o||o.locked||selection.size!==1)return;let name=prompt('Master name',o.name);if(!name?.trim())return;snapshot();let props={...resolved(o)};delete props.masterId;delete props.overrides;delete props.groupId;delete props.artboardId;delete props.locked;let id=crypto.randomUUID();(doc.masters??=[]).push({id,name:name.trim(),properties:props});o.masterId=id;o.overrides={};persist();refresh();$('masters').value=id};
$('instance').onclick=()=>{let m=doc.masters?.find(m=>m.id===$('masters').value);if(!m)return;snapshot();let o={...m.properties,id:crypto.randomUUID(),masterId:m.id,overrides:{},name:m.name+' instance',x:480,y:270};doc.objects.push(placeOnBoard(o));selectOnly(o.id);persist();refresh()};
$('detach').onclick=()=>{let o=obj();if(!o?.masterId||o.locked||selection.size!==1)return;snapshot();let v={...resolved(o)};delete v.masterId;delete v.overrides;Object.assign(o,v);delete o.masterId;delete o.overrides;persist();refresh()};
$('resetOverrides').onclick=()=>{let o=obj();if(!o?.masterId||o.locked||selection.size!==1)return;snapshot();o.overrides={};persist();refresh()};
const editMaster=document.createElement('button');editMaster.textContent='Update master from selection';$('masters').after(editMaster);editMaster.onclick=()=>{let o=obj(),m=doc.masters?.find(m=>m.id===$('masters').value);if(!o||!m||o.locked||selection.size!==1)return;snapshot();let v={...resolved(o)};delete v.masterId;delete v.overrides;delete v.groupId;delete v.artboardId;delete v.locked;m.properties=v;for(let inst of doc.objects.filter(x=>x.masterId===m.id)){let keep={id:inst.id,name:inst.name,x:inst.x,y:inst.y,masterId:inst.masterId,overrides:inst.overrides,groupId:inst.groupId,artboardId:inst.artboardId,locked:inst.locked};Object.assign(inst,v,keep)}persist();refresh()};


// Resizable panels: UI-only state, separately persisted from project history.
const workspaceKey='lostune-workspace-v1';
let workspace=normalizeWorkspace();
try{workspace=normalizeWorkspace(JSON.parse(localStorage.getItem(workspaceKey)||'null'))}catch{}
const panelNodes={library:$('library'),layers:$('layersPanel'),inspector:$('inspectorPanel')};
let panelDrag=null;
function saveWorkspace(){try{localStorage.setItem(workspaceKey,JSON.stringify(workspace))}catch{}}
function updateWorkspace(){
 const layout=workspaceLayout(workspace,document.documentElement.clientWidth);
 for(const [key,node] of Object.entries(panelNodes)){
  const pref=workspace[key],split=$('split-'+key),toggle=$('toggle-'+key);
  node.hidden=pref.hidden;split.hidden=pref.hidden||!layout.wide;
  document.body.style.setProperty('--'+key+'-width',layout.widths[key]+'px');
  document.body.style.setProperty('--'+key+'-split',pref.hidden?'0px':'6px');
  toggle.setAttribute('aria-pressed',String(!pref.hidden));
  split.setAttribute('aria-valuenow',String(layout.widths[key]));
 }
 drawEditorOverlay();
}
for(const key of Object.keys(panelNodes)){
 const split=$('split-'+key),toggle=$('toggle-'+key),sign=key==='inspector'?-1:1;
 const width=()=>workspaceLayout(workspace,document.documentElement.clientWidth).widths[key];
 const adjust=requested=>{workspace=resizeWorkspace(workspace,document.documentElement.clientWidth,key,requested);updateWorkspace()};
 toggle.onclick=()=>{workspace[key].hidden=!workspace[key].hidden;updateWorkspace();saveWorkspace()};
 split.onpointerdown=e=>{
  if(e.button!==0||panelDrag)return;e.preventDefault();split.focus({preventScroll:true});
  panelDrag={key,pointer:e.pointerId,x:e.clientX,width:width(),previous:normalizeWorkspace(workspace)};
  split.setPointerCapture(e.pointerId);document.body.classList.add('resizing-panels');
 };
 split.onpointermove=e=>{if(panelDrag?.key===key&&panelDrag.pointer===e.pointerId)adjust(panelDrag.width+sign*(e.clientX-panelDrag.x))};
 function finish(e,cancel){
  if(panelDrag?.key!==key||panelDrag.pointer!==e.pointerId)return;
  if(cancel)workspace=panelDrag.previous;
  panelDrag=null;document.body.classList.remove('resizing-panels');updateWorkspace();if(!cancel)saveWorkspace();
 }
 split.onpointerup=e=>finish(e,false);split.onpointercancel=e=>finish(e,true);split.onlostpointercapture=e=>finish(e,true);
 split.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Escape'){if(panelDrag)finish({pointerId:panelDrag.pointer},true);return}
  const [min,max]=PANEL_LIMITS[key];
  adjust(e.key==='Home'?min:e.key==='End'?max:width()+sign*(e.key==='ArrowRight'?1:-1)*(e.shiftKey?40:16));saveWorkspace();
 };
}
$('resetWorkspace').onclick=()=>{workspace=normalizeWorkspace();updateWorkspace();saveWorkspace()};
window.addEventListener('resize',updateWorkspace);
if(typeof ResizeObserver==='function')new ResizeObserver(()=>drawEditorOverlay()).observe(stage);
updateWorkspace();
refresh();library();document.fonts.ready.then(()=>{refresh();library()});

