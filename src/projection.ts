/**
 * 2.5D 斜投影：地面 xy 平面压成椭圆，高度 z 竖直向上。
 * 世界单位为米，场地是半径 R 的圆，玩家在圆周上站一圈。
 */
export interface Camera {
  cx: number;
  cy: number;
  /** 地面 x 方向每米像素 */
  scale: number;
  /** 地面 y 方向压扁比例（远小近大的斜视角） */
  squash: number;
  /** 高度 z 每米像素 */
  zScale: number;
}

export interface Screen {
  x: number;
  y: number;
}

export function project(cam: Camera, x: number, y: number, z = 0): Screen {
  return {
    x: cam.cx + x * cam.scale,
    y: cam.cy + y * cam.scale * cam.squash - z * cam.zScale,
  };
}

export function makeCamera(width: number, height: number, fieldRadius: number): Camera {
  const scale = Math.min(width / (fieldRadius * 2.6), height / (fieldRadius * 3.4));
  return {
    cx: width / 2,
    cy: height * 0.62,
    scale,
    squash: 0.62,
    zScale: scale * 0.92,
  };
}

/** 圆周上的站位（slot 为极角，y 轴正方向朝下） */
export function slotPosition(slot: number, radius: number): { x: number; y: number } {
  return { x: Math.cos(slot) * radius, y: Math.sin(slot) * radius };
}

/** 相邻站位方向（传给下家的水平方向） */
export function dirBetween(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}
