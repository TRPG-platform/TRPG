import {
  GUN_INTERVAL_MS,
  MAX_TERMITES,
  createCracks,
  pathPoints,
  shotsDue,
  stepTermite,
  type Point,
  type Termite,
  type WeaponId,
} from './attackRules';
import type { AttackSound } from './attackSound';

// 「攻擊網站」的畫面（只在測試網站分支）。蓋在網頁上的兩層透明畫布：
// - damage：留在畫面上的破壞（裂痕、彈孔、焦痕……）
// - effects：每一格重畫的東西（火焰、碎片、白蟻、手上的武器）
// 完全沒有改到底下的網頁，關掉就恢復。

/** 每種武器圖案的「打擊點」（圖案是 96×96），對準滑鼠位置 */
const WEAPON_ANCHORS: Record<WeaponId, Point> = {
  hammer: { x: 14, y: 48 },
  gun: { x: 0, y: 4 },
  flame: { x: 12, y: 24 },
  saw: { x: 12, y: 27 },
  termite: { x: 40, y: 0 },
  takoyaki: { x: 48, y: 48 },
};
const WEAPON_SIZE = 96;
const HAMMER_SWING_MS = 130;
const THROW_MS = 380;

interface Particle extends Point {
  kind: 'shard' | 'flame' | 'spark' | 'smoke' | 'casing' | 'drip';
  vx: number;
  vy: number;
  size: number;
  spin: number;
  age: number;
  life: number;
}

interface Thrown extends Point {
  fromX: number;
  fromY: number;
  age: number;
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

export class AttackEngine {
  private readonly damage: CanvasRenderingContext2D;
  private readonly effects: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private weapon: WeaponId = 'hammer';
  private pointer: Point & { isShown: boolean; isDown: boolean } = {
    x: 0,
    y: 0,
    isShown: false,
    isDown: false,
  };
  private particles: Particle[] = [];
  private termites: Termite[] = [];
  private thrown: Thrown[] = [];
  private frame = 0;
  private last = 0;
  private clock = 0;
  private swingAt = -HAMMER_SWING_MS;
  private gunRest = 0;
  private flashAt = -100;
  private shakeAnimation: Animation | undefined;

  constructor(
    private readonly damageCanvas: HTMLCanvasElement,
    private readonly effectsCanvas: HTMLCanvasElement,
    private readonly images: Record<WeaponId, HTMLImageElement>,
    private readonly sound: AttackSound,
    /** 被打到時要晃的東西（整個網頁）；null 是減少動畫，不晃 */
    private readonly shakeTarget: HTMLElement | null,
  ) {
    this.damage = damageCanvas.getContext('2d')!;
    this.effects = effectsCanvas.getContext('2d')!;
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.shakeAnimation?.cancel();
    this.sound.stopLoops();
  }

