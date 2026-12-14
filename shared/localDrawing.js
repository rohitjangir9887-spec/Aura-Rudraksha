import { validateDrawing } from "./drawing.js";

// Offline studies are deliberately limited to subjects we can actually construct.
export function localDrawing(prompt, mode) {
  if (typeof prompt !== "string" || !["Diagram", "Sketch"].includes(mode)) return null;
  const commands = [];
  const hindi = /[\u0900-\u097f]/.test(prompt);
  const language = (en, hi) => hindi ? hi : en;
  const finish = (en, hi) => validateDrawing({title: language(en, hi), commands});
  const curve = (points, shade = 0, strokeWidth = 1.6) => commands.push({type:"curve", points, shade, strokeWidth});
  const oval = (cx, cy, rx, ry, shade = 0) => commands.push({type:"ellipse", cx, cy, rx, ry, shade});
  const line = (x1,y1,x2,y2, type = "line") => commands.push({type,x1,y1,x2,y2});
  const label = (x,y,text) => commands.push({type:"text",x,y,text});
  const annotate = (x,y,endX,endY,en,hi) => {
    if (mode !== "Diagram") return;
    line(x + (x > 300 ? -48 : 48), y, endX, endY, "arrow");
    label(x,y,language(en,hi));
  };
  const shadow = (y) => {
    oval(313,y,154,13,1);
    oval(302,y-1,96,8,2);
  };
  if (mode === "Diagram" && /→|->|=>/.test(prompt)) {
    const steps = prompt.replace(/^.*?[:：]/,"").split(/→|->|=>/).map(s => s.trim());
    if (steps.length > 7 || steps.some(s => !s || s.length > 32)) return null;
    const gap = 420/(steps.length-1);
    steps.forEach((text,i) => {
      const y = 40+i*gap;
      if (i) line(300,y-gap+22,300,y-23,"arrow");
      commands.push({type:"rect",x:65,y:y-21,width:470,height:42});
      label(300,y,text);
    });
    return finish("Flowchart","प्रवाह आरेख");
  }
  if (mode === "Diagram" && /water cycle|जल चक्र/i.test(prompt)) {
    oval(116,83,38,38,1);
    for (let i=0;i<12;i++) {
      const a = i*Math.PI/6;
      line(116+46*Math.cos(a),83+46*Math.sin(a),116+60*Math.cos(a),83+60*Math.sin(a));
    }
    curve([[258,104],[233,82],[251,59],[280,55],[312,29],[350,53],[382,45],[405,72],[393,104],[258,104]],1);
    curve([[20,393],[124,377],[250,390],[344,374],[450,228],[578,391]]);
    for (let i=0;i<4;i++) curve([[20,406+i*15],[92,412+i*15],[182,403+i*15],[256,409+i*15],[332,402+i*15]]);
    line(109,357,231,119,"arrow"); line(376,119,430,221,"arrow"); line(454,298,331,416,"arrow");
    label(120,229,language("Evaporation","वाष्पीकरण"));
    label(315,72,language("Condensation","संघनन"));
    label(479,156,language("Precipitation","वर्षा"));
    label(474,351,language("Runoff","बहाव"));
    label(176,470,language("Collection","संग्रहण"));
    return finish("The water cycle","जल चक्र");
  }
  if (/rudraksh|रुद्राक्ष/i.test(prompt)) {
    shadow(427);
    // Project corrugated longitudinal ridges onto the front of a spherical bead.
    const beadPoint = (longitude, t, jitter) => {
      const radius = 186 * Math.sin(t);
      return [Math.round(300 + radius * Math.sin(longitude) + jitter),
        Math.round(232 - 184*Math.cos(t) - 37*Math.sin(t)*Math.cos(longitude) + jitter/2)];
    };
    for (let i=0; i<=10; i++) {
      const angle = (i-5)*Math.PI/10;
      const groove = [];
      for (let j=0; j<=32; j++) {
        groove.push(beadPoint(angle, j*Math.PI/32, 6*Math.sin(j*4.6+i*3)));
      }
      curve(groove,0,i%2 ? 1.2 : 3.3);
      if (i===10) break;
      for (let k=1;k<8;k++) {
        const t = k*Math.PI/9 + 0.08*Math.cos(i*9+k);
        const ridge = [];
        for(let j=0;j<13;j++) {
          const a = j*Math.PI/6;
          ridge.push(beadPoint(angle+.157+.124*Math.cos(a), t+.128*Math.sin(a), 4*Math.sin(i+k+j*4)));
        }
        curve(ridge, Math.min(3, Math.floor(i/6 + k/6)), 1.1);
      }
    }
    oval(300,49,24,7,3);
    annotate(72,64,269,50,"Opening","छिद्र");
    annotate(527,347,405,332,"Groove","रेखा");
    return finish("Rudraksha • surface study","रुद्राक्ष • सतह का अध्ययन");
  }
  if (/\b(plant|flower|sunflower|paudha|phool)\b|पौध|फूल|पुष्प|सूरजमुखी/i.test(prompt)) {
    curve([[297,385],[288,294],[303,215],[297,159]]);
    curve([[306,385],[297,295],[312,215],[306,159]]);
    for(let i=0;i<15;i++) {
      const a=i*2*Math.PI/15;
      const petal = [[31,0],[73,-15],[108,0],[72,14],[31,0]].map(([x,y]) =>
        [300+x*Math.cos(a)-y*Math.sin(a),126+x*Math.sin(a)+y*Math.cos(a)]);
      curve(petal, i%2+1);
    }
    oval(300,126,35,35,3);
    for(const side of [-1,1]) {
      const y = side===1 ? 295 : 350;
      const x = 300+side*142;
      curve([[297,y],[300+side*45,y-69],[x,y-87],[300+side*88,y-14],[297,y]],1);
      line(297,y,x,y-87);
      for(let i=1;i<=5;i++) {
        const vx=297+side*20*i, vy=y-12*i;
        line(vx,vy,vx+side*9,vy-23);
        line(vx,vy,vx+side*30,vy+5);
      }
    }
    line(130,385,470,385);
    for(let i=-3;i<=3;i++) curve([[300,385],[300+i*10,404],[300+i*22,423],[300+i*38,475-12*Math.abs(i)]]);
    annotate(80,99,192,111,"Flower","फूल");
    annotate(514,243,426,225,"Leaf","पत्ती");
    annotate(80,240,289,254,"Stem","तना");
    annotate(510,443,403,437,"Roots","जड़ें");
    return finish("Sunflower","सूरजमुखी");
  }
  if (/\b(cat|kitten|billi)\b|बिल्ली/i.test(prompt)) {
    shadow(438);
    curve([[286,412],[189,431],[141,401],[150,341],[185,286],[212,280],[203,329],[183,385],[201,404],[260,389]],1);
    oval(306,325,102,105,1);
    curve([[211,222],[194,86],[281,134],[319,130],[403,82],[392,231],[347,269],[283,273],[211,222]],2);
    curve([[215,142],[213,106],[248,137],[215,142]],1);
    curve([[355,136],[387,105],[379,151],[355,136]],1);
    for (const x of [255,347]) {
      oval(x,190,25,13); oval(x,190,5,10,3);
    }
    curve([[289,221],[312,219],[300,232],[289,221]],3);
    for (let i=0;i<3;i++) {
      line(273,228+i*5,198,212+i*18);
      line(328,228+i*5,405,212+i*18);
    }
    oval(271,417,33,13,1); oval(338,417,33,13,1);
    return finish("Cat study","बिल्ली का रेखाचित्र");
  }
  if (/\b(face|portrait|human|person|manav)\b|चेहरा|मानव|पोर्ट्रेट/i.test(prompt)) {
    curve([[226,320],[221,373],[173,393],[125,454],[475,454],[428,393],[371,373],[367,320]],1);
    oval(188,238,20,34); oval(412,238,20,34);
    curve([[204,163],[231,94],[300,75],[373,101],[399,170],[391,257],[369,311],[332,351],[296,361],[258,345],[224,311],[207,260],[204,163]]);
    curve([[206,229],[196,150],[220,94],[272,63],[338,64],[386,98],[408,157],[395,226],[376,154],[317,130],[264,151],[221,185],[206,229]],2);
    for (const x of [251,348]) {
      curve([[x-24,205],[x-9,198],[x+8,198],[x+23,205]]);
      curve([[x-23,223],[x-8,215],[x+8,216],[x+23,223],[x+6,228],[x-8,228],[x-23,223]]);
      oval(x,222,5,5,3);
    }
    curve([[300,220],[285,267],[300,275],[314,269]]);
    curve([[270,307],[291,299],[302,303],[311,299],[333,307],[313,315],[290,314],[270,307]]);
    for(let i=0;i<8;i++) line(222+i*4,250+i*4,242+i*5,285+i*4);
    return finish("Portrait study","चेहरे का रेखाचित्र");
  }
  if (/\b(cup|mug|tea cup|chashak)\b|कप|प्याला/i.test(prompt)) {
    shadow(399);
    curve([[389,192],[472,178],[499,211],[496,258],[456,306],[392,319],[392,291],[453,266],[470,222],[448,208],[389,221]],2);
    curve([[157,186],[170,287],[213,355],[288,374],[368,350],[405,287],[430,186]],1);
    oval(293,190,137,46,1);
    oval(293,195,119,32,2);
    annotate(478,345,435,280,"Handle","हत्था");
    annotate(96,130,180,166,"Rim","किनारा");
    return finish("Cup study","प्याले का रेखाचित्र");
  }
  return null;
}
