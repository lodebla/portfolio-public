// Inflate an engraved outline along a lens profile. A second, smaller lens
// forms the stem, so the narrow neck can turn edge-on without folding over.
(() => {
  const die = document.querySelector('.die');
  const canvas = die.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;

  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 surface;
    layout(location=2) in vec2 uv;
    uniform vec2 angle;
    out vec3 normal, position;
    out vec2 path;
    mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    vec3 rotate(vec3 v){
      v.yz=spin(angle.x)*v.yz;
      v.xz=spin(angle.y)*v.xz;
      return v;
    }
    void main() {
      position=rotate(point);
      normal=rotate(surface);
      path=uv;
      gl_Position=vec4(position.xy/3.64,-position.z*.14,1.-.042*position.z);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 position, normal;
    in vec2 path;
    uniform float light, ruby;
    out vec4 color;
    float line(float d,float w){return exp(-abs(d)/w);}
    // Long softboxes and narrow strip lights, reflected at two different depths.
    vec3 studio(vec3 r,float u) {
      float h=r.y+.22*r.x+.12*sin(5.*r.z+u);
      float k=r.x-.32*r.z+.23*r.y;
      vec3 indigo=vec3(.055,.20,.89), ice=vec3(.56,.82,1.), amber=vec3(1.,.32,.08);
      vec3 col=vec3(.025,.018,.062)+vec3(.012,.018,.046);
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
      float face=abs(dot(n,eye));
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
      vec3 tint=mix(vec3(.08,.26,.92),vec3(.96,.54,.19),smoothstep(.38,.86,opal));
      col+=tint*(line(streak,.085)*.5+line(streak-.16,.015)*.65);
      col+=vec3(.78,.68,1.)*(line(streak+.24,.009)*.7+line(streak+.3,.01)*.35);
      col+=vec3(.22,.25,.42)*pow(.5+.5*cos(arc*53.+sin(u*8.)),8.)*.30;
      col*=.54+.46*smoothstep(-1.65,.3,position.z);
      col+=vec3(.7,.78,1.)*pow(1.-face,5.)*1.35;
      col+=vec3(.2,.14,.12)*pow(1.-face,2.);
      vec3 glass=1.-exp(-col*1.68);
      vec3 garnet=vec3(glass.b*1.14,glass.r*.72,glass.g*.63);
      color=vec4(mix(glass,garnet,ruby),1.);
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
  const ruby = gl.getUniformLocation(program, 'ruby');
  const vertices = [], indices = [], pieces = {};
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  function lens(curve, cx, cy, depth, steps = 144) {
    outline.setAttribute('d', curve);
    const length = outline.getTotalLength();
    const ring = Array.from({length: steps}, (_, i) => outline.getPointAtLength(i * length / steps));
    const layers = 32;
    for (let i = 0; i <= steps; i++) {
      const p = ring[i % steps];
      const prev = ring[(i + steps - 1) % steps], next = ring[(i + 1) % steps];
      const dx = (p.x - cx) * .068, dy = (cy - p.y) * .068;
      const tx = next.x - prev.x, ty = prev.y - next.y;
      const u = i * 2 * Math.PI / steps;
      for (let j = 0; j <= layers; j++) {
        const v = (j / layers - .5) * Math.PI;
        const c = Math.cos(v), s = Math.sin(v);
        // A shallow flute catches the light along the cut edge.
        const radius = c * (1 + .014 * Math.cos(7*v));
        const slope = s * (1 + .014 * Math.cos(7*v)) + c * .098 * Math.sin(7*v);
        const base = vertices.length / 8;
        vertices.push((cx - 50) * .068 + dx * radius, (50 - cy) * .068 + dy * radius, depth * s,
          -ty * depth * c, tx * depth * c, (tx * dy - ty * dx) * slope, u, v);
        if (i < steps && j < layers) {
          const b = base + layers + 1;
          indices.push(base, b, base+1, b, b+1, base+1);
        }
      }
    }
  }
  const stem = 'M50 54Q53 54 54 68Q55 85 68 96H32Q45 85 46 68Q47 54 50 54Z';
  for (const suit of ['spade','heart','club','diamond']) {
    const start = indices.length;
    if (suit === 'club') {
      for (const [x,y] of [[50,28],[28,59],[72,59]]) {
        lens(`M${x} ${y-23}a23 23 0 1 1 0 46a23 23 0 1 1 0 -46Z`, x, y, 1.16, 72);
      }
    } else if (suit === 'spade') {
      lens('M50 3C66 25 95 39 95 61C95 84 67 93 50 70C33 93 5 84 5 61C5 39 34 25 50 3Z', 50, 49, 1.12);
    } else {
      lens(document.querySelector(`#pip-${suit} path`).getAttribute('d'), 50, suit === 'heart' ? 42 : 50, 1.15);
    }
    if (suit === 'club' || suit === 'spade') lens(stem, 50, 79, .45, 64);
    pieces[suit] = { start: start * 2, count: indices.length - start };
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 32, i * 12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.viewport(0, 0, canvas.width, canvas.height);
  die.addEventListener('pose', ({detail: {suit, x, y}}) => {
    if (!die.classList.contains('live')) return;
    const piece = pieces[suit];
    gl.uniform2f(angle, x, y);
    gl.uniform1f(light, .24 + y*.45);
    gl.uniform1f(ruby, suit === 'heart' || suit === 'diamond' ? 1 : 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, piece.start);
  });
  canvas.addEventListener('webglcontextlost', () => die.classList.remove('live'));
  die.classList.add('live');
})();
