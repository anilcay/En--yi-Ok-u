import * as THREE from 'three';

/** Sahneyi küçük çözünürlükte çizer, kenar çizgisi ekler ve tam sayı katla büyütür. */
export class PixelRenderer {
  readonly gl: THREE.WebGLRenderer;
  readonly rt: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: THREE.ShaderMaterial;
  /** Gölge kaç karede bir yenilenir. Yavaş cihazda artar. */
  shadowEvery = 2;
  private frame = 0;
  /** Resmin hedef satır sayısı: azalınca pikseller büyür */
  rows = 290;
  w = 480;
  h = 270;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.gl.setPixelRatio(1);
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.autoUpdate = false;
    this.gl.shadowMap.type = THREE.BasicShadowMap;
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // dönüşümü aşağıdaki gölgelendirici yapar
    const depth = new THREE.DepthTexture(480, 270, THREE.UnsignedIntType);
    this.rt = new THREE.WebGLRenderTarget(480, 270, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth, colorSpace: THREE.SRGBColorSpace,
    });
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tex: { value: this.rt.texture }, dep: { value: depth }, px: { value: new THREE.Vector2() },
        nf: { value: new THREE.Vector2(0.2, 260) }, flash: { value: 0 },
      },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        varying vec2 v; uniform sampler2D tex, dep; uniform vec2 px, nf; uniform float flash;
        float w(vec2 o){ float d = texture2D(dep, v + o * px).x; return 1./nf.x + d * (1./nf.y - 1./nf.x); }
        vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
        float bayer(vec2 p){ vec2 a = mod(floor(p), 2.), b = mod(floor(p * .5), 2.);
          return (4. * (a.x * 2. + a.y * 3. - a.x * a.y * 4.) + (b.x * 2. + b.y * 3. - b.x * b.y * 4.)) / 16.; }
        void main(){
          vec3 c = enc(texture2D(tex, v).rgb);
          float o = w(vec2(0.));
          float lap = (4. * o - w(vec2(1,0)) - w(vec2(-1,0)) - w(vec2(0,1)) - w(vec2(0,-1))) / o;
          float e = smoothstep(.035, .075, lap) * smoothstep(1./70., 1./30., o);
          c = mix(c, c * vec3(.42, .30, .46), e * .85);
          float n = 26.;
          c = floor(c * n + bayer(gl_FragCoord.xy) * .85 + .08) / n;
          gl_FragColor = vec4(mix(c, vec3(1.), flash), 1.);
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
  }

  resize(cssW: number, cssH: number): void {
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(1, Math.round((cssH * dpr) / this.rows));
    this.w = Math.ceil((cssW * dpr) / k);
    this.h = Math.ceil((cssH * dpr) / k);
    this.gl.setSize(this.w, this.h, false);
    this.rt.setSize(this.w, this.h);
    this.canvas.style.width = `${(this.w * k) / dpr}px`;
    this.canvas.style.height = `${(this.h * k) / dpr}px`;
    (this.mat.uniforms.px!.value as THREE.Vector2).set(1 / this.w, 1 / this.h);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, flash = 0): void {
    (this.mat.uniforms.nf!.value as THREE.Vector2).set(camera.near, camera.far);
    this.mat.uniforms.flash!.value = flash;
    this.gl.shadowMap.needsUpdate = this.frame++ % this.shadowEvery === 0;
    this.gl.setRenderTarget(this.rt);
    this.gl.render(scene, camera);
    this.gl.setRenderTarget(null);
    this.gl.render(this.quad, this.cam);
  }
}
