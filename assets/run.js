'use strict';
const el = id => document.getElementById(id);
const demo = new URLSearchParams(location.search).has('demo');
el(demo ? 'demo' : 'live').hidden = false;
if (demo) {
  el('mode').textContent = 'Simulation';
  el('progress').hidden = true;
}

const turns = [
  [2,'left','Left on Church'], [13,'right','Right into Wilder'],
  [22,'ahead','Past the conservatory'], [29,'right','Keep the mansion left'],
  [44,'bearLeft','Bear left · Alexander'], [57,'right','Right on Prospect'],
  [61,'left','Left on Alexander'], [79,'left','Left on Grace'],
  [83,'left','Left on Winthrop'], [86,'left','Left on Prospect'],
  [93,'bearRight','Into Wilder again'], [111,'ahead','Past the conservatory'],
  [128,'bearRight','Bear right · Virginia'], [134,'left','Left on Cottage Hill'],
  [145,'right','Right on Park Ave'], [163,'right','Right into Glos'],
  [192,'left','Left on Marion'], [197,'right','Right on Kenmore'],
  [200,'ahead','Finish on Kenmore']
];
const symbols = {
  ahead:'M24 41V7 M10 21L24 7L38 21',
  left:'M36 41V24Q36 18 30 18H7 M19 6L7 18L19 30',
  bearLeft:'M34 41V31L11 8 M11 27V8H30',
  finish:'M10 42V6H38V25H10'
};

