// Canvas 渲染层（纯函数，可 mock ctx 测试）
// 真机教训：wx:for 空 view + 绝对定位 + 高频数组 setData 在真机不渲染光矢，
// 改为 Canvas 2D 直绘大形状，setData 只留低频文本兜底。
export const W = 480, H = 320, CX = 240, CY = 196;
const rad = d => d * Math.PI / 180;
// 双引擎兼容: 旧版(0.19)只认 setFillStyle/setStrokeStyle/setLineWidth+draw(),
// 新版认 fillStyle 属性+flush()。只写属性时旧引擎默认黑色画黑底=黑屏只剩模板HUD。
const setFill=(ctx,c)=>{try{ctx.fillStyle=c;}catch(e){} if(ctx.setFillStyle)try{ctx.setFillStyle(c);}catch(e){}};
const setStroke=(ctx,c)=>{try{ctx.strokeStyle=c;}catch(e){} if(ctx.setStrokeStyle)try{ctx.setStrokeStyle(c);}catch(e){}};
const setLW=(ctx,w)=>{try{ctx.lineWidth=w;}catch(e){} if(ctx.setLineWidth)try{ctx.setLineWidth(w);}catch(e){}};
// 光矢位置：dist 1=远(画面边缘) 0=贴核心；angle 轨道角
export function boltPos(b) {
  const r = 34 + b.dist * 196;
  return { x: CX + Math.sin(rad(b.angle)) * r, y: CY - Math.cos(rad(b.angle)) * r * 0.82, r: b.kind === 'heavy' ? 24 : 16 };
}
export function shieldPos(angleDeg, radius = 64) {
  return { x: CX + Math.sin(rad(angleDeg)) * radius, y: CY - Math.cos(rad(angleDeg)) * radius * 0.82 };
}
export function drawScene(ctx, s) {
  // s: {phase,count,msg,score,hp,mult,form,phaseLabel,eventLabel,shieldAngle,bolts,rings,flash,rank,settle,t}
  setFill(ctx,s.flash > 0 ? '#006633' : '#000000');
  ctx.fillRect(0, 0, W, H);
  setStroke(ctx,'#116644'); setLW(ctx,2);
  for (const a of [-54, -18, 18, 54]) { // 轨道引导线
    const p = shieldPos(a, 230);
    ctx.beginPath(); ctx.moveTo(CX, CY); ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  for (const r of s.rings || []) { // 脉冲环
    setStroke(ctx,'#33ff66'); setLW(ctx,5);
    ctx.beginPath(); ctx.arc(CX, CY, 30 + r.dist * 180, 0, Math.PI * 2); ctx.stroke();
  }
  // 核心
  setFill(ctx,'#33ff66');
  ctx.beginPath(); ctx.arc(CX, CY, 22, 0, Math.PI * 2); ctx.fill();
  setFill(ctx,'#000000');
  ctx.beginPath(); ctx.arc(CX, CY, 11, 0, Math.PI * 2); ctx.fill();
  // 弧盾：核心外大弧段 + 弧心亮点
  const a0 = rad(s.shieldAngle - 90 - 26), a1 = rad(s.shieldAngle - 90 + 26);
  setStroke(ctx,'#33ff66'); setLW(ctx,12); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(CX, CY, 64, a0, a1); ctx.stroke();
  const sp = shieldPos(s.shieldAngle, 64);
  setFill(ctx,'#ccffcc');
  ctx.beginPath(); ctx.arc(sp.x, sp.y, 10, 0, Math.PI * 2); ctx.fill();
  // 光矢：大圆 + 朝核心的尾迹线
  for (const b of s.bolts || []) {
    const p = boltPos(b);
    setStroke(ctx,'#33ff66'); setLW(ctx,6);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.sin(rad(b.angle)) * 34, p.y - Math.cos(rad(b.angle)) * 28); ctx.stroke();
    setFill(ctx,b.kind === 'heavy' ? '#ccffcc' : '#33ff66');
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    if (b.kind === 'heavy') { setFill(ctx,'#000000'); ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, Math.PI * 2); ctx.fill(); }
  }
  // HUD
  setFill(ctx,'#33ff66'); ctx.textAlign = 'center';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('分 ' + s.score + ' · 盾 ' + s.hp + ' · ×' + s.mult + ' ' + (s.form || ''), CX, 30);
  ctx.font = '18px sans-serif';
  ctx.fillText((s.phaseLabel || '') + (s.eventLabel ? ' · ' + s.eventLabel : '') +
    '  光矢' + (s.bolts ? s.bolts.length : 0) + ' t' + Math.floor(s.t || 0), CX, 56);
  if (s.phase !== 'play') {
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(s.phase === 'count' ? String(s.count) : (s.msg || ''), CX, 120);
  }
  if (s.phase === 'over') {
    ctx.font = 'bold 30px sans-serif'; ctx.fillText('段位 ' + s.rank, CX, 160);
    ctx.font = '20px sans-serif'; ctx.fillText(s.settle || '', CX, 192);
  }
  ctx.font = '16px sans-serif';
  ctx.fillText('转头/滑动移动弧盾 · 点头/单击震波', CX, H - 10);
  if (ctx.flush) try{ctx.flush();}catch(e){} if (ctx.draw) try{ctx.draw(true);}catch(e){try{ctx.draw();}catch(e2){}}
}
