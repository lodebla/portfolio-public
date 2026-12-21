// The printed suits stay visible until the glass renderer is ready.
(() => {
  const die = document.querySelector('.die');
  const canvas = die.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;

  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 surface;
    layout(location=2) in vec3 detail;
    uniform vec2 angle;
    out vec3 normal, position;
    out vec2 path;
    flat out float finish;
    uniform bool openBox;
    mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    vec3 rotate(vec3 v){
      if (openBox) {
        v.xz=spin(.92)*v.xz;
        v.yz=spin(.61)*v.yz;
      }
      v.yz=spin(angle.x)*v.yz;
      v.xz=spin(angle.y)*v.xz;
      return v;
    }
    void main() {
      position=rotate(point);
      normal=rotate(surface);
      path=detail.xy;
      finish=detail.z;
      gl_Position=vec4(position.xy/3.64,-position.z*.14,1.-.042*position.z);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 position, normal;
    in vec2 path;
    uniform float light;
    uniform vec3 pigment;
    flat in float finish;
    out vec4 color;
    float line(float d,float w){return exp(-abs(d)/w);}
    // Long softboxes and narrow strip lights, reflected at two different depths.
    vec3 studio(vec3 r,float u) {
      float h=r.y+.22*r.x+.12*sin(5.*r.z+u);
      float k=r.x-.32*r.z+.23*r.y;
      vec3 indigo=pigment, ice=mix(pigment,vec3(1.),.56), amber=vec3(1.,.32,.08);
      vec3 col=vec3(.026,.019,.04)+pigment*.085;
      col+=mix(indigo,ice,smoothstep(-.8,.85,r.x))*smoothstep(.0,.91,h)*.82;
      col+=vec3(.95,.91,1.)*(line(h-.68,.025)*1.8+line(h-.62,.009)+line(h-.8,.17)*.55);
      col+=indigo*(line(k+.62,.18)+line(h+.56,.12)*.76);
      col+=ice*(line(k+.63,.017)+line(k-.41,.04)*smoothstep(.1,.6,-r.y));
      col+=mix(vec3(.53,.73,.96),amber,smoothstep(-.5,.4,r.x))*(1.55*line(h+.8,.09)+line(k-.83,.13));
      col+=vec3(1.,.87,.77)*(line(k-.89,.015)*1.65+line(h+.76,.012));
      return col;
    }
    void main(){
      vec3 n=normalize(normal), eye=normalize(vec3(-position.xy*.04,1.));
      if (dot(n,eye)<0.) n=-n;
      float face=clamp(dot(n,eye),0.,1.);
      float u=path.x,v=path.y;
      vec3 r=reflect(-eye,n);
      float a=light+.21*sin(2.*u);
      r.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*r.xz;
      float f=pow(1.-face,2.);
      vec3 outside=studio(r,u);
      vec3 inner=studio(normalize(r-.9*n+.28*eye),-u);
      vec3 col=mix(inner*vec3(.64,.58,.82),outside,.36+.58*f);
      float arc=v+.32*sin(u*3.0+light);
      float streak=sin(arc*2.+.4*sin(4.*u));
      float opal=.5+.5*cos(u*3.+v*2.+light);
      vec3 tint=mix(pigment,vec3(.94,.48,.21),smoothstep(.38,.86,opal));
      col+=tint*(line(streak,.085)*.5+line(streak-.16,.015)*.65);
      col+=vec3(.78,.68,1.)*(line(streak+.24,.009)*.7+line(streak+.3,.01)*.35);
      col+=vec3(.22,.25,.42)*pow(.5+.5*cos(arc*53.+sin(u*8.)),8.)*.30;
      col+=pigment*(.08+.18*face);
      col*=.52+.48*smoothstep(-1.65,.3,position.z);
      col+=vec3(.7,.78,1.)*pow(1.-face,5.)*1.35;
      col+=vec3(.2,.14,.12)*pow(1.-face,2.);
      vec3 glass=1.-exp(-col*1.68);
      if (finish>1.5) glass=vec3(1.,.91,.73)*(.72+.28*face)+.25*glass;
      else if (finish>.5) glass=vec3(.014,.019,.062)+.15*glass+pow(max(r.y,0.),22.);
      color=vec4(glass,1.);
    }`;
  const program = gl.createProgram();
  for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const angle = gl.getUniformLocation(program, 'angle');
  const light = gl.getUniformLocation(program, 'light');
  const pigment = gl.getUniformLocation(program, 'pigment');
  const openBox = gl.getUniformLocation(program, 'openBox');
  const colors = {
    ldb: [.045,.12,.87], care: [.98,.012,.075], box: [.01,.56,.37],
    mentat: [.01,.33,.93], boar: [.29,.09,.84],
  };
  const vertices = [], indices = [], pieces = {};
  const tau = 2 * Math.PI;
  const { cos, sin, abs, sign } = Math;
  const power = (x, e) => sign(x) * abs(x) ** e;

  // Each patch has a regular grid, including a duplicate seam for the UVs.
  function patch(rows, cols, vertex) {
    const first = vertices.length / 9;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        vertex(i / rows, j / cols, i);
        if (i === rows || j === cols) continue;
        const a = first + i * (cols + 1) + j, b = a + cols + 1;
        indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }

  // A rounded solid, from a sphere (e=1) to a softly bevelled slab (e=.18).
  // The normals use the dual exponent so even thin edges catch the light.
  function solid([cx,cy,cz], [rx,ry,rz], e=1, roll=0, yaw=0, material=0, taper=0) {
    const cr = cos(roll), sr = sin(roll), ca = cos(yaw), sa = sin(yaw);
    const detail = Math.max(rx,ry,rz) > .65 ? 40 : 20;
    patch(detail, detail/2, (s,t) => {
      const u = s*tau, v = (t-.5)*Math.PI;
      const a = cos(v)*cos(u), b = sin(v), c = cos(v)*sin(u);
      const h = power(b,e), k = 1 - taper*h;
      const x = rx*power(a,e)*k, y = ry*h, z = rz*power(c,e)*k;
      const nx = power(a,2-e)/rx, nz = power(c,2-e)/rz;
      const ny = (power(b,2-e)*k + taper*(1-b*b))/ry;
      const X = cr*x-sr*y, N = cr*nx-sr*ny;
      vertices.push(cx+ca*X-sa*z, cy+sr*x+cr*y, cz+sa*X+ca*z,
        ca*N-sa*nz, sr*nx+cr*ny, sa*N+ca*nz, u,v,material);
    });
  }

  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  function sample(curve, count) {
    outline.setAttribute('d', curve);
    const length = outline.getTotalLength();
    return Array.from({length: count+1}, (_,i) => outline.getPointAtLength(i*length/count));
  }

  function heart() {
    const steps = 160, depth = 1.65;
    const ring = sample(document.querySelector('#pip-heart path').getAttribute('d'), steps);
    patch(steps, 44, (s,t,i) => {
      const p = ring[i], prev = ring[(i+steps-1)%steps], next = ring[(i+1)%steps];
      const dx = (p.x-50)*.068, dy = (42-p.y)*.068;
      const tx = next.x-prev.x, ty = prev.y-next.y;
      const u = s*tau, v = (t-.5)*Math.PI;
      const c = cos(v), h = sin(v);
      const radius = c * (1 + .014*cos(7*v));
      const slope = h * (1 + .014*cos(7*v)) + c*.098*sin(7*v);
      vertices.push(dx*radius, .544+dy*radius, depth*h,
        -ty*depth*c, tx*depth*c, (tx*dy-ty*dx)*slope, u,v,0);
    });
  }

  // Continuous bent glass letters with oval cross sections and sealed ends.
  function stroke(curve, z) {
    const steps = 112, path = sample(curve, steps);
    const radius = .283;
    patch(steps, 24, (s,t,i) => {
      const p = path[i], prev = path[Math.max(0,i-1)], next = path[Math.min(i+1,steps)];
      const dx = next.x-prev.x, dy = next.y-prev.y;
      const u = tau*s, v = tau*t, k = cos(v)/Math.hypot(dx,dy);
      const nx = -dy*k, ny = dx*k;
      vertices.push(p.x+radius*nx,p.y+radius*ny,z+.47*sin(v), nx,ny,.60*sin(v), u,v,0);
    });
    for (const p of [path[0],path[steps]]) solid([p.x,p.y,z],[radius,radius,.47]);
  }
  function monogram() {
    stroke('M-2.85 1.46V-.99Q-2.85 -1.46 -2.38 -1.46H-1.6',-.22);
    stroke('M-1.06 -1.46V1.46H-.75C1 1.46 1 -1.46 -.75 -1.46Z',.16);
    stroke('M1.13 -1.46V1.46H1.95C3 1.46 3 .06 1.95 .06H1.13',-.1);
    stroke('M1.8 .06C3.21 .06 3.21 -1.46 1.95 -1.46H1.13',-.1);
  }

  function network() {
    const nodes = [[-1.87,1.52,-.65],[1.88,.75,.68],[-.76,-1.7,.1]];
    nodes.forEach((a,i) => {
      const b = nodes[(i+1)%nodes.length];
      const [x,y,z] = b.map((n,j) => n-a[j]);
      solid(a,[1.12,1.12,1.12]);
      solid(a.map((n,j) => (n+b[j])/2), [Math.hypot(x,y,z)/2,.23,.23], .65,
        Math.atan2(y,Math.hypot(x,z)), Math.atan2(z,x));
    });
  }

  function box() {
    solid([0,-1.65,0],[1.56,.14,1.56],.19);
    for (let i=0; i<4; i++) {
      const yaw = i*Math.PI/2;
      solid([1.44*cos(yaw),-.34,1.44*sin(yaw)],[.14,1.37,1.56],.19,0,yaw);
      solid([1.98*cos(yaw),1.31,1.98*sin(yaw)],[.72,.10,1.49],.19,.53,yaw);
    }
  }

  function boar() {
    solid([-.83,.16,0],[1.99,1.34,1.17],.9,.12);
    solid([1.05,.17,0],[1.02,1.24,.99],.93,.55);
    solid([2.01,-.16,0],[.57,1.07,.6],.85,1.18,0,0,-.31);
    solid([2.94,-.55,0],[.18,.36,.48],.7,-.29);
    for (const side of [-1,1]) {
      const z = side*.73;
      // Offset the far pair so all four feet read from the side, too.
      solid([-1.72+side*.33,-1.17,z],[.32,.93,.30],.75,-.16,0,0,-.34);
      solid([.74+side*.23,-1.23,z],[.30,.95,.27],.75,.12,0,0,-.34);
      solid([1.05,1.18,z*.85],[.32,.63,.25],.93,.28,0,0,.77);
      solid([1.73,.41,z*1.08],[.145,.145,.145],1,0,0,1);
      solid([2.42,-.22,z*.61],[.105,.46,.115],1,-.38,0,2,.77);
      solid([3.10,-.50,side*.19],[.04,.095,.07],1,0,0,1);
    }
    for (let i=0;i<4;i++) solid([.32-i*.39,1.37-i*.038,0],[.22,.39,.2],1,.62,0,0,.72);
  }

  const models = { ldb:monogram, care:heart, box, mentat:network, boar };
  for (const [suit, build] of Object.entries(models)) {
    const start = indices.length;
    build();
    pieces[suit] = { start:start*2, count:indices.length-start };
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.viewport(0, 0, canvas.width, canvas.height);
  die.addEventListener('pose', ({detail: {suit, x, y}}) => {
    if (!die.classList.contains('live')) return;
    const piece = pieces[suit];
    gl.uniform2f(angle, x, y);
    gl.uniform1f(light, .24 + y*.45);
    gl.uniform1i(openBox, suit === 'box');
    gl.uniform3fv(pigment, colors[suit]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, piece.start);
  });
  canvas.addEventListener('webglcontextlost', () => die.classList.remove('live'));
  die.classList.add('live');
})();
