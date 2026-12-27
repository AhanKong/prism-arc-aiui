// 传感器探针纯逻辑：统计/点头检测/四元数转yaw-pitch，页面层喂真实或模拟样本
export function quatToYawPitch(q){const[x,y,z,w]=q;const yaw=Math.atan2(2*(w*y+x*z),1-2*(y*y+x*x))*180/Math.PI;const s=2*(w*x-y*z);const pitch=Math.asin(Math.max(-1,Math.min(1,s)))*180/Math.PI;return{yaw,pitch};}
export function createProbe(){return{samples:0,firstT:null,lastT:null,yaws:[],pitches:[],nods:0,lastNodT:-1e9,pitchPeak:0,armed:false};}
export function feedSample(p,{yaw,pitch,t}){if(p.firstT===null)p.firstT=t;p.lastT=t;p.samples++;p.yaws.push(yaw);p.pitches.push(pitch);if(p.yaws.length>1800){p.yaws.shift();p.pitches.shift();}
 // 点头：pitch下探超12°后回升到6°内计一次，700ms冷却
 if(pitch>12){p.armed=true;p.pitchPeak=Math.max(p.pitchPeak,pitch);}
 if(p.armed&&pitch<6&&t-p.lastNodT>700){p.nods++;p.lastNodT=t;p.armed=false;p.pitchPeak=0;}
 return p;}
function stats(a){if(!a.length)return{mean:0,sigma:0,peak:0};const m=a.reduce((s,v)=>s+v,0)/a.length;const sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/a.length);return{mean:m,sigma:sd,peak:Math.max(...a.map(v=>Math.abs(v-m)))};}
export function probeReport(p){const dur=(p.lastT!==null&&p.firstT!==null)?(p.lastT-p.firstT)/1000:0;const ys=stats(p.yaws);const drift=p.yaws.length>10?Math.abs(p.yaws[p.yaws.length-1]-p.yaws[0]):0;
 return{hz:dur>0?+(p.samples/dur).toFixed(1):0,samples:p.samples,yawMean:+ys.mean.toFixed(1),noise3Sigma:+(3*ys.sigma).toFixed(2),peak:+ys.peak.toFixed(2),drift:+drift.toFixed(2),nods:p.nods,
 pass:{hz:dur>0&&p.samples/dur>=30,noise:3*ys.sigma<=2,peak:ys.peak<3}};}
export function mapYawToShield(yaw,zero=0){const d=yaw-zero;const mag=Math.max(0,Math.abs(d)-3);return Math.max(-90,Math.min(90,Math.sign(d)*mag*(90/25)));}
