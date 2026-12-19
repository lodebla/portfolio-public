// Fold the same SVG facets used in the small printed indices into the four 3D marks.
(() => {
  const die = document.querySelector('.die');
  const canvas = die.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return;

  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 surface;
    uniform vec2 angle;
    out vec3 ink, position;
    mat2 spin(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    void main() {
      ink=surface;
      position=point;
      position.yz=spin(angle.x)*position.yz;
      position.xz=spin(angle.y)*position.xz;
      gl_Position=vec4(position.xy/3.64,-position.z*.14,1.-.042*position.z);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 ink, position;
    out vec4 color;
    void main(){
      vec3 fold=normalize(cross(dFdx(position),dFdy(position)));
      float key=dot(fold,normalize(vec3(-.4,.65,.82)));
      float glint=pow(max(0.,dot(fold,normalize(vec3(.4,.2,1.)))),16.);
      color=vec4(ink*(.67+.36*key)+.14*glint,1.);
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
  const vertices = [], indices = [], pieces = {};
  function origami(suit) {
    const depth = new Map([
      [6, 8], [14, 12], [15, 11], [17, 12], [30.5, 15], [36, 16], [40.5, 16],
      [52.8, 24], [64.4, 15], [72, 15], [78, 10], [82.5, 12], [88, 11],
      [91, 17], [92.5, 9], [96.8, 14], [104, 13], [123, 6], [124.2, 6], [105, 10],
    ]);
    const edges = new Map();
    function panel(points, color) {
      const base = vertices.length / 6;
      for (const [x,y,z] of points) {
        vertices.push((x-65)*.052, (60-y)*.052, z*.052, ...color);
      }
      for (let i=2; i<points.length; i++) indices.push(base,base+i-1,base+i);
    }
    // Each leg is a separate narrow prism. The two far legs belong only
    // on the negative side of the belly, the two near legs only on the positive.
    const legs = new Map([[72,-12],[17,-10],[88,10],[30.5,12]]);
    for (const path of document.querySelectorAll(`#pip-${suit} path`)) {
      const fill = path.getAttribute('fill');
      const rgb = fill.slice(1).match(/../g).map(c => parseInt(c,16)/255);
      const heights = path.dataset.z?.split(' ').map(Number);
      const points = path.getAttribute('d').slice(1,-1).split('L').map((pair,i) => {
        const [x,y] = pair.split(' ').map(Number);
        const z = heights ? heights[i] : fill === '#fffdf5' ? 12 : y < 30 ? 6 : depth.get(x) ?? 10;
        return [x,y,z];
      });
      // The box already describes six projected surfaces and four open flaps.
      if (suit === 'box') { panel(points,rgb); continue; }
      const leg = suit === 'boar' && points.some(p => p[1] > 90) ? legs.get(points[0][0]) : null;
      if (leg) {
        for (const p of points) {
          p[2] = leg + 3;
          if (p[1] < 85) p[1] -= 5;
        }
      }
      const reverse = points.map(([x,y,z]) => [x,y,leg ? leg-3 : -z]);
      panel(points,rgb);
      panel(reverse,rgb);
      for (let i=0; i<points.length; i++) {
        const j=(i+1)%points.length;
        const key = [points[i].join(),points[j].join()].sort().join(':');
        if (!edges.delete(key)) edges.set(key, [[points[i],points[j],reverse[j],reverse[i]],rgb]);
      }
    }
    for (const [rim,color] of edges.values()) panel(rim,color.map(c => c*.72));
    if (suit !== 'boar') return;
    for (const side of [-1,1]) {
      panel(Array.from({length:12}, (_,i) => {
        const t = i*Math.PI/6;
        return [106.4+2*Math.cos(t),50.3+2*Math.sin(t),side*14];
      }),[.04,.04,.08]);
    }
  }
  for (const {dataset:{pick}} of document.querySelectorAll('[data-pick]')) {
    const start = indices.length;
    origami(pick);
    pieces[pick] = { start: start * 2, count: indices.length - start };
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.viewport(0, 0, canvas.width, canvas.height);
  die.addEventListener('pose', ({detail: {suit, x, y}}) => {
    if (!die.classList.contains('live')) return;
    const piece = pieces[suit];
    gl.uniform2f(angle, x, y);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_SHORT, piece.start);
  });
  canvas.addEventListener('webglcontextlost', () => die.classList.remove('live'));
  die.classList.add('live');
})();
