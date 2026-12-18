// A closed tube, swept around a different centreline for each chapter. The grid
// stays put on the GPU: only the pose, the light and the chapter weights change.
(() => {
  const stage = document.querySelector('.stage');
  const canvas = stage.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;

  const vertex = `#version 300 es
    precision highp float;
    uniform vec4 weights;
    uniform vec3 angle;
    uniform float lift, split;
    out vec3 normal, position;
    out vec2 path;
    const float tau = 6.283185307;
    mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    vec3 axis(float u) {
      float s=sin(u), c=cos(u), b=sin(2.*u), d=cos(2.*u);
      // Knot, heartbeat, paper loop, and a rounded four-lobed socket.
      vec3 knot = vec3(s + 2.*b, c - 2.*d, -1.02*sin(3.*u))*.89;
      vec3 pulse = vec3(2.42*s,1.54*b,1.09*c);
      vec3 loop = vec3(2.06*c,2.1*s,1.35*b);
      vec3 box = vec3(2.08*c-.28*cos(3.*u),2.08*s+.28*sin(3.*u),1.04*d);
      return knot*weights.x + pulse*weights.y + loop*weights.z + box*weights.w;
    }
    vec3 rotate(vec3 v){
      v.yz=spin(angle.x)*v.yz;
      v.xz=spin(angle.y)*v.xz;
      v.xy=spin(angle.z)*v.xy;
      return v;
    }
    void main() {
      float u=tau*float(gl_VertexID/65)/320.;
      float v=tau*float(gl_VertexID%65)/64.;
      vec3 centre=axis(u);
      vec3 T=normalize(axis(u+.002)-axis(u-.002));
      vec3 A=normalize(cross(T,vec3(.001,.002,1.))), B=cross(T,A);
      float twist=u*2.+.55*sin(3.*u)+lift;
      vec3 X=cos(twist)*A+sin(twist)*B, Y=cos(twist)*B-sin(twist)*A;
      float width=.72+.08*cos(3.*u+lift)+.12*(1.-weights.x);
      float depth=.51+.05*sin(2.*u);
      vec3 p=centre+width*cos(v)*X+depth*sin(v)*Y;
      // Three strands follow the same centreline at rest. Between projects
      // they untangle into intersecting hoops, still in the visitor's grip.
      if (split > 0.) {
        float strand=float(gl_InstanceID)-1.;
        float phase=strand*1.0472;
        vec3 rim=vec3(cos(u),sin(u),0.);
        vec3 N=rim*cos(v)+vec3(0.,0.,sin(v));
        vec3 hoop=(2.44+.16*strand)*rim+.235*N;
        hoop.yz=spin(phase+.48)*hoop.yz;
        N.yz=spin(phase+.48)*N.yz;
        hoop.xy=spin(phase*.55)*hoop.xy;
        N.xy=spin(phase*.55)*N.xy;
        p=mix(p,hoop,split);
        normal=normalize(rotate(mix(normalize(cos(v)*X/width+sin(v)*Y/depth),N,split)));
      } else {
        normal=normalize(rotate(cos(v)*X/width+sin(v)*Y/depth));
      }
      position=rotate(p);
      position.y+=.16*weights.x;
      path=vec2(u,v);
      gl_Position=vec4(position.xy/3.64,-position.z*.14,1.-.042*position.z);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 position, normal;
    in vec2 path;
    uniform float light, day, cut;
    out vec4 color;
    float line(float d,float w){return exp(-abs(d)/w);}
    // Long softboxes and narrow strip lights, reflected at two different depths.
    vec3 studio(vec3 r,float u) {
      float h=r.y+.22*r.x+.12*sin(5.*r.z+u);
      float k=r.x-.32*r.z+.23*r.y;
      vec3 indigo=vec3(.23,.18,.99), ice=vec3(.56,.82,1.), amber=vec3(1.,.32,.08);
      vec3 col=vec3(.025,.018,.062)+vec3(.16,.11,.24)*day;
      col+=mix(indigo,ice,smoothstep(-.8,.85,r.x))*smoothstep(.0,.91,h)*.82;
      col+=vec3(.95,.91,1.)*(line(h-.68,.025)*1.8+line(h-.62,.009)+line(h-.8,.17)*.55);
      col+=indigo*(line(k+.62,.18)+line(h+.56,.12)*.76);
      col+=ice*(line(k+.63,.017)+line(k-.41,.04)*smoothstep(.1,.6,-r.y));
      col+=mix(vec3(.92,.36,.83),amber,smoothstep(-.5,.4,r.x))*(1.55*line(h+.8,.09)+line(k-.83,.13));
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
      vec3 tint=mix(vec3(.16,.115,.96),vec3(.95,.28,.105),smoothstep(.38,.86,opal));
      col+=tint*(line(streak,.085)*.5+line(streak-.16,.015)*.65);
      col+=vec3(.78,.68,1.)*(line(streak+.24,.009)*.7+line(streak+.3,.01)*.35);
      col+=vec3(.27,.20,.47)*pow(.5+.5*cos(arc*53.+sin(u*8.)),8.)*.30;
      col*=.54+.46*smoothstep(-1.65,.3,position.z);
      col+=vec3(.7,.78,1.)*pow(1.-face,5.)*1.35;
      col+=vec3(.2,.14,.12)*pow(1.-face,2.);
      vec3 glass=1.-exp(-col*1.68);
      // Reveal the actual parametric grid beneath the glass as the reader
      // opens the technical notes. Screen derivatives keep strokes one pixel wide.
      float sweep=position.y*.115 + position.x*.05 + .56 - 1.33*cut;
      vec2 uv=path*vec2(80.,16.)/6.283185307;
      vec2 dist=abs(fract(uv-.5)-.5)/max(fwidth(uv),vec2(.0001));
      float wire=1.-smoothstep(.15,1.05,min(dist.x,dist.y));
      vec3 lines=mix(vec3(.71,.64,1.),vec3(.21,.09,.63),day);
      vec3 base=mix(vec3(.046,.044,.085),vec3(.89,.87,.96),day);
      vec3 frame=mix(base,lines,wire*(.52+.45*face))+.13*col;
      float edge=line(sweep,.018)*smoothstep(.01,.12,cut);
      color=vec4(mix(frame,glass,smoothstep(-.07,.07,sweep))+edge,1.);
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
  const indices = new Uint16Array(320 * 64 * 6);
  let offset = 0;
  for (let i = 0; i < 320; i++) {
    for (let j = 0; j < 64; j++) {
      const p = i * 65 + j;
      indices.set([p, p + 1, p + 65, p + 1, p + 66, p + 65], offset);
      offset += 6;
    }
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const uniform = name => gl.getUniformLocation(program, name);
  const angle = uniform('angle'), lift = uniform('lift'), weights = uniform('weights');
  const light = uniform('light'), day = uniform('day');
  const cut = uniform('cut');
  const split = uniform('split');
  const pose = new Float32Array(4);
  let width = 0;
  function resize() {
    const size = Math.min(1400, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.65)));
    if (!size || width === size) return;
    width = canvas.width = canvas.height = size;
    gl.viewport(0, 0, size, size);
  }
  const render = ({chapter, x, y, roll, clock, reveal, spread}) => {
    const first = Math.floor(chapter), t = chapter - first;
    pose.fill(0);
    pose[first] = 1 - t;
    if (t) pose[first + 1] = t;
    gl.uniform4fv(weights, pose);
    gl.uniform3f(angle, x + .24, y - .3, -.36 + roll);
    gl.uniform1f(lift, .28 * Math.sin(clock * .71));
    gl.uniform1f(light, .18 + .45 * Math.sin(clock * .44));
    gl.uniform1f(day, document.documentElement.dataset.theme === 'light' ? 1 : 0);
    gl.uniform1f(cut, reveal);
    gl.uniform1f(split, spread);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElementsInstanced(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0, spread ? 3 : 1);
  };
  resize();
  stage.addEventListener('pose', e => render(e.detail));
  new ResizeObserver(() => { resize(); stage.dispatchEvent(new Event('paint')); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => stage.classList.remove('live'));
  stage.classList.add('live');
})();