  /** 視窗大小改變：畫布跟著改，已經有的破壞留著。 */
  resize(): void {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const old = document.createElement('canvas');
    old.width = this.damageCanvas.width;
    old.height = this.damageCanvas.height;
    old.getContext('2d')!.drawImage(this.damageCanvas, 0, 0);
    for (const canvas of [this.damageCanvas, this.effectsCanvas]) {
      canvas.width = Math.round(this.width * ratio);
      canvas.height = Math.round(this.height * ratio);
    }
    this.damage.drawImage(old, 0, 0);
    this.damage.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.effects.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  setWeapon(weapon: WeaponId): void {
    this.release();
    this.weapon = weapon;
  }

  clear(): void {
    this.damage.clearRect(0, 0, this.width, this.height);
    this.particles = [];
    this.termites = [];
    this.thrown = [];
  }

  press(point: Point): void {
    this.pointer = { ...point, isShown: true, isDown: true };
    if (this.weapon === 'hammer') this.hitHammer(point);
    else if (this.weapon === 'termite') this.releaseTermites(point);
    else if (this.weapon === 'takoyaki') this.throwTakoyaki(point);
    else if (this.weapon === 'gun')
      this.gunRest = GUN_INTERVAL_MS; // 按下去馬上射第一發
    else {
      this.sound.setLoop(this.weapon, true);
      if (this.weapon === 'saw') this.cut(point, { x: point.x + 0.5, y: point.y });
    }
  }

  move(point: Point): void {
    const from = { x: this.pointer.x, y: this.pointer.y };
    this.pointer = { ...this.pointer, ...point, isShown: true };
    if (!this.pointer.isDown) return;
    if (this.weapon === 'saw') this.cut(from, point);
    else if (this.weapon === 'flame')
      for (const spot of pathPoints(from, point, 14)) this.scorch(spot);
  }

  release(): void {
    this.pointer.isDown = false;
    this.sound.stopLoops();
  }

  /** 滑鼠移到工具列上，或手指離開畫面時，不畫手上的武器。 */
  hidePointer(): void {
    this.pointer.isShown = false;
  }

  // ---- 武器 ----

  private hitHammer({ x, y }: Point): void {
    this.swingAt = this.clock;
    this.sound.play('hammer');
    this.shake(9);
    this.killTermites({ x, y }, 46);
    const radius = between(95, 160);
    const { rays, rings } = createCracks(radius, Math.random);
    const g = this.damage;
    g.save();
    g.translate(x, y);
    const bruise = g.createRadialGradient(0, 0, 4, 0, 0, radius * 0.75);
    bruise.addColorStop(0, 'rgba(6, 4, 10, .72)');
    bruise.addColorStop(1, 'rgba(6, 4, 10, 0)');
    g.fillStyle = bruise;
    g.fillRect(-radius, -radius, radius * 2, radius * 2);
    // 裂痕之間的玻璃片：有的反光、有的掉了露出黑色
    rays.forEach((ray, i) => {
      const next = rays[(i + 1) % rays.length];
      for (let step = 0; step < 3; step++) {
        const roll = Math.random();
        if (roll > 0.62) continue;
        g.beginPath();
        g.moveTo(ray[step].x, ray[step].y);
        g.lineTo(ray[step + 1].x, ray[step + 1].y);
        g.lineTo(next[step + 1].x, next[step + 1].y);
        g.lineTo(next[step].x, next[step].y);
        g.closePath();
        g.fillStyle =
          roll < 0.24 - step * 0.09
            ? 'rgba(5, 3, 9, .85)'
            : `rgba(255, 255, 255, ${between(0.03, 0.15)})`;
        g.fill();
      }
    });
    const drawLines = (offset: number, color: string, thickness: number) => {
      g.strokeStyle = color;
      g.lineJoin = 'round';
      for (const ray of rays) {
        // 一段一段畫，越外面越細
        for (let step = 1; step < ray.length; step++) {
          g.lineWidth = thickness * (1.25 - step * 0.2);
          g.beginPath();
          g.moveTo(ray[step - 1].x + offset, ray[step - 1].y + offset);
          g.lineTo(ray[step].x + offset, ray[step].y + offset);
          g.stroke();
        }
      }
      g.lineWidth = thickness * 0.7;
      for (const [from, to] of rings) {
        g.beginPath();
        g.moveTo(from.x + offset, from.y + offset);
        g.lineTo(to.x + offset, to.y + offset);
        g.stroke();
      }
    };
    drawLines(1.2, 'rgba(0, 0, 0, .75)', 2.6);
    drawLines(0, 'rgba(236, 243, 255, .85)', 1.3);
    // 正中間敲破的洞
    g.beginPath();
    rays.forEach((ray, i) => {
      const scale = between(0.75, 1.35);
      if (i === 0) g.moveTo(ray[0].x * scale, ray[0].y * scale);
      else g.lineTo(ray[0].x * scale, ray[0].y * scale);
    });
    g.closePath();
    g.fillStyle = 'rgb(4, 3, 7)';
    g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, .7)';
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
    for (let i = 0; i < 18; i++)
      this.addParticle('shard', { x, y }, 340, between(4, 13), between(700, 1200));
  }

