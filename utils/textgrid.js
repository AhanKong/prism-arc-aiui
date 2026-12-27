// 纯文本网格渲染：真机只验证过 text 通道，canvas/style绑定/wx:for 均黑屏
export const COLS=21,ROWS=11,CX=10,CY=8;
export function renderGrid(g){
 const grid=Array.from({length:ROWS},()=>Array(COLS).fill('　'));
 const put=(x,y,ch)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&x<COLS&&y>=0&&y<ROWS)grid[y][x]=ch;};
 for(const r of (g.rings||[])){const y=CY-r.dist*7;for(let x=2;x<COLS-2;x+=2)put(x,y,'○');}
 for(const b of (g.bolts||[])){const a=b.angle*Math.PI/180;
   put(CX+Math.sin(a)*b.dist*9,CY-Math.cos(a)*b.dist*7.5,b.kind==='heavy'?'⬢':'◆');}
 for(const da of [-24,-16,-8,0,8,16,24]){const a=(g.shieldAngle+da)*Math.PI/180;
   put(CX+Math.sin(a)*3.2,CY-Math.cos(a)*2.6,'━');}
 put(CX,CY,'◎');
 return grid.map(r=>r.join(''));
}
