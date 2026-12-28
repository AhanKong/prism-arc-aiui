<script def>{"navigationBarTitleText":"渲染自查"}</script>
<script setup>
import wx from 'wx';
export default { data:{diag:'ctx未取',tick:0},
 onReady(){let ctx=null;try{ctx=wx.createCanvasContext('sc');}catch(e){}
   this.ctx=ctx;this.setData({diag:ctx?'ctx已取 flush中':'ctx为空'});
   const draw=()=>{if(!this.ctx)return;const c=this.ctx;
     c.fillStyle='#000000';c.fillRect(0,0,240,110);
     c.fillStyle='#40ff5e';c.fillRect(20,20,90,50);
     c.beginPath();c.arc(170,45,32,0,6.2832);c.fill();
     c.font='24px sans-serif';c.fillText('CANVAS',60,100);c.flush();};
   draw();this.timer=setInterval(()=>{draw();this.setData({tick:this.data.tick+1});},1000);},
 onUnload(){clearInterval(this.timer);},
 onKeyUp(e){if(e&&e.code==='Backspace')wx.navigateBack();} };
</script>
<page><view class="page">
<text class="t">1文字 TEXT OK v1.0.10 {{diag}} t{{tick}}</text>
<view class="row"><view class="block"></view><text class="t">2色块view</text></view>
<canvas id="sc" width="240" height="110" class="cv"></canvas>
<text class="t">3canvas上图 4字符画:</text>
<text class="grid">....*....</text><text class="grid">...===...</text><text class="grid">....O....</text>
<text class="t">双击返回</text>
</view></page>
<style>.page{width:480px;height:352px;background:#000000;display:flex;flex-direction:column;align-items:center}.t{color:#40ff5e;font-size:20px}.row{display:flex;flex-direction:row;align-items:center}.block{width:90px;height:36px;background:#40ff5e;margin:6px}.cv{width:240px;height:110px}.grid{color:#40ff5e;font-size:24px;line-height:26px}</style>