fetch('/data/course.json').then(r=>r.json()).then(run).catch(()=>{
  el('street').textContent = 'Could not load the map. Reload or tap Exit.';
});
function run({shape}) {
  const points = shape.map(p=>L.latLng(p));
  const dist = [0];
  for (let i=1;i<points.length;i++) dist.push(dist[i-1]+points[i-1].distanceTo(points[i]));
  const total = dist.at(-1);
  if (points.length !== turns.at(-1)[0]+1) throw Error('Course changed');
  // A square large enough to cover every angle, even in landscape.
  const surface=el('map'), frame=surface.parentElement;
  function sizeMap(){
    const side=Math.ceil(Math.hypot(frame.clientWidth,frame.clientHeight));
    surface.style.width=surface.style.height=side+'px';
  }
  sizeMap();
  const map=L.map(surface,{zoomControl:false,attributionControl:false,zoomAnimation:false,
    dragging:false,touchZoom:false,boxZoom:false,keyboard:false,scrollWheelZoom:'center',
    doubleClickZoom:'center',zoomSnap:0.5,minZoom:13}).setView(points[0],17);
  new ResizeObserver(()=>{sizeMap();map.invalidateSize({animate:false})}).observe(frame);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{attribution:'© Esri',maxZoom:19,updateWhenIdle:false}).addTo(map);
  const line = (color,weight)=>L.polyline([],{color,weight,interactive:false}).addTo(map);
  const trail = line('#796f72',5), edge = line('white',12), path = line('#eb3519',7);
  const dot = L.marker(points[0],{icon:L.divIcon({html:'<div id="runner"></div>',className:'',iconSize:[26,26]}),interactive:false}).addTo(map);
  const target = L.circleMarker(points[2],{radius:7,color:'white',weight:3,fillColor:'#340a12',fillOpacity:1}).addTo(map);
  let metres=0, follow=true, position=null, heading=null;
  function at(m){
    const i=dist.findIndex(d=>d>=m);
    if(i<=0) return i===0 ? points[0] : points.at(-1);
    const a=points[i-1],b=points[i],f=(m-dist[i-1])/(dist[i]-dist[i-1]);
    return L.latLng(a.lat+f*(b.lat-a.lat),a.lng+f*(b.lng-a.lng));
  }
  function slice(a,b){
    return [at(a),...points.filter((_,i)=>dist[i]>a && dist[i]<b),at(b)];
  }
  function message(text){
    el('message').hidden=!text;
    el('message').textContent=text;
  }
  let bearing=null;
  function orient(angle,snap=false){
    // Take the short way across north. Counter-rotate the arrow with the map.
    const delta=bearing===null ? 0 : angle-bearing-360*Math.round((angle-bearing)/360);
    if(bearing!==null && !snap && Math.abs(delta)<3) return;
    const instant=snap || bearing===null;
    bearing=instant ? angle : bearing+delta;
    const arrow=el('runner');
    const transition=instant ? 'none' : 'transform '+(demo?100:420)+'ms linear';
    surface.style.transition=arrow.style.transition=transition;
    surface.style.transform='translate(-50%,-50%) rotate('+(-bearing)+'deg)';
    arrow.style.transform='rotate('+bearing+'deg)';
  }
  function render(m,snap=false){
    metres=Math.min(total,Math.max(0,m));
    const finished=metres>=total;
    const [i,dir,name]=turns.find(([n])=>dist[n]>metres) || turns.at(-1);
    const remaining=dist[i]-metres;
    const here=at(metres),ahead=at(Math.min(total,metres+12));
    const turn=finished?'finish':dir;
    el('symbol').setAttribute('d',symbols[turn] || symbols[turn==='right'?'left':'bearLeft']);
    el('symbol').style.transform=turn.toLowerCase().includes('right')?'translateX(48px) scaleX(-1)':'';
    el('distance').textContent=finished?'Finished':remaining<12?'Now':Math.round(remaining/10)*10+' m';
    const label=finished?'Back at Kenmore':name;
    if(el('street').textContent!==label) el('street').textContent=label;
    el('done').textContent=(metres/1000).toFixed(2)+' km';
    el('left').textContent=((total-metres)/1000).toFixed(2)+' km left';
    el('bar').style.width=100*metres/total+'%';
    el('seek').value=metres;
    // Only draw the local portion. Never show the other exit at the Wilder fork.
    const route=slice(metres,Math.min(total,metres+430));
    trail.setLatLngs(slice(Math.max(0,metres-110),metres));
    edge.setLatLngs(route); path.setLatLngs(route);
    target.setLatLng(points[i]);
    dot.setLatLng(position||here);
    const behind=at(Math.max(0,metres-6));
    const angle=heading??Math.atan2((ahead.lng-behind.lng)*0.745,ahead.lat-behind.lat)*180/Math.PI;
    if(follow){
      orient(angle,snap);
      const zoom=map.getZoom();
      map.setView(position||here,zoom,{animate:false});
    }
  }
  // Leaflet assumes north-up drag coordinates. Undo the rotation for manual pans.
  const fingers=new Map();
  const span=()=>{const [a,b]=fingers.values();return a.distanceTo(b)};
  let pinchZoom,pinchSpan;
  surface.onpointerdown=e=>{
    if(e.button!==0) return;
    surface.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,L.point(e.clientX,e.clientY));
    if(fingers.size===2){pinchZoom=map.getZoom();pinchSpan=Math.max(1,span())}
  };
  surface.onlostpointercapture=e=>fingers.delete(e.pointerId);
  surface.onpointermove=e=>{
    const old=fingers.get(e.pointerId);
    if(!old) return;
    const point=L.point(e.clientX,e.clientY);
    fingers.set(e.pointerId,point);
    if(fingers.size===2){
      map.setZoom(pinchZoom+Math.log2(Math.max(1,span())/pinchSpan),{animate:false});
    }else if(fingers.size===1){
      follow=false;el('center').hidden=false;
      const {x,y}=old.subtract(point), r=bearing*Math.PI/180;
      map.panBy([x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)],{animate:false});
    }
  };
  el('center').onclick=()=>{follow=true;el('center').hidden=true;render(metres)};
  render(0);
  if(demo){
    el('seek').max=Math.ceil(total);
    let playing=true,last=performance.now();
    function play(on){
      playing=on;last=performance.now();
      el('play').textContent=on?'Pause':metres>=total?'Replay':'Play';
    }
    function move(m){
      follow=true;el('center').hidden=true;render(m,true);play(false);
    }
    el('seek').oninput=e=>move(+e.target.value);
    for(const [id,i] of [['first',44],['second',128],['glos',163]]) el(id).onclick=()=>move(dist[i]-65);
    el('play').onclick=()=>{if(metres>=total) render(0,true);play(!playing)};
    setInterval(()=>{
      if(!playing || document.hidden) return;
      const now=performance.now();
      render(metres+Math.min(250,now-last)*0.05);
      last=now;
      if(metres>=total) play(false);
    },100);
    return;
  }

  // Project each fix onto nearby segments in course order, including long straight blocks.
  const key='fc5k-ix-progress-v1';
  let watch=null,lock=null,lastFix=0,lastProgress=0,staleTimer;
  function save(){
    try{localStorage.setItem(key,JSON.stringify({metres,time:Date.now()}))}catch{}
  }
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved && saved.metres>0 && saved.metres<total && Date.now()-saved.time<4*3600000){
      el('help').hidden=true;render(saved.metres);lastProgress=saved.time;
      el('start').textContent='Resume GPS';el('reset').hidden=false;
    }
  }catch{}
  function match(fix){
    // Cap recovery jumps so the second fork and the finish cannot steal a first-pass fix.
    const elapsed=lastProgress?(Date.now()-lastProgress)/1000:0;
    const limit=Math.min(1500,Math.max(125,elapsed*7+40));
    const pos=map.project(fix,18);
    let best=null;
    for(let i=1;i<dist.length;i++){
      if(dist[i]<metres-55 || dist[i-1]>metres+limit) continue;
      const a=map.project(points[i-1],18),b=map.project(points[i],18),v=b.subtract(a),u=pos.subtract(a);
      const f=Math.max(0,Math.min(1,(v.x*u.x+v.y*u.y)/(v.x*v.x+v.y*v.y)));
      const m=dist[i-1]+f*(dist[i]-dist[i-1]);
      if(m>metres+limit || m<metres-55) continue;
      const gap=fix.distanceTo(map.unproject(a.add(v.multiplyBy(f)),18));
      if(!best || gap<best.gap) best={m,gap};
    }
    return best;
  }
  async function wake(){
    if(!document.hidden && watch!==null && navigator.wakeLock && !lock){
      try{
        const held=await navigator.wakeLock.request('screen');
        if(watch===null){held.release();return}
        lock=held;
        held.onrelease=()=>{if(lock===held) lock=null};
      }catch{}
    }
  }
  function stop(){
    if(watch!==null) navigator.geolocation.clearWatch(watch);
    watch=null;lock?.release();lock=null;clearInterval(staleTimer);
    el('start').textContent=metres>=total?'Finished':'Resume GPS';
    el('start').disabled=metres>=total;
    el('reset').hidden=false;
    el('help').hidden=metres>0;
    el('mode').textContent='Race mode';
  }
  function fix({coords}){
    if(watch===null) return;
    lastFix=Date.now();
    if(coords.accuracy>45){message('Weak GPS · Progress paused');return}
    const loc=L.latLng(coords.latitude,coords.longitude);
    // Hold steady at a stop. Fall back to the course when a phone omits heading.
    if(coords.speed==null || coords.speed>=0.7){
      heading=Number.isFinite(coords.heading) && coords.heading>=0 && coords.heading<360 ? coords.heading : null;
    }else if(bearing!==null) heading=bearing;
    const nearest=match(loc);
    if(!nearest || nearest.gap>Math.max(32,coords.accuracy)){
      message(metres<10?'Start on Kenmore at the house':'Off route · Check the map');
      position=loc;
      dot.setLatLng(loc);
      if(follow && heading!==null) orient(heading);
      if(follow && loc.distanceTo(at(metres))<250) map.panTo(loc,{animate:false});
      return;
    }
    position=loc;
    message('');
    lastProgress=Date.now();
    const m=Math.max(metres,nearest.m);
    render(m>total-10 && coords.accuracy<25?total:m);
    save();
    if(metres>=total) stop();
  }
  el('start').disabled=false;
  el('start').onclick=()=>{
    if(watch!==null){stop();message('Paused');return}
    if(!navigator.geolocation){message('GPS unavailable · Use the map under Exit');return}
    message('Finding your location…');
    el('mode').textContent='Live GPS';
    el('help').hidden=el('reset').hidden=true;
    el('start').textContent='Pause GPS';
    lastFix=Date.now();
    watch=navigator.geolocation.watchPosition(fix,error=>{
      if(error.code===1){stop();message('Allow location or tap Exit for the course map')}
      else message('Waiting for GPS · Progress paused');
    },{enableHighAccuracy:true,maximumAge:2000,timeout:15000});
    staleTimer=setInterval(()=>{if(Date.now()-lastFix>18000) message('Waiting for GPS · Progress paused')},3000);
    wake();
  };
  el('reset').onclick=()=>{
    position=heading=null;lastProgress=0;el('help').hidden=false;render(0);save();message('');
    el('start').disabled=false;el('start').textContent='Start GPS';el('reset').hidden=true;
  };
  document.addEventListener('visibilitychange',wake);
  window.addEventListener('pagehide',()=>{if(watch!==null)stop()});
}
