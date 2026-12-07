(function () {
  const hero = document.getElementById('hero-section');
  const canvas = document.getElementById('hero-shader-canvas');
  if (!hero || !canvas) return;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power'
  });
  if (!gl) return;

  const vertexSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  // Liquid navy-and-gold procedural field inspired by smooth domain-warped fBm
  const fragmentSource = `
    precision mediump float;
    varying vec2 v_uv;
    uniform float u_time;
    uniform vec2 u_resolution;
    uniform vec2 u_pointer;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = rot * p * 2.02;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 st = v_uv;
      float aspect = u_resolution.x / max(u_resolution.y, 1.0);
      vec2 p = (st - 0.5) * vec2(aspect, 1.0) * 1.65;

      vec2 pointerOffset = (u_pointer - 0.5) * vec2(aspect, 1.0) * 0.28;
      p -= pointerOffset * 0.35;

      float t = u_time * 0.14;
      vec2 q = vec2(
        fbm(p + vec2(0.0, t * 0.7)),
        fbm(p + vec2(5.2, 1.3) - t * 0.5)
      );
      vec2 r = vec2(
        fbm(p + 2.6 * q + vec2(1.7, 9.2) + t * 0.45),
        fbm(p + 2.6 * q + vec2(8.3, 2.8) - t * 0.35)
      );

      float f = fbm(p + 2.1 * r);

      vec3 deepNavy = vec3(0.031, 0.090, 0.200);
      vec3 hiqmaNavy = vec3(0.059, 0.176, 0.349);
      vec3 royalBlue = vec3(0.102, 0.278, 0.529);
      vec3 hiqmaGold = vec3(0.831, 0.686, 0.216);

      vec3 col = mix(deepNavy, hiqmaNavy, smoothstep(0.18, 0.72, f));
      col = mix(col, royalBlue, smoothstep(0.45, 0.92, length(q) * 0.85));

      float goldBand = smoothstep(0.56, 0.86, f) * smoothstep(0.32, 0.78, r.x);
      float distPointer = length((st - u_pointer) * vec2(aspect, 1.0));
      float pointerGlow = exp(-distPointer * 2.6) * 0.22;

      col += hiqmaGold * (goldBand * 0.28 + pointerGlow);

      float vignette = smoothstep(1.25, 0.2, length((st - 0.5) * vec2(aspect * 0.75, 1.0)));
      col *= mix(0.76, 1.04, vignette);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  const vs = compileShader(gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) return;

  const program = gl.createProgram();
  if (!program) return;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(program, 'a_position');
  const timeLoc = gl.getUniformLocation(program, 'u_time');
  const resLoc = gl.getUniformLocation(program, 'u_resolution');
  const ptrLoc = gl.getUniformLocation(program, 'u_pointer');

  gl.useProgram(program);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  let width = 0;
  let height = 0;
  let pointerX = 0.5;
  let pointerY = 0.5;
  let targetX = 0.5;
  let targetY = 0.5;
  let rafId = null;
  let isVisible = true;
  let startTime = performance.now();
  let pausedAt = 0;

  function resize() {
    const rect = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, Math.floor(rect.width * dpr));
    height = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  }

  hero.addEventListener(
    'pointermove',
    function (event) {
      const rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      targetY = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
    },
    { passive: true }
  );

  hero.addEventListener(
    'pointerleave',
    function () {
      targetX = 0.5;
      targetY = 0.5;
    },
    { passive: true }
  );

  function draw(now) {
    if (!isVisible || document.hidden) {
      rafId = null;
      return;
    }

    pointerX += (targetX - pointerX) * 0.04;
    pointerY += (targetY - pointerY) * 0.04;

    const elapsed = (now - startTime) * 0.001;
    gl.uniform1f(timeLoc, elapsed);
    gl.uniform2f(resLoc, width, height);
    gl.uniform2f(ptrLoc, pointerX, pointerY);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    rafId = window.requestAnimationFrame(draw);
  }

  function startLoop() {
    if (rafId !== null || !isVisible || document.hidden) return;
    if (pausedAt) {
      startTime += performance.now() - pausedAt;
      pausedAt = 0;
    }
    resize();
    rafId = window.requestAnimationFrame(draw);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
      pausedAt = performance.now();
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      function (entries) {
        isVisible = entries[0] && entries[0].isIntersecting;
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    observer.observe(hero);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopLoop();
    else startLoop();
  });

  window.addEventListener('resize', resize, { passive: true });
  startLoop();
})();
