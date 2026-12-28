<script def>{"navigationBarTitleText":"棱镜弧光"}</script>
<script setup>
import wx from 'wx';
export default { data:{sel:0,items:['传感器探针','开始游戏','渲染自查']},
 onKeyDown(e){const c=e&&e.code;if(c==='ArrowDown'||c==='ArrowRight')this.setData({sel:(this.data.sel+1)%3});if(c==='ArrowUp'||c==='ArrowLeft')this.setData({sel:(this.data.sel+2)%3});},
 onKeyUp(e){if(e&&(e.code==='Enter'||e.code==='Space')){wx.navigateTo({url:['/pages/probe/probe','/pages/game/game','/pages/selfcheck/selfcheck'][this.data.sel]});}} };
</script>
<template><view class="page"><text class="title">棱镜弧光</text><text class="sub">转头转动棱镜弧 · 把光折回去</text>
<view class="item {{sel===0?'on':''}}"><text>传感器探针</text></view>
<view class="item {{sel===1?'on':''}}"><text>开始游戏</text></view>
<view class="item {{sel===2?'on':''}}"><text>渲染自查</text></view>
<text class="foot">滑动选择 · 单击确认 · v1.0.10</text></view></template>
<style>.page{width:480px;height:352px;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center}.title{color:#3f6;font-size:44px}.sub{color:#3f6;font-size:18px;margin:10px}.item{border:2px solid #164;padding:12px 40px;margin:8px}.item text{color:#3f6;font-size:26px}.on{border-color:#3f6;background:#021}.foot{color:#3f6;font-size:15px;margin-top:14px}</style>
