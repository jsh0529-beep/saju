window.graphic = name => 'assets/' + name + '.png';

// Render entirely on-device. Only titles from this run appear on the card.
window.makeCard = async function ({rank, score, solved, log}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const navy = '#16223f', cream = '#fff9e8', red = '#cb373a';
  const wins = log.filter(item => item.win);
  const lines = (wins.length ? wins : log).slice(0,5).map(item => item.card);
  const images = {};
  const art = ['sky','logo','dome','trees','cathappy',...lines.map(q => 'icons/' + q.icon)];
  await Promise.all([...new Set(art)].map(async name => {
    const img = new Image();
    img.src = window.graphic(name);
    await img.decode();
    images[name] = img;
  }));
  await document.fonts.ready;

  function box(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  function print(text,x,y,size,color = navy,align = 'left',width = 940) {
    ctx.fillStyle = color;
    ctx.font = size + 'px Neo, monospace';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text,x,y,width);
  }
  box(0,0,1080,1350,navy);
  box(12,12,1056,1326,cream);
  ctx.save();
  ctx.beginPath();
  ctx.rect(12,12,1056,388);
  ctx.clip();
  ctx.drawImage(images.sky,-300,-13,1800,475);
  ctx.drawImage(images.dome,478,221,278,155);
  ctx.drawImage(images.trees,-250,345,1740,78);
  ctx.drawImage(images.cathappy,648,104,406,308);
  ctx.drawImage(images.logo,58,64,544,127);
  box(66,222,462,74,navy);
  print('행안장관 도전기',297,260,48,'#ffdf56','center');
  ctx.restore();

  box(12,395,1056,10,navy);
  print('나의 초특급 자소서',68,483,61);
  print('청문회 결과',70,566,36,'#52617f');
  print(rank,303,566,42,red,'left',480);
  print('정답 ' + solved + '    |    최종 점수 ' + score,70,629,36);
  ctx.save();
  ctx.translate(900,538);
  ctx.rotate(-.15);
  ctx.strokeStyle = red;
  for (const radius of [98,83]) {
    ctx.lineWidth = radius === 98 ? 9 : 4;
    ctx.beginPath();
    ctx.arc(0,0,radius,0,2*Math.PI);
    ctx.stroke();
  }
  print('스펙',0,-29,46,red,'center');
  print('인증',0,29,46,red,'center');
  ctx.restore();
  box(58,689,964,63,navy);
  print('실제 업무',132,722,32,cream);
  print(wins.length ? '자소서에 적은 직함' : '다음 판에 도전할 직함',502,722,32,'#ffdf56');
  lines.forEach(({job,title,icon},i) => {
    const y = 800+90*i;
    ctx.drawImage(images['icons/'+icon],60,y-30,60,60);
    print(job,135,y,32,'#454d70','left',310);
    print('→',451,y,32,'#be5939');
    print(title,502,y,36,navy,'left',510);
    for (let x=62;x<1020;x+=20) box(x,y+43,10,3,'#e3c7a3');
  });
  print('평범한 일상을 화려한 스펙으로!',540,1250,38,navy,'center');
  print('온라인 밈으로 만든 가상의 풍자 게임 결과입니다.',540,1303,25,'#66677c','center');
  return canvas.toDataURL('image/png');
};
