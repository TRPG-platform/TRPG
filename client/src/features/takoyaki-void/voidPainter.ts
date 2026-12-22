// 把「顏色、透明度上下疊在一起」的影片畫成有透明度的畫面（只在測試網站分支）。
// 一般的 mp4 沒有透明度，用這個方式 Chrome、Edge、Firefox、Safari 都能播。
import { VIDEO_HEIGHT } from './voidRules';

const VERTEX = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
uniform sampler2D video;
uniform float panels;
varying vec2 uv;
void main() {
  // 由上到下第一格是顏色、第二格是透明度；交界各留一點，避免混在一起
  float y = clamp(uv.y, 0.002, 0.998);
  vec3 color = texture2D(video, vec2(uv.x, (y + panels - 1.0) / panels)).rgb;
  float alpha = clamp((texture2D(video, vec2(uv.x, (y + panels - 2.0) / panels)).r - 0.03) / 0.94, 0.0, 1.0);
  gl_FragColor = vec4(min(color, vec3(alpha)), alpha);
}`;

export interface VoidPainter {
  paint: (video: HTMLVideoElement) => void;
  clear: () => void;
}

/** 瀏覽器不支援 WebGL 時回傳 null，彩蛋就不出現。 */
export function createVoidPainter(canvas: HTMLCanvasElement): VoidPainter | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  const program = gl?.createProgram();
  if (!gl || !program) return null;

  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // 一個大三角形蓋滿整個畫面
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.clearColor(0, 0, 0, 0);
  const panels = gl.getUniformLocation(program, 'panels');

  return {
    paint(video) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.uniform1f(panels, Math.round(video.videoHeight / VIDEO_HEIGHT));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    clear() {
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
  };
}
