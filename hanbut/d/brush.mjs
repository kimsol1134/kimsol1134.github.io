// Deterministic bristle stamps: no raster assets, no random flicker on redraw.
export function noise(a){const v=Math.sin(a*127.1+311.7)*43758.5453;return v-Math.floor(v);}
export function brush(ctx,points,{width=25,opacity=.8,seed=1,locked=false}={}){
 if(!points.length)return;
 ctx.save();ctx.fillStyle='#252b27';
 let travel=0;
 const stamp=(x,y,p,t,angle)=>{
  const spread=width*p*(.83+.12*Math.sin(t*.027+seed)+.05*Math.sin(t*.11));
  // Sparse, low opacity edge fibers create absorbent paper edges.
  ctx.globalAlpha=opacity*.025;
  ctx.beginPath();ctx.ellipse(x,y,spread*.59,spread*.36,angle+.3,0,Math.PI*2);ctx.fill();
  for(let b=0;b<42;b++){
   const z=(b/41-.5),r=noise(b+seed*53);
   const edge=Math.abs(z)*2;
   if(noise(Math.floor(t/14)*11+b+seed)> .985-edge*.07)continue;
   const offset=z*spread;
   const jitter=(noise(b+Math.floor(t/5)*3+seed)-.5)*.8;
   const xx=x-Math.sin(angle+.23)*offset+jitter;
   const yy=y+Math.cos(angle+.23)*offset+jitter;
   ctx.globalAlpha=opacity*(.15+r*.20)*(1-edge*.32);
   ctx.beginPath();ctx.ellipse(xx,yy,.45+r*.53,1.2+r*1.3,angle-Math.PI/2,0,Math.PI*2);ctx.fill();
  }
 };
 if(points.length===1){stamp(points[0].x,points[0].y,points[0].p||.8,0,-.7);ctx.restore();return;}
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
  const steps=Math.max(1,Math.ceil(len/1.25));
  for(let k=0;k<steps;k++){
   const u=k/steps,t=travel+u*len;
   let pressure=(a.p??.9)*(1-u)+(b.p??.9)*u;
   // An initial press and a naturally tapering final lift.
   pressure*=Math.min(1,.48+t/15);
   if(i===points.length-1)pressure*=1-.27*u*u;
   stamp(a.x+dx*u,a.y+dy*u,pressure,t,angle);
  }
  travel+=len;
 }
 ctx.restore();
}
export function soften(points){
 if(points.length<3)return points;
 const out=[points[0]];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1],radius=9;
  const l1=Math.hypot(b.x-a.x,b.y-a.y),l2=Math.hypot(c.x-b.x,c.y-b.y);
  const r1=Math.min(radius,l1*.22),r2=Math.min(radius,l2*.22);
  const q={x:b.x+(a.x-b.x)*r1/l1,y:b.y+(a.y-b.y)*r1/l1,p:b.p};
  const r={x:b.x+(c.x-b.x)*r2/l2,y:b.y+(c.y-b.y)*r2/l2,p:b.p};
  out.push(q);
  for(let k=1;k<=7;k++){const t=k/7;out.push({x:(1-t)**2*q.x+2*(1-t)*t*b.x+t*t*r.x,y:(1-t)**2*q.y+2*(1-t)*t*b.y+t*t*r.y,p:b.p});}
 }
 out.push(points.at(-1));return out;
}
