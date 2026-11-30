/** 全局类型定义：毽子、踢毽人、踢法、花样与计分 */

/** 三种踢法 */
export type KickStyle = 'pan' | 'guai' | 'ke';

/** 三维向量（z 为高度，单位米） */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 毽子种类参数 */
export interface ShuttlecockDef {
  id: string;
  name: string;
  desc: string;
  /** 质量 kg */
  mass: number;
  /** 二次风阻系数，越大减速越快、终端速度越低 */
  drag: number;
  /** 自动翻身强度（朝向速度方向的对齐速率） */
  align: number;
  /** 羽毛占比：越大踢到羽毛的判定区越大 */
  featherSpan: number;
  /** 外观：羽毛颜色 */
  featherColor: number;
  /** 外观：毽底颜色 */
  baseColor: number;
}

/** 踢毽人种类参数 */
export interface PlayerDef {
  id: string;
  name: string;
  title: string;
  desc: string;
  /** 移动速度 m/s */
  speed: number;
  /** 可够到的水平半径 m */
  reach: number;
  /** 踢毽力度修正 */
  power: number;
  /** AI 失误率（0~1），玩家角色该项只影响自动演示 */
  errorRate: number;
  /** 外观主色 */
  robeColor: number;
  /** 外观裤色 */
  pantsColor: number;
}

/** 花样定义 */
export interface TrickDef {
  id: string;
  name: string;
  desc: string;
  score: number;
}

/** 场上的踢毽人（玩家或电脑） */
export interface CirclePlayer {
  def: PlayerDef;
  isHuman: boolean;
  /** 围圈角位（弧度），人固定在正下方 π/2 */
  slot: number;
  /** 实际地面位置 */
  pos: { x: number; y: number };
  /** 正在做的踢法，用于动画 */
  animKick: KickStyle | null;
  animTime: number;
}

/** 每一轮结束的记录 */
export interface RoundRecord {
  /** 连续不落地脚数 */
  kicks: number;
  /** 本轮得分 */
  score: number;
  /** 没接住的人（null = 玩家自己漏了） */
  dropperName: string | null;
  /** 时间戳 */
  at: number;
}

/** 触发过的花样事件（花样记分页展示） */
export interface TrickEvent {
  trickId: string;
  name: string;
  score: number;
  kickIndex: number;
  playerName: string;
  at: number;
}
