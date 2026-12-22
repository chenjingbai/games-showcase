// jet-view.js — chase jet + lit cockpit panel (single responsibility).
import { clamp } from './flight.js';
export function drawStealthReconJetChaseView(ctx, W, H, st) {
  const p = st.plane, u = H / 720;
  ctx.save();
  ctx.translate(W / 2 - Math.sin(p.bank) * W * 0.045, H * 0.695 - p.pitch * H * 0.10 + Math.sin(st.time * 2.3) * 2.2);
  ctx.scale(0.80, 0.80);
  ctx.rotate(p.bank * 0.92);
  const poly = (pts, fill, stroke) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * u, y * u) : ctx.moveTo(x * u, y * u)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2 * u; ctx.stroke(); } };
  const glow = (pts, w = 3) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * u, y * u) : ctx.moveTo(x * u, y * u)); ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = w * u; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 12 * u; ctx.stroke(); ctx.shadowBlur = 0; };
  for (const side of [-1, 1]) {
    const fl = (44 + p.throttle * 96) * (1 + Math.sin(st.time * 31 + side) * 0.08);
    const g = ctx.createLinearGradient(0, 72 * u, 0, (72 + fl) * u);
    g.addColorStop(0, 'rgba(220,250,255,0.95)'); g.addColorStop(0.35, 'rgba(103,232,249,0.8)'); g.addColorStop(1, 'rgba(34,211,238,0)');
    poly([[side * 7, 70], [side * 19, 70], [side * 13, 72 + fl]], g);
  }
  for (const side of [-1, 1]) {
    poly([[side * 16, -26], [side * 202, 34], [side * 214, 48], [side * 196, 56], [side * 22, 34]], side < 0 ? '#46639c' : '#2c4470', 'rgba(103,232,249,0.35)');
    glow([[side * 20, -22], [side * 198, 38]], 3.6);
    poly([[side * 10, 42], [side * 54, 78], [side * 62, 88], [side * 14, 76]], '#151d2e', 'rgba(103,232,249,0.3)');
    poly([[side * 13, 30], [side * 34, 66], [side * 38, 84], [side * 16, 78]], '#0d1424', 'rgba(103,232,249,0.45)');
    glow([[side * 34, 66], [side * 38, 84]], 2.2);
    const blink = (st.time * 1.4 + (side < 0 ? 0 : 0.5)) % 1 < 0.14;
    ctx.beginPath(); ctx.arc(side * 208 * u, 47 * u, (blink ? 6 : 3.4) * u, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff5a5a' : '#5affa0'; if (blink) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 16 * u; } ctx.fill(); ctx.shadowBlur = 0;
  }
  const body = ctx.createLinearGradient(-30 * u, 0, 30 * u, 0);
  body.addColorStop(0, '#7d97c4'); body.addColorStop(0.5, '#3a5280'); body.addColorStop(1, '#16263f');
  poly([[-13, 82], [-27, 30], [-24, -18], [-11, -58], [0, -92], [11, -58], [24, -18], [27, 30], [13, 82], [0, 88]], body, 'rgba(103,232,249,0.55)');
  poly([[-13, 82], [-27, 30], [-24, -18], [0, -92], [0, 88]], 'rgba(190,220,255,0.22)');
  glow([[0, -88], [0, -58]], 2.4); glow([[-22, 24], [-13, 78]], 2.2); glow([[22, 24], [13, 78]], 2.2);
  const glass = ctx.createLinearGradient(-16 * u, -58 * u, 16 * u, -10 * u);
  glass.addColorStop(0, '#a5f3fc'); glass.addColorStop(0.4, '#155e75'); glass.addColorStop(1, '#082f3a');
  ctx.beginPath(); ctx.ellipse(0, -34 * u, 14 * u, 27 * u, 0, 0, Math.PI * 2); ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(103,232,249,0.8)'; ctx.lineWidth = 2 * u; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-5 * u, -46 * u, 4.5 * u, 11 * u, -0.25, 0, Math.PI * 2); ctx.fillStyle = 'rgba(236,254,255,0.8)'; ctx.fill();
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * 13 * u, 76 * u, 8 * u, 6 * u, 0, 0, Math.PI * 2); ctx.fillStyle = '#020617'; ctx.fill(); ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 2 * u; ctx.stroke(); }
  if (st.spotted) {
    const hg2 = ctx.createRadialGradient(0, -10 * u, 10 * u, 0, -10 * u, 240 * u);
    hg2.addColorStop(0, 'rgba(255,244,200,0.34)'); hg2.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = hg2; ctx.beginPath(); ctx.ellipse(0, -10 * u, 240 * u, 130 * u, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (st.shieldFlash > 0) {
    ctx.globalAlpha = Math.min(0.85, st.shieldFlash);
    ctx.beginPath(); ctx.ellipse(0, 6 * u, 228 * u, 104 * u, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 5 * u; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 24 * u; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 6 * u, 210 * u, 92 * u, 0, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(165,243,252,0.7)'; ctx.lineWidth = 2 * u; ctx.stroke();
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  ctx.restore();
}
export function drawLitCockpitInstruments(ctx,W,H,st) { const p=st.plane,u=H/720,cx=W/2,c=ctx,BL='rgba(170,205,240,0.3)';
const hdg=((p.heading*180/Math.PI) % 360+360) % 360; const spd=Math.round(p.speed*3.6),alt=Math.round(p.alt); c.save();
c.textAlign='center'; c.textBaseline='middle';
const rr=(x,y,w,h,r,fill,stroke)=>{ c.beginPath(); c.roundRect(x,y,w,h,r); if (fill) { c.fillStyle=fill; c.fill(); } if (stroke) { c.strokeStyle=stroke; c.lineWidth=1.6*u; c.stroke(); } };
const tx=(s,x,y,size,col,bold=true)=>{ c.font=`${bold?'bold ':''}${size*u}px Verdana,sans-serif`; c.fillStyle=col; c.fillText(s,x,y); };
for (const side of [-1,1]) { const x0=side<0?0:W; const g=c.createLinearGradient(x0,0,x0+side*-120*u,0);
g.addColorStop(0,'rgba(5,7,13,0.88)'); g.addColorStop(0.75,'rgba(20,26,38,0.80)'); g.addColorStop(1,'rgba(20,26,38,0)'); c.fillStyle=g; c.beginPath();
c.moveTo(x0,0); c.lineTo(x0-side*96*u,0); c.quadraticCurveTo(x0-side*138*u,H*0.42,x0-side*196*u,H*0.80);
c.lineTo(x0,H*0.86); c.closePath(); c.fill(); c.strokeStyle='rgba(150,190,225,0.4)'; c.lineWidth=2.4*u;
c.beginPath(); c.moveTo(x0-side*96*u,0); c.quadraticCurveTo(x0-side*138*u,H*0.42,x0-side*196*u,H*0.80); c.stroke();
 }
c.strokeStyle='rgba(10,14,22,0.9)'; c.lineWidth=15*u;
c.beginPath(); c.moveTo(70*u,-6*u); c.quadraticCurveTo(cx,44*u,W-70*u,-6*u); c.stroke();
 c.save(); c.translate(cx,H*0.815); c.rotate(p.bank*0.45);
c.beginPath(); c.ellipse(0,26*u,132*u,82*u,0,Math.PI,Math.PI*2); const nose=c.createLinearGradient(-132*u,0,132*u,0);
nose.addColorStop(0,'#39465e'); nose.addColorStop(0.5,'#141c2c'); nose.addColorStop(1,'#05080f'); c.fillStyle=nose; c.fill();
c.beginPath(); c.moveTo(0,-54*u); c.lineTo(0,20*u); c.strokeStyle='rgba(140,220,255,0.65)'; c.lineWidth=3.4*u; c.stroke();
c.restore(); const shelfY=H*0.775; const shelf=c.createLinearGradient(0,shelfY-30*u,0,H);
shelf.addColorStop(0,'rgba(44,52,68,0.86)'); shelf.addColorStop(0.14,'rgba(23,29,41,0.84)'); shelf.addColorStop(1,'rgba(7,10,18,0.88)'); c.beginPath();
c.moveTo(0,H); c.lineTo(0,shelfY+34*u); c.quadraticCurveTo(cx,shelfY-52*u,W,shelfY+34*u);
c.lineTo(W,H); c.closePath(); c.fillStyle=shelf; c.fill(); c.strokeStyle='rgba(190,220,250,0.30)'; c.lineWidth=2*u; c.stroke();
const hudW=300*u,hudH=196*u,hudX=cx-hudW/2,hudY=H*0.335; c.save();
c.translate(cx,hudY+hudH/2); c.rotate(p.bank*0.38); c.translate(-cx,-(hudY+hudH/2));
rr(hudX,hudY,hudW,hudH,26*u,'rgba(90,200,190,0.07)','rgba(140,255,230,0.55)');
c.strokeStyle='#0c111c'; c.lineWidth=13*u;
for (const side of [-1,1]) { c.beginPath(); c.moveTo(cx+side*104*u,hudY+hudH-6*u); c.lineTo(cx+side*128*u,shelfY-8*u); c.stroke(); }
const hg='#7dffd4'; c.strokeStyle=hg; c.fillStyle=hg; c.lineWidth=2.2*u;
c.shadowColor='rgba(80,255,210,0.8)'; c.shadowBlur=6*u; const hy=hudY+hudH*0.52-p.pitch*130*u;
for (const d of [-20,-10,0,10,20]) { const y=hy-d*3.1*u,wdt=(d === 0?118:78)*u; c.beginPath();
c.moveTo(cx-wdt,y); c.lineTo(cx-34*u,y); c.lineTo(cx-34*u,y+(d>0?7:-7)*u);
c.moveTo(cx+wdt,y); c.lineTo(cx+34*u,y); c.lineTo(cx+34*u,y+(d>0?7:-7)*u);
if (d<0) { c.setLineDash([9*u,7*u]); }
c.stroke(); c.setLineDash([]); tx(String(Math.abs(d)),cx-wdt-17*u,y,13,hg); tx(String(Math.abs(d)),cx+wdt+17*u,y,13,hg); }
c.beginPath(); c.arc(cx,hy,13*u,0,Math.PI*2); c.stroke(); c.beginPath();
c.moveTo(cx-30*u,hy); c.lineTo(cx-13*u,hy); c.moveTo(cx+13*u,hy); c.lineTo(cx+30*u,hy);
c.moveTo(cx,hy-13*u); c.lineTo(cx,hy-24*u); c.stroke(); const tape=(x,val,step,label,dim=1)=>{ c.save(); c.globalAlpha=dim;
rr(x-34*u,hudY+26*u,68*u,hudH-52*u,6*u,'rgba(4,30,26,0.45)','rgba(125,255,212,0.5)'); for (let i=-3; i <= 3; i++) {
const y=hudY+hudH/2+i*21*u; c.beginPath(); c.moveTo(x+20*u,y); c.lineTo(x+30*u,y); c.stroke();
if (i) tx(String(val+i*step),x-4*u,y,12.5,'rgba(160,255,225,0.85)'); }
rr(x-32*u,hudY+hudH/2-14*u,64*u,28*u,4*u,'rgba(6,46,38,0.92)',hg); tx(String(val),x,hudY+hudH/2,19,'#eafff6');
tx(label,x,hudY+15*u,12,hg); c.restore(); }; tape(hudX+52*u,spd,20,'SPD'); if (st.showHud!==false) tape(hudX+hudW-52*u,alt,25,'ALT',0.42);
tx(`${String(Math.round(hdg)).padStart(3,'0')}°`,cx,hudY+17*u,16,hg);
tx(`G ${(1+Math.abs(p.bank)*1.6).toFixed(1)}  AOA ${(4+Math.abs(p.pitch)*18).toFixed(0)}`,cx,hudY+hudH-15*u,13.5,hg);
c.shadowBlur=0; c.restore(); const mfd=(x,y,w,h,title,draw)=>{
rr(x-9*u,y-9*u,w+18*u,h+18*u,10*u,'rgba(16,21,31,0.84)','rgba(170,205,240,0.28)'); const scr=c.createLinearGradient(x,y,x,y+h);
scr.addColorStop(0,'rgba(10,26,36,0.88)'); scr.addColorStop(1,'rgba(4,16,26,0.88)'); rr(x,y,w,h,5*u,scr,'rgba(110,220,255,0.35)');
c.save(); c.beginPath(); c.roundRect(x,y,w,h,5*u); c.clip(); draw(x,y,w,h); const gl=c.createLinearGradient(x,y,x+w,y+h);
gl.addColorStop(0,'rgba(200,235,255,0.13)'); gl.addColorStop(0.45,'rgba(200,235,255,0)'); c.fillStyle=gl; c.fillRect(x,y,w,h);
c.restore(); tx(title,x+w/2,y-17*u,11.5,'#bedcf5'); c.fillStyle='#232d3e'; for (let i=0; i<5; i++) {
const bx=x+14*u+i*(w-28*u)/4; rr(bx-11*u,y-8*u,22*u,7*u,2*u,'#232d3e','rgba(170,205,240,0.25)');
rr(bx-11*u,y+h+1*u,22*u,7*u,2*u,'#232d3e','rgba(170,205,240,0.25)'); }
}; const mfdY=H*0.815,mfdH=118*u; mfd(cx-472*u,mfdY,196*u,mfdH,'FCR · TACTICAL',(x,y,w,h)=>{
c.strokeStyle='rgba(90,230,200,0.55)'; c.lineWidth=1.6*u;
for (const r of [0.32,0.62,0.92]) { c.beginPath(); c.arc(x+w/2,y+h*0.98,w*0.52*r,Math.PI,Math.PI*2); c.stroke(); }
for (const a of [-0.9,-0.45,0,0.45,0.9]) { c.beginPath(); c.moveTo(x+w/2,y+h*0.98);
c.lineTo(x+w/2+Math.sin(a)*w*0.48,y+h*0.98-Math.cos(a)*w*0.48); c.stroke(); }
const sweep=(st.time*0.7) % 1.8-0.9; c.strokeStyle='rgba(140,255,220,0.95)'; c.lineWidth=2.6*u;
c.beginPath(); c.moveTo(x+w/2,y+h*0.98);
c.lineTo(x+w/2+Math.sin(sweep)*w*0.48,y+h*0.98-Math.cos(sweep)*w*0.48); c.stroke();
const blips=[[-0.30,0.62,'#ff5a6e'],[0.18,0.80,'#ffd166'],[0.38,0.45,'#7dffd4'],[-0.12,0.34,'#7dffd4']];
for (const [bx,by,bc] of blips) { c.save(); c.translate(x+w/2+bx*w,y+h*(1-by)); c.rotate(Math.PI/4);
c.fillStyle=bc; c.fillRect(-4.5*u,-4.5*u,9*u,9*u); c.restore(); }
tx('RNG 40',x+34*u,y+13*u,11.5,'#8fe8ff');
tx(st.spotted?'TRK LOCK':'SRCH',x+w-40*u,y+13*u,11.5,st.spotted?'#ff8296':'#8fe8ff'); });
mfd(cx-108*u,mfdY+6*u,216*u,mfdH-6*u,'PFD · ENG',(x,y,w,h)=>{ const hyy=y+h*0.44-p.pitch*60*u;
c.save(); c.translate(x+w/2,y+h*0.44); c.rotate(-p.bank*0.8); c.translate(-(x+w/2),-(y+h*0.44));
c.fillStyle='#14507e'; c.fillRect(x,y-h*0.3,w,hyy-y+h*0.3);
c.fillStyle='#5e3d1e'; c.fillRect(x,hyy,w,y+h-hyy+h*0.3); c.strokeStyle='#eafff6'; c.lineWidth=2.4*u;
c.beginPath(); c.moveTo(x,hyy); c.lineTo(x+w,hyy); c.stroke(); c.lineWidth=1.5*u;
c.restore(); c.strokeStyle='#ffd166'; c.lineWidth=3*u;
c.beginPath(); c.moveTo(x+w/2-34*u,y+h*0.44); c.lineTo(x+w/2-10*u,y+h*0.44);
c.lineTo(x+w/2,y+h*0.44+8*u); c.lineTo(x+w/2+10*u,y+h*0.44); c.lineTo(x+w/2+34*u,y+h*0.44); c.stroke();
const barRow=(label,frac,col,yy)=>{ tx(label,x+30*u,yy,11.5,'#bfe9ff');
rr(x+58*u,yy-6*u,w-92*u,12*u,3*u,'rgba(255,255,255,0.14)');
rr(x+58*u,yy-6*u,(w-92*u)*clamp(frac,0,1),12*u,3*u,col); tx(`${Math.round(frac*100)}`,x+w-17*u,yy,12,'#eafff6');
}; barRow('N1',p.throttle,'#7dffd4',y+h-40*u); barRow('FUEL',(st.fuel ?? 80)/100,'#ffd166',y+h-19*u);
tx(`${spd} KM/H`,x+42*u,y+14*u,13,'#eafff6'); tx(`${alt} M`,x+w-36*u,y+14*u,13,'#eafff6'); });
mfd(cx+276*u,mfdY,196*u,mfdH,'SMS · THREAT',(x,y,w,h)=>{ c.strokeStyle='rgba(255,170,90,0.6)'; c.lineWidth=1.6*u;
c.beginPath(); c.arc(x+w/2,y+h*0.52,w*0.30,0,Math.PI*2); c.stroke();
c.beginPath(); c.arc(x+w/2,y+h*0.52,w*0.16,0,Math.PI*2); c.stroke(); c.fillStyle='#eafff6';
c.beginPath(); c.moveTo(x+w/2,y+h*0.52-13*u);
c.lineTo(x+w/2-8*u,y+h*0.52+10*u); c.lineTo(x+w/2+8*u,y+h*0.52+10*u); c.closePath(); c.fill();
const threats=[[-0.34,0.24,'SAM'],[0.30,0.30,'AA'],[0.36,0.74,'LGT'],[-0.30,0.78,'EMP']]; for (const [bx,by,lab] of threats) {
const px=x+w/2+bx*w,py=y+h*by; c.strokeStyle='#ff8296'; c.lineWidth=2*u;
c.beginPath(); c.moveTo(px,py-9*u); c.lineTo(px+9*u,py+7*u); c.lineTo(px-9*u,py+7*u); c.closePath(); c.stroke();
tx(lab,px,py+17*u,10.5,'#ffb3c0'); }
tx(`EXP ${Math.round(st.exposure||0)}%`,x+w/2,y+13*u,12.5,(st.exposure||0)>65?'#ff8296':'#ffd166');
tx(`HULL ${Math.round(st.hull ?? 100)}`,x+w/2,y+h-12*u,12,'#8fe8ff'); }); const icpY=mfdY-44*u;
rr(cx-92*u,icpY,184*u,40*u,7*u,'#11161f',BL);
rr(cx-82*u,icpY+6*u,164*u,15*u,3*u,'#06231c','rgba(125,255,212,0.4)');
tx(`HDG ${String(Math.round(hdg)).padStart(3,'0')}  ALT ${alt}  COM1`,cx,icpY+13.5*u,11.5,'#7dffd4');
for(let i=0;i<8;i++)rr(cx-80*u+i*20.5*u,icpY+26*u,16*u,9*u,2*u,'#26303f');
for (const side of [-1,1]) { const on=side<0?st.spotted:(st.exposure||0)>65;
rr(cx+side*128*u-26*u,icpY+4*u,52*u,32*u,5*u,on?(side<0?'#7a1020':'#7a4a08'):'#141a24',BL);
tx(side<0?'WARN':'CAUT',cx+side*128*u,icpY+20*u,12,on?'#ffe2e8':'rgba(170,200,230,0.45)'); }
for (const side of [-1,1]) { const x0=side<0?6*u:W-150*u; rr(x0,mfdY-6*u,144*u,H-mfdY+6*u,12*u,'#121926',BL);
 }
const thX=78*u,thTop=mfdY+12*u,thBot=H-52*u;
rr(thX-13*u,thTop,26*u,thBot-thTop,9*u,'#05070c',BL);
const thY=thBot-p.throttle*(thBot-thTop); c.strokeStyle='#39465e'; c.lineWidth=11*u; c.lineCap='round';
c.beginPath(); c.moveTo(thX,thBot+8*u); c.lineTo(thX,thY+8*u); c.stroke();
rr(thX-27*u,thY-13*u,54*u,27*u,9*u,'#232d3e',BL);
const stX=W-78*u,stBase=H-40*u; c.beginPath(); c.ellipse(stX,stBase,40*u,15*u,0,0,Math.PI*2);
c.fillStyle='#0b0f18'; c.fill(); c.strokeStyle=BL; c.lineWidth=1.6*u; c.stroke();
c.save(); c.translate(stX,stBase-4*u); c.rotate(clamp(p.bank,-0.7,0.7)*0.38);
c.strokeStyle='#2c3648'; c.lineWidth=15*u; c.lineCap='round'; c.beginPath(); c.moveTo(0,0); c.lineTo(0,-62*u); c.stroke();
rr(-17*u,-104*u,34*u,48*u,12*u,'#232d3e',BL); c.beginPath(); c.arc(0,-96*u,8*u,0,Math.PI*2);
c.fillStyle='#39465e'; c.fill(); c.strokeStyle=BL; c.lineWidth=1.6*u; c.stroke();
c.beginPath(); c.arc(11*u,-78*u,5*u,0,Math.PI*2); c.fillStyle='#ff5a6e'; c.fill(); c.restore();
 c.restore(); }