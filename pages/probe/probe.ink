<script def>{"navigationBarTitleText":"传感器探针"}</script>
<script setup>
import wx from 'wx';
import { createProbe, feedSample, probeReport, quatToYawPitch } from '../../config/sensors.js';
export default { data:{line1:'传感器: 检测中',line2:'',line3:'',line4:'滑动模拟转头 · 单击模拟点头 · 双击返回',simYaw:0},
 onLoad(){this.probe=createProbe();this.startSensors();this.timer=setInterval(()=>this.refresh(),500);},
 onUnload(){clearInterval(this.timer);try{this.sensor&&this.sensor.stop();}catch(e){}},
 startSensors(){const self=this;
  try{ if(typeof AbsoluteOrientationSensor!=='undefined'){this.sensor=new AbsoluteOrientationSensor({frequency:60});
    this.sensor.addEventListener('reading',()=>{const yp=quatToYawPitch(this.sensor.quaternion);feedSample(this.probe,{yaw:yp.yaw,pitch:yp.pitch,t:Date.now()});});
    this.sensor.start();this.setData({line1:'传感器: AbsoluteOrientationSensor 已启动'});return;} }catch(e){}
  try{ if(typeof Gyroscope!=='undefined'){this.sensor=new Gyroscope({frequency:60});this.gy=0;
    this.sensor.addEventListener('reading',()=>{this.gy+=this.sensor.y*0.9;feedSample(this.probe,{yaw:this.gy,pitch:this.sensor.x*20,t:Date.now()});});
    this.sensor.start();this.setData({line1:'传感器: Gyroscope 已启动'});return;} }catch(e){}
  this.setData({line1:'传感器: 无IMU(模拟器) · 触控模拟'});},
 refresh(){const r=probeReport(this.probe);this.setData({line2:'频率 '+r.hz+'Hz 样本 '+r.samples+' 点头 '+r.nods,line3:'噪声3σ '+r.noise3Sigma+'° 峰值 '+r.peak+'° 漂移 '+r.drift+'°'});},
 onKeyDown(e){const c=e&&e.code;let y=this.data.simYaw;if(c==='ArrowLeft'||c==='ArrowUp')y-=5;if(c==='ArrowRight'||c==='ArrowDown')y+=5;this.setData({simYaw:y});
  feedSample(this.probe,{yaw:y,pitch:0,t:Date.now()});this.refresh();},
 onKeyUp(e){const c=e&&e.code;if(c==='Enter'){const t=Date.now();feedSample(this.probe,{yaw:this.data.simYaw,pitch:16,t});feedSample(this.probe,{yaw:this.data.simYaw,pitch:2,t:t+800});this.refresh();}
  if(c==='Backspace'){wx.navigateBack();}} };
</script>
<template><view class="page"><text class="t">传感器探针</text><text class="l">{{line1}}</text><text class="l">{{line2}}</text><text class="l">{{line3}}</text><text class="l">模拟yaw {{simYaw}}°</text><text class="f">{{line4}}</text></view></template>
<style>.page{width:480px;height:352px;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center}.t{color:#3f6;font-size:34px;margin-bottom:16px}.l{color:#3f6;font-size:20px;margin:6px}.f{color:#3f6;font-size:15px;margin-top:16px}</style>
