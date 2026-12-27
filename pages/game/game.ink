<script def>{"navigationBarTitleText":"棱镜弧光"}</script>
<script setup>
import wx from 'wx';
import { createGame, tick, rankOf, multiplierForm, settlement, feedbackForEvent, wavePhase } from '../../utils/prism-core.js';
import { quatToYawPitch, mapYawToShield, createHeadTracker, feedHead, calibrate } from '../../config/sensors.js';
export default { data:{phase:'cal',count:3,score:0,hp:3,mult:1,shield:0,flash:0,form:'单线细弧',phaseLabel:'',eventLabel:'',msg:'正视前方校准 · 单击开始',rank:'',settle:'',boltsN:0,sh:'left:205px',rg:'opacity:0',s0:'left:-60px;top:-60px;opacity:0',s1:'left:-60px;top:-60px;opacity:0',s2:'left:-60px;top:-60px;opacity:0',s3:'left:-60px;top:-60px;opacity:0',s4:'left:-60px;top:-60px;opacity:0',s5:'left:-60px;top:-60px;opacity:0',s6:'left:-60px;top:-60px;opacity:0',s7:'left:-60px;top:-60px;opacity:0',s8:'left:-60px;top:-60px;opacity:0',s9:'left:-60px;top:-60px;opacity:0',s10:'left:-60px;top:-60px;opacity:0',s11:'left:-60px;top:-60px;opacity:0'},
 onLoad(){this.tr=createHeadTracker();this.shieldAng=0;this.yaw=0;this.nod=false;this.sensors=[];this.mkSensors();
   try{const r=this.enableWorldAwareness&&this.enableWorldAwareness();if(r&&r.catch)r.catch(()=>{});}catch(e){}},
 onShow(){for(const s of this.sensors){try{s.start();}catch(e){}}},
 onHide(){for(const s of this.sensors){try{s.stop();}catch(e){}}},
 onUnload(){clearInterval(this.timer);for(const s of this.sensors){try{s.stop();}catch(e){}}
   try{this.disableWorldAwareness&&this.disableWorldAwareness();}catch(e){}},
 mkSensors(){const mk=(name,fn)=>{const C=globalThis[name];if(typeof C==='undefined')return;
   try{const s=new C({frequency:30});this.sensors.push(s);
     s.addEventListener('reading',()=>{if(s.hasReading!==false)fn(s);});
     s.addEventListener('error',()=>{});}catch(e){}};
  mk('AbsoluteOrientationSensor',s=>{if(s.quaternion){this.lastQ=s.quaternion;const r=feedHead(this.tr,{q:s.quaternion,t:Date.now()});this.yaw=r.yaw;this.shieldAng=r.shield;if(r.nod)this.nod=true;this.absT=Date.now();}});
  this.gy=0;mk('Gyroscope',s=>{if(s.y!=null&&Date.now()-(this.absT||0)>1000){this.gy+=s.y*0.9;this.yaw=this.gy;}});},
 begin(){this.g=createGame({seed:Date.now()%100000});this.setData({phase:'count',count:3,msg:'准备'});let n=3;
  const cd=setInterval(()=>{n--;if(n<=0){clearInterval(cd);this.setData({phase:'play',msg:''});this.loop();}else{this.setData({count:n});}},700);},
 loop(){let last=Date.now();this.timer=setInterval(()=>{const now=Date.now();const dt=Math.min(0.1,(now-last)/1000);last=now;
   if(this.orientationSensor&&this.orientationSensor.quaternion&&Date.now()-(this.absT||0)>1000){this.lastQ=this.orientationSensor.quaternion;const r=feedHead(this.tr,{q:this.lastQ,t:Date.now()});this.yaw=r.yaw;this.shieldAng=r.shield;if(r.nod)this.nod=true;}
   tick(this.g,dt,{shieldAngle:this.lastQ?this.shieldAng:mapYawToShield(this.yaw,this.zero||0),nod:this.nod});this.nod=false;
   let flash=0,eventLabel=this.data.eventLabel;
   for(const ev of this.g.events){const f=feedbackForEvent(ev);flash=Math.max(flash,f.flashLevel);
     if(ev.label)eventLabel=ev.label;
     if(f.vibrateMs){try{wx.vibrateShort&&wx.vibrateShort({});}catch(e){}}}
   this.flash=flash;
   // setData 只低频同步文本兜底(4Hz)，光矢/弧盾/核心全部 Canvas 直绘，不走数组 diff
   if(now-(this.lastHud||0)>100){this.lastHud=now;
     const d={score:this.g.score,hp:this.g.hp,mult:this.g.multiplier,shield:Math.round(this.g.shieldAngle),flash,
       form:multiplierForm(this.g.multiplier).form,phaseLabel:wavePhase(this.g.t),eventLabel,boltsN:this.g.bolts.length,
       sh:'left:'+Math.round(205+Math.sin(this.g.shieldAngle*Math.PI/180)*150)+'px',
       rg:this.g.rings.length?'opacity:1':'opacity:0'};
     for(let i=0;i<12;i++){const b=this.g.bolts[i];
       if(b){const r=40+b.dist*190;d['s'+i]='left:'+Math.round(218+Math.sin(b.angle*Math.PI/180)*r)+'px;top:'+Math.round(150-Math.cos(b.angle*Math.PI/180)*r*0.72)+'px;opacity:1';}
       else d['s'+i]='left:-60px;top:-60px;opacity:0';}
     this.setData(d);}
   
   if(this.g.over){clearInterval(this.timer);let prevBest=0;try{prevBest=wx.getStorageSync('prismBest')||0;}catch(e){}
     const st=settlement(this.g,prevBest);
     try{wx.setStorageSync('prismBest',st.best);}catch(e){}
     this.setData({phase:'over',rank:st.rank,settle:'最佳 '+st.best+(st.newBest?' 新纪录':'')+(st.nextRank?' · 距'+st.nextRank+' '+st.toNext:'')+(st.newlyUnlocked.length?' · 解锁 '+st.newlyUnlocked.map(v=>v.name).join('/'):' · 弧盾 '+st.variants[st.variants.length-1].name),msg:'单击再来一局 · 双击返回'});}},50);},
 onKeyDown(e){const c=e&&e.code;if(c==='ArrowLeft'||c==='ArrowUp')this.yaw-=6;if(c==='ArrowRight'||c==='ArrowDown')this.yaw+=6;},
 onKeyUp(e){const c=e&&e.code;
  if(c==='Enter'){if(this.data.phase==='cal'){this.zero=this.yaw;if(this.lastQ)calibrate(this.tr,this.lastQ);this.begin();}else if(this.data.phase==='play'){this.nod=true;}else if(this.data.phase==='over'){this.begin();}}
  if(c==='Backspace'){wx.navigateBack();}} };
