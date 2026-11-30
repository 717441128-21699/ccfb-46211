import type { PlayerDef, ShuttlecockDef, TrickDef } from './types';

/**
 * 四种自编毽子：
 * 铜钱鸡毛毽是老胡同的原型，其余在重量、风阻、翻身速度上各有脾气。
 */
export const SHUTTLECOCKS: ShuttlecockDef[] = [
  {
    id: 'tongqian',
    name: '铜钱鸡毛毽',
    desc: '一叠老铜钱插公鸡毛，坠手、翻身快，新手练盘踢最稳。',
    mass: 0.032,
    drag: 0.0087,
    align: 7.5,
    featherSpan: 0.17,
    featherColor: 0xe8d8b0,
    baseColor: 0x8a5a2b,
  },
  {
    id: 'jiaopi',
    name: '胶皮彩翎毽',
    desc: '胶皮垫做底、塑料彩翎，风阻大、飘得慢，下落像挂了小降落伞。',
    mass: 0.024,
    drag: 0.0111,
    align: 6.0,
    featherSpan: 0.21,
    featherColor: 0xff7ab6,
    baseColor: 0xc0392b,
  },
  {
    id: 'baiyu',
    name: '白羽鹅毛毽',
    desc: '鹅毛四片、铅底小包，翻身极快，高手用来连花样。',
    mass: 0.028,
    drag: 0.0065,
    align: 10.0,
    featherSpan: 0.15,
    featherColor: 0xf5f2e8,
    baseColor: 0x4a4a55,
  },
  {
    id: 'quechao',
    name: '雀翎软毽',
    desc: '野雀软翎配薄铁片，轻飘、羽毛张得大，最容易被踢歪。',
    mass: 0.02,
    drag: 0.0078,
    align: 5.0,
    featherSpan: 0.25,
    featherColor: 0x7fb069,
    baseColor: 0x6d4c41,
  },
];

/** 四个自编踢毽人 */
export const PLAYERS: PlayerDef[] = [
  {
    id: 'laoli',
    name: '老李',
    title: '胡同老把式',
    desc: '脚步慢但下盘稳，够得远，很少失手，力度中规中矩。',
    speed: 1.7,
    reach: 1.05,
    power: 1.0,
    errorRate: 0.06,
    robeColor: 0x2f6b4f,
    pantsColor: 0x3a2c20,
  },
  {
    id: 'xiaoyan',
    name: '小燕',
    title: '校队快手',
    desc: '跑得最快，抢落点积极，但腿短够得近，偶尔冲过头。',
    speed: 2.7,
    reach: 0.82,
    power: 0.92,
    errorRate: 0.15,
    robeColor: 0xc0392b,
    pantsColor: 0x22304a,
  },
  {
    id: 'dage',
    name: '大个赵',
    title: '长腿磕踢王',
    desc: '膝盖顶得又高又猛，活动范围大，就是转身慢半拍。',
    speed: 1.9,
    reach: 1.2,
    power: 1.18,
    errorRate: 0.11,
    robeColor: 0xb7791f,
    pantsColor: 0x2c3e50,
  },
  {
    id: 'ayan',
    name: '阿雁',
    title: '公园花毽客',
    desc: '样样均衡的全能型，拐踢花样多，失误率低。',
    speed: 2.2,
    reach: 0.95,
    power: 1.05,
    errorRate: 0.08,
    robeColor: 0x6a4c93,
    pantsColor: 0x2f3e46,
  },
];

/** 十种自编花样与分值 */
export const TRICKS: TrickDef[] = [
  { id: 'pan', name: '盘踢', desc: '脚内侧上盘，基本功。', score: 1 },
  { id: 'ke', name: '磕踢', desc: '膝盖上顶，又高又稳。', score: 1 },
  { id: 'guai', name: '拐踢', desc: '脚外侧后拐，角度刁钻。', score: 2 },
  { id: 'guailian', name: '倒挂金钩', desc: '连续两次拐踢。', score: 4 },
  { id: 'panlian', name: '连环盘', desc: '连续三次盘踢不落地。', score: 3 },
  { id: 'sabian', name: '撒花', desc: '盘、磕、拐三种花样一轮内各来一次。', score: 6 },
  { id: 'guoshan', name: '过山门', desc: '毽子高度超过 3 米还能接住。', score: 5 },
  { id: 'tiebu', name: '贴步救', desc: '在够得着的边缘极限接住。', score: 4 },
  { id: 'manliu', name: '满十流', desc: '一轮踢满十脚不掉。', score: 8 },
  { id: 'baihe', name: '白鹤亮翅', desc: '一轮踢满二十脚不掉，全场叫好。', score: 15 },
];

export const TRICK_MAP: Record<string, TrickDef> = Object.fromEntries(
  TRICKS.map((t) => [t.id, t]),
);