  private shoot(): void {
    const x = this.pointer.x + between(-15, 15);
    const y = this.pointer.y + between(-15, 15);
    this.flashAt = this.clock;
    this.sound.play('gun');
    this.shake(3);
    this.killTermites({ x, y }, 20);
    const g = this.damage;
    const radius = between(4.5, 7);
    g.save();
    g.translate(x, y);
    const smudge = g.createRadialGradient(0, 0, radius * 0.6, 0, 0, radius * 3.4);
    smudge.addColorStop(0, 'rgba(8, 6, 11, .7)');
    smudge.addColorStop(1, 'rgba(8, 6, 11, 0)');
    g.fillStyle = smudge;
    g.beginPath();
    g.arc(0, 0, radius * 3.4, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 0.9;
    g.strokeStyle = 'rgba(232, 240, 255, .7)';
    for (let i = 0, count = 4 + Math.floor(Math.random() * 4); i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const reach = radius * between(1.8, 4.2);
      g.beginPath();
      g.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      g.lineTo(Math.cos(angle + 0.12) * reach, Math.sin(angle + 0.12) * reach);
      g.stroke();
    }
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const reach = radius * between(1.15, 1.6);
      g.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    g.closePath();
    g.fillStyle = 'rgba(205, 212, 226, .8)';
    g.fill();
    g.beginPath();
    g.arc(0, 0, radius, 0, Math.PI * 2);
    g.fillStyle = 'rgb(3, 2, 5)';
    g.fill();
    g.restore();
    for (let i = 0; i < 3; i++)
      this.addParticle('spark', { x, y }, 260, between(1, 2.2), between(140, 280));
    const casing = this.addParticle(
      'casing',
      { x: this.pointer.x + 66, y: this.pointer.y + 44 },
      60,
      7,
      900,
    );
    casing.vx = between(90, 210);
    casing.vy = between(-330, -210);
  }

  private scorch({ x, y }: Point): void {
    const g = this.damage;
    for (let i = 0; i < 2; i++) {
      const cx = x + between(-20, 20);
      const cy = y + between(-22, 14);
      const radius = between(18, 46);
      const burn = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
      burn.addColorStop(0, 'rgba(9, 5, 4, .2)');
      burn.addColorStop(0.55, 'rgba(20, 10, 6, .11)');
      burn.addColorStop(1, 'rgba(46, 22, 10, 0)');
      g.fillStyle = burn;
      g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    this.killTermites({ x, y }, 34);
  }

  private cut(from: Point, to: Point): void {
    const g = this.damage;
    const points = [from, ...pathPoints(from, to, 6)].map((point) => ({
      x: point.x + between(-1.6, 1.6),
      y: point.y + between(-1.6, 1.6),
    }));
    const trace = () => {
      g.beginPath();
      points.forEach((point, i) =>
        i === 0 ? g.moveTo(point.x, point.y) : g.lineTo(point.x, point.y),
      );
      g.stroke();
    };
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.globalCompositeOperation = 'destination-over'; // 毛邊畫在下面，不會蓋掉剛才鋸開的地方
    g.strokeStyle = 'rgba(224, 208, 186, .55)';
    g.lineWidth = 12;
    trace();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgb(4, 3, 6)';
    g.lineWidth = 7.5;
    trace();
    g.restore();
    this.killTermites(to, 26);
  }

  private releaseTermites({ x, y }: Point): void {
    this.sound.play('termite');
    for (let i = 0; i < 7 && this.termites.length < MAX_TERMITES; i++) {
      this.termites.push({
        x: x + between(-16, 16),
        y: y + between(-16, 16),
        angle: Math.random() * Math.PI * 2,
        speed: between(26, 58),
      });
    }
  }

  private killTermites({ x, y }: Point, radius: number): void {
    const g = this.damage;
    this.termites = this.termites.filter((bug) => {
      if (Math.hypot(bug.x - x, bug.y - y) > radius) return true;
      g.fillStyle = 'rgba(176, 142, 70, .75)';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(bug.x + between(-7, 7), bug.y + between(-7, 7), between(1, 3.6), 0, Math.PI * 2);
        g.fill();
      }
      return false;
    });
  }

  private throwTakoyaki({ x, y }: Point): void {
    this.sound.play('takoyaki');
    this.thrown.push({
      x,
      y,
      fromX: this.width / 2 + between(-160, 160),
      fromY: this.height + 110,
      age: 0,
    });
  }

  private splat({ x, y }: Point): void {
    this.sound.play('splat');
    this.shake(6);
    this.killTermites({ x, y }, 52);
    const g = this.damage;
    g.save();
    g.translate(x, y);
    // 醬汁：一大坨，加上往外噴的小滴
    g.fillStyle = 'rgba(74, 28, 12, .96)';
    g.beginPath();
    const bumps = 13;
    for (let i = 0; i <= bumps; i++) {
      const angle = (i / bumps) * Math.PI * 2;
      const reach = i % 2 ? between(54, 78) : between(34, 46);
      const control = angle - Math.PI / bumps;
      if (i === 0) g.moveTo(Math.cos(angle) * 40, Math.sin(angle) * 40);
      else
        g.quadraticCurveTo(
          Math.cos(control) * reach * 1.25,
          Math.sin(control) * reach * 1.25,
          Math.cos(angle) * 40,
          Math.sin(angle) * 40,
        );
    }
    g.fill();
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const reach = between(62, 128);
      g.beginPath();
      g.ellipse(
        Math.cos(angle) * reach,
        Math.sin(angle) * reach,
        between(3, 9),
        between(2, 5),
        angle,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.fillStyle = 'rgba(255, 190, 140, .2)';
    g.beginPath();
    g.ellipse(-16, -20, 17, 7, -0.6, 0, Math.PI * 2);
    g.fill();
    // 壓扁的章魚燒
    g.save();
    g.rotate(between(-0.5, 0.5));
    g.scale(1.2, 0.95);
    g.drawImage(this.images.takoyaki, -34, -34, 68, 68);
    g.restore();
    // 美乃滋、海苔粉、柴魚
    g.strokeStyle = 'rgba(255, 244, 214, .95)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < 9; i++) g.lineTo(-52 + i * 13, (i % 2 ? 1 : -1) * between(20, 42));
    g.stroke();
    for (let i = 0; i < 26; i++) {
      g.save();
      g.translate(between(-62, 62), between(-52, 52));
      g.rotate(Math.random() * Math.PI);
      const isSeaweed = i % 3 !== 0;
      g.fillStyle = isSeaweed ? 'rgba(74, 150, 60, .95)' : 'rgba(228, 170, 128, .85)';
      g.fillRect(0, 0, isSeaweed ? 5 : 15, isSeaweed ? 2.5 : 5);
      g.restore();
    }
    g.restore();
    // 往下流的醬汁
    for (let i = 0; i < 4; i++) {
      const drip = this.addParticle(
        'drip',
        { x: x + between(-42, 42), y: y + between(18, 34) },
        0,
        between(3, 6),
        between(1300, 2600),
      );
      drip.vy = between(22, 48);
      drip.vx = 0;
    }
  }

  // ---- 每一格 ----

  private addParticle(
    kind: Particle['kind'],
    { x, y }: Point,
    speed: number,
    size: number,
    life: number,
  ): Particle {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * between(0.3, 1);
    const particle: Particle = {
      kind,
      x,
      y,
      size,
      life,
      age: 0,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      spin: between(-9, 9),
    };
    this.particles.push(particle);
    return particle;
  }

  private shake(strength: number): void {
    if (!this.shakeTarget) return;
    const move = () =>
      `translate(${between(-strength, strength)}px, ${between(-strength, strength)}px)`;
    this.shakeAnimation?.cancel();
    this.shakeAnimation = this.shakeTarget.animate(
      [{ transform: move() }, { transform: move() }, { transform: 'none' }],
      { duration: 130 },
    );
  }

  private readonly tick = (now: number) => {
    const elapsed = Math.min(50, this.last ? now - this.last : 16); // 分頁切走再回來，不要一次補太多
    this.last = now;
    this.clock += elapsed;
    this.update(elapsed);
    this.draw();
    this.frame = requestAnimationFrame(this.tick);
  };

  private update(elapsed: number): void {
    const seconds = elapsed / 1000;
    const { pointer } = this;
    // 照時間算這一格要幾個，螢幕更新率高低看起來都一樣
    const due = (perSecond: number) => Math.floor(perSecond * seconds + Math.random());
    if (pointer.isDown && this.weapon === 'gun') {
      const { count, rest } = shotsDue(this.gunRest + elapsed, GUN_INTERVAL_MS);
      this.gunRest = rest;
      for (let i = 0; i < count; i++) this.shoot();
    }
    if (pointer.isDown && this.weapon === 'flame') {
      for (let i = due(60); i > 0; i--) this.scorch(pointer);
      for (let i = due(240); i > 0; i--) {
        const flame = this.addParticle(
          'flame',
          { x: pointer.x + between(-9, 9), y: pointer.y + between(-9, 9) },
          70,
          between(20, 44),
          between(320, 620),
        );
        flame.vy -= between(90, 210);
      }
      if (due(18) > 0)
        this.addParticle('smoke', pointer, 30, between(24, 42), between(900, 1500)).vy = between(
          -120,
          -70,
        );
    }
    if (pointer.isDown && this.weapon === 'saw') {
      for (let i = due(180); i > 0; i--) {
        const spark = this.addParticle('spark', pointer, 420, between(1, 2.4), between(160, 380));
        spark.vx += 150;
      }
    }
    this.particles = this.particles.filter((particle) => {
      particle.age += elapsed;
      if (particle.kind === 'shard' || particle.kind === 'casing' || particle.kind === 'spark')
        particle.vy += 1100 * seconds;
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      if (particle.kind === 'drip') this.stampDrip(particle);
      return particle.age < particle.life && particle.y < this.height + 60;
    });
    const bounds = { width: this.width, height: this.height };
    this.termites = this.termites.map((bug) => {
      const next = stepTermite(bug, seconds, bounds, Math.random);
      if (Math.random() < 14 * seconds) this.bite(next);
      return next;
    });
    this.thrown = this.thrown.filter((ball) => {
      ball.age += elapsed;
      if (ball.age < THROW_MS) return true;
      this.splat(ball);
      return false;
    });
  }

  private stampDrip(drip: Particle): void {
    this.damage.fillStyle = 'rgba(74, 28, 12, .96)';
    this.damage.beginPath();
    this.damage.arc(
      drip.x,
      drip.y,
      drip.size * (1 - (drip.age / drip.life) * 0.45),
      0,
      Math.PI * 2,
    );
    this.damage.fill();
  }

  private bite({ x, y }: Point): void {
    const g = this.damage;
    g.save();
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = 'rgba(214, 190, 150, .5)';
    g.beginPath();
    g.arc(x, y, between(5, 7.5), 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillStyle = 'rgb(6, 4, 8)';
    g.beginPath();
    g.arc(x + between(-2, 2), y + between(-2, 2), between(2.5, 5.5), 0, Math.PI * 2);
    g.fill();
  }

  private draw(): void {
    const g = this.effects;
    g.clearRect(0, 0, this.width, this.height);
    for (const bug of this.termites) this.drawTermite(bug);
    for (const particle of this.particles) this.drawParticle(particle);
    for (const ball of this.thrown) {
      // 從畫面下方丟出去：先大後小，像往畫面裡飛
      const t = ball.age / THROW_MS;
      const size = 190 - 122 * t;
      g.save();
      g.translate(
        ball.fromX + (ball.x - ball.fromX) * t,
        ball.fromY + (ball.y - ball.fromY) * t - Math.sin(t * Math.PI) * 90,
      );
      g.rotate(t * 7);
      g.drawImage(this.images.takoyaki, -size / 2, -size / 2, size, size);
      g.restore();
    }
    if (this.pointer.isShown) this.drawWeapon();
  }

  private drawTermite({ x, y, angle }: Termite): void {
    const g = this.effects;
    const wiggle = Math.sin(this.clock / 45 + x) * 1.6;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.strokeStyle = 'rgb(66, 38, 16)';
    g.lineWidth = 1;
    g.beginPath();
    for (const leg of [-4, 0, 4]) {
      g.moveTo(leg, 0);
      g.lineTo(leg + wiggle, -6);
      g.moveTo(leg, 0);
      g.lineTo(leg - wiggle, 6);
    }
    g.moveTo(8, 0);
    g.lineTo(13, -3 + wiggle * 0.5);
    g.moveTo(8, 0);
    g.lineTo(13, 3 + wiggle * 0.5);
    g.stroke();
    g.lineWidth = 0.8;
    g.fillStyle = 'rgb(232, 190, 128)';
    g.beginPath();
    g.ellipse(-4, 0, 6.5, 3.8, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgb(188, 118, 54)';
    g.beginPath();
    g.arc(5.5, 0, 3.4, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }

  private drawParticle(particle: Particle): void {
    const g = this.effects;
    const { kind, x, y, size, age, life } = particle;
    const left = 1 - age / life;
    if (kind === 'drip') return; // 直接畫在 damage 上
    g.save();
    g.translate(x, y);
    if (kind === 'flame' || kind === 'smoke') {
      const radius = kind === 'flame' ? size * (0.45 + left * 0.75) : size * (1.7 - left);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, radius);
      if (kind === 'flame') {
        g.globalCompositeOperation = 'lighter';
        glow.addColorStop(0, `rgba(255, 236, 160, ${left * 0.75})`);
        glow.addColorStop(0.35, `rgba(255, 150, 36, ${left * 0.6})`);
        glow.addColorStop(1, 'rgba(190, 30, 0, 0)');
      } else {
        glow.addColorStop(0, `rgba(48, 42, 46, ${left * 0.28})`);
        glow.addColorStop(1, 'rgba(48, 42, 46, 0)');
      }
      g.fillStyle = glow;
      g.fillRect(-radius, -radius, radius * 2, radius * 2);
    } else if (kind === 'spark') {
      g.strokeStyle = `rgba(255, 214, 120, ${left})`;
      g.lineWidth = size;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-particle.vx * 0.025, -particle.vy * 0.025);
      g.stroke();
    } else {
      g.rotate((age / 1000) * particle.spin);
      g.globalAlpha = Math.min(1, left * 3);
      if (kind === 'casing') {
        g.fillStyle = 'rgb(214, 164, 72)';
        g.fillRect(-size, -size / 3.5, size * 2, size / 1.75);
      } else {
        g.fillStyle = 'rgba(214, 226, 246, .6)';
        g.strokeStyle = 'rgba(255, 255, 255, .9)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(-size, size * 0.6);
        g.lineTo(size * 0.9, size * 0.35);
        g.lineTo(-size * 0.1, -size);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    g.restore();
  }

  private drawWeapon(): void {
    const g = this.effects;
    const { weapon, pointer } = this;
    const anchor = WEAPON_ANCHORS[weapon];
    g.save();
    g.translate(pointer.x, pointer.y);
    if (weapon === 'gun') this.drawCrosshair();
    if (weapon === 'hammer') {
      // 平常舉高，敲下去時轉回打擊點；繞著握把轉
      const swing = Math.min(1, (this.clock - this.swingAt) / HAMMER_SWING_MS);
      g.translate(70, 34);
      g.rotate(0.55 * swing);
      g.translate(-70, -34);
    } else if (pointer.isDown && weapon !== 'termite' && weapon !== 'takoyaki') {
      g.translate(between(-1.8, 1.8), between(-1.8, 1.8)); // 開火、運轉時抖動
    }
    if (weapon === 'takoyaki') g.scale(0.72, 0.72);
    g.shadowColor = 'rgba(0, 0, 0, .5)';
    g.shadowBlur = 8;
    g.shadowOffsetY = 4;
    g.drawImage(this.images[weapon], -anchor.x, -anchor.y, WEAPON_SIZE, WEAPON_SIZE);
    g.restore();
  }

  private drawCrosshair(): void {
    const g = this.effects;
    const isFlashing = this.clock - this.flashAt < 45;
    g.strokeStyle = 'rgba(0, 0, 0, .6)';
    for (const [width, color] of [
      [3.5, 'rgba(0, 0, 0, .55)'],
      [1.5, 'rgba(255, 255, 255, .95)'],
    ] as const) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.beginPath();
      g.arc(0, 0, 12, 0, Math.PI * 2);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        g.moveTo(dx * 7, dy * 7);
        g.lineTo(dx * 17, dy * 17);
      }
      g.stroke();
    }
    if (!isFlashing) return;
    const flash = g.createRadialGradient(17, 18, 0, 17, 18, 24);
    flash.addColorStop(0, 'rgba(255, 244, 190, .95)');
    flash.addColorStop(0.4, 'rgba(255, 176, 60, .6)');
    flash.addColorStop(1, 'rgba(255, 120, 0, 0)');
    g.fillStyle = flash;
    g.fillRect(-10, -10, 54, 56);
  }
}