</script>
<page><view class="page"><text class="hud">分 {{score}} · 盾 {{hp}} · ×{{mult}} {{form}} · {{phaseLabel}}{{eventLabel?' · '+eventLabel:''}} 光矢{{boltsN}}</text><text class="msg" wx:if="{{phase!=='play'}}">{{phase==='count'?count:msg}}</text><text class="rank" wx:if="{{phase==='over'}}">段位 {{rank}} {{settle}}</text><view class="bolt" style="{{s0}}"><text class="bt">◆</text></view><view class="bolt" style="{{s1}}"><text class="bt">◆</text></view><view class="bolt" style="{{s2}}"><text class="bt">◆</text></view><view class="bolt" style="{{s3}}"><text class="bt">◆</text></view><view class="bolt" style="{{s4}}"><text class="bt">◆</text></view><view class="bolt" style="{{s5}}"><text class="bt">◆</text></view><view class="bolt" style="{{s6}}"><text class="bt">◆</text></view><view class="bolt" style="{{s7}}"><text class="bt">◆</text></view><view class="bolt" style="{{s8}}"><text class="bt">◆</text></view><view class="bolt" style="{{s9}}"><text class="bt">◆</text></view><view class="bolt" style="{{s10}}"><text class="bt">◆</text></view><view class="bolt" style="{{s11}}"><text class="bt">◆</text></view><view class="ring" style="{{rg}}"><text class="rt">○ 脉冲环 点头震波 ○</text></view><view class="core"><text class="ct">◎</text></view><view class="shieldbar" style="{{sh}}"><text class="st">━━━弧盾━━━</text></view><text class="foot">转头/滑动移动弧盾 · 点头/单击震波 · 弧盾{{shield}}°</text></view></page>
<style>.page{width:480px;height:352px;background:#000000;position:relative}.hud{color:#33ff66;font-size:20px;text-align:center;margin-top:10px}.msg{color:#33ff66;font-size:30px;text-align:center;margin-top:70px}.rank{color:#33ff66;font-size:20px;text-align:center}.bolt{position:absolute;width:44px;height:44px}.bt{color:#33ff66;font-size:40px;text-align:center}.core{position:absolute;left:212px;top:132px;width:56px;height:56px}.ct{color:#33ff66;font-size:52px;text-align:center}.shieldbar{position:absolute;top:236px;width:150px;height:34px}.st{color:#33ff66;font-size:24px;text-align:center}.ring{position:absolute;left:110px;top:96px;width:260px}.rt{color:#33ff66;font-size:20px;text-align:center}.foot{position:absolute;left:0;top:316px;width:480px;color:#33ff66;font-size:16px;text-align:center}</style>
