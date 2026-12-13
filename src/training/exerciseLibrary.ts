import type { MetricId } from '../biomechanics/types'

/** 计次方式：次或秒（静态拉伸、原地激活类动作用秒）。 */
export type ExerciseUnit = 'reps' | 'seconds'

/** 动作类型：技术分解（慢速/定格/无冲击）与完整跳跃。 */
export type ExercisePattern = 'technique' | 'jump'

/** 力量与冲击刺激等级，用于把「本课练了多少力量」变成可审计的字段。 */
export type ExerciseImpact = 'none' | 'low' | 'moderate'

/** 单个训练动作：名称、针对指标、组数次数、组间休息、动作要领与强度标注。 */
export type Exercise = {
  id: string
  name: string
  /** 该动作主要改善的指标；热身与放松动作为空数组。 */
  targets: MetricId[]
  unit: ExerciseUnit
  sets: number
  reps: number
  restSeconds: number
  /** 单组预计耗时（秒，含归位与调整），仅用于估算整节课时长。 */
  setSeconds: number
  /** 技术分解还是完整跳跃。 */
  pattern: ExercisePattern
  /** 冲击/力量刺激等级；用于控制本课的力量混杂（见 干预实验设计方案 §〇之二）。 */
  impact: ExerciseImpact
  cue: string
}

/**
 * 主体动作库（2026-11-26 扩容至 20 个）：与 jumpRules.ts 的 11 项指标一一对应，
 * 动作名称与要领沿用 reports/diagnosis.ts 中已有的教练口径，保持一致。
 *
 * 参数定位（2026-09-17 已定，依据见《训练方案科学性依据》§4.1）：
 * 本课定位为「基于动作模式的矫正性练习课」，不是爆发力训练课——被试为普通大学生
 * 而非运动员，动作均为低负荷自重动作，目标是纠正技术环节而非最大化功率输出。
 * 据此组间休息取 60–90 秒（矫正/动作学习区间），而非爆发力训练文献建议的 3–7 分钟
 * （Şener 等, 2025, BMC Sports Sci Med Rehabil）。单次课主体触地量约 45–70 次，
 * 属 Davies 等（2015, Int J Sports Phys Ther）界定的低量区间。
 * 论文中描述本课时须写作「矫正性练习课」，不可写作「爆发力训练课」。
 *
 * TODO(教练复核)：组数、次数与组间休息仍为体育教学通行经验值，
 * 待按实际教学对象复核后固化，并同步到论文方法学描述。
 */
export const EXERCISES: readonly Exercise[] = [
  {
    id: 'pause-pre-squat',
    name: '停顿预蹲',
    targets: ['pre-squat-knee'],
    pattern: 'technique',
    impact: 'none',
    unit: 'reps',
    sets: 3,
    reps: 5,
    restSeconds: 90,
    setSeconds: 35,
    cue: '下蹲到自感稳定的深度后停住两秒，感受脚底受力与躯干角度，不起跳。',
  },
  {
    id: 'ankle-knee-drive',
    name: '慢速踝膝蹬伸',
    targets: ['pre-push-shin'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 90,
    setSeconds: 35,
    cue: '脚掌完整受力，膝盖沿脚尖方向向前送；用慢速走出蹬伸轨迹，不离开地面。',
  },
  {
    id: 'hip-hinge-squat-jump',
    name: '髋主导半蹲',
    targets: ['pre-push-hip'],
    pattern: 'technique',
    impact: 'none',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 90,
    setSeconds: 35,
    cue: '髋部向后坐但胸口保持控制，先找准髋部发力的位置，不要求速度。',
  },
  {
    id: 'continuous-vertical-jump',
    name: '连续纵跳',
    targets: ['takeoff-knee'],
    pattern: 'jump',
    impact: 'moderate',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 90,
    setSeconds: 35,
    cue: '每次离地前确认膝、髋伸展同步，落地安静、身体稳定。',
  },
  {
    id: 'arm-backswing',
    name: '摆臂蓄力',
    targets: ['backward-arm'],
    pattern: 'technique',
    impact: 'none',
    unit: 'reps',
    sets: 3,
    reps: 8,
    restSeconds: 60,
    setSeconds: 30,
    cue: '预蹲时手臂向后摆出并停住，感受为起跳蓄力的张力。',
  },
  {
    id: 'arm-forward-drive',
    name: '快速前摆',
    targets: ['forward-arm'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 8,
    restSeconds: 60,
    setSeconds: 30,
    cue: '原地练摆臂节奏：后摆放松、前摆果断，和蹬地的节拍对上即可，不要求跳起来。',
  },
  {
    id: 'full-arm-swing-jump',
    name: '完整摆臂循环',
    targets: ['arm-swing-range'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 8,
    restSeconds: 60,
    setSeconds: 32,
    cue: '后摆放松、前摆到位，把摆臂的完整幅度走出来；站姿完成即可。',
  },
  {
    id: 'landing-freeze',
    name: '落地定格',
    targets: ['landing-contact-knee'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 5,
    restSeconds: 75,
    setSeconds: 32,
    cue: '落地后保持 2 秒再起身，膝盖保持有弹性的屈曲，不要锁死。',
  },
  {
    id: 'landing-buffer-squat',
    name: '落地缓冲深蹲',
    targets: ['landing-lowest-knee'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 75,
    setSeconds: 34,
    cue: '脚掌落地后膝盖顺势弯曲吸收冲击，胸口保持稳定再站稳。',
  },
  {
    id: 'buffer-jump',
    name: '缓冲跳跃',
    targets: ['landing-buffer'],
    pattern: 'jump',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 75,
    setSeconds: 34,
    cue: '接触地面到最低点之间留出适度缓冲，避免僵硬落地。',
  },
  {
    id: 'single-leg-balance-squat',
    name: '单腿平衡蹲',
    targets: ['knee-asymmetry'],
    pattern: 'technique',
    impact: 'none',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 60,
    setSeconds: 40,
    cue: '左右腿分别完成，弱侧多留意膝盖方向，两侧次数保持一致。',
  },
  // ---- 2026-11-26 扩容：11 → 20（文献依据见项目根《动作池文献登记.md》） ----
  // 力量型动作一律以「技术分解形式」入库：只保留该动作的技术环节（落地定格、
  // 蹬伸轨迹、摆臂轨迹），去掉反弹与负荷，避免把矫正性练习课变成爆发力训练课
  // （与 exerciseLibrary.test.ts 的跳跃类约束、导师「剥离力量素质」意见一致）。
  {
    id: 'drop-jump-freeze',
    name: '跳深落地定格',
    targets: ['landing-contact-knee', 'landing-lowest-knee'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 5,
    restSeconds: 90,
    setSeconds: 35,
    cue: '从矮箱向前迈下，双脚同时落地后保持屈膝定格两秒，不做反弹起跳。',
  },
  {
    id: 'box-jump-freeze',
    name: '跳箱落地定格',
    targets: ['takeoff-knee'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 5,
    restSeconds: 90,
    setSeconds: 35,
    cue: '从半蹲姿势蹬伸踏上矮箱，落地后定格观察髋膝踝是否连续伸展，不追求高度。',
  },
  {
    id: 'squat-jump-drill',
    name: '蹲跳分解',
    targets: ['pre-push-hip', 'takeoff-knee'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 90,
    setSeconds: 35,
    cue: '徒手完成半蹲到蹬伸的分段轨迹，先慢速走对路线，再逐步加快，不加负荷。',
  },
  {
    id: 'ankle-bounce',
    name: '踝关节弹跳',
    targets: ['pre-push-shin'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 10,
    restSeconds: 60,
    setSeconds: 30,
    cue: '原地小幅弹跳，踝关节快速发力与缓冲，膝部保持微屈，幅度不求大。',
  },
  {
    id: 'bounding-drill',
    name: '跨步跳分解',
    targets: ['takeoff-knee'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 75,
    setSeconds: 35,
    cue: '原地分解跨步跳的摆臂与蹬伸配合，先走步节奏找准顺序，不追求远度。',
  },
  {
    id: 'single-leg-landing-freeze',
    name: '单腿落地定格',
    targets: ['knee-asymmetry'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 5,
    restSeconds: 60,
    setSeconds: 35,
    cue: '单腿落地后保持两秒，膝盖对准脚尖，两侧次数保持一致。',
  },
  {
    id: 'full-slj-rehearsal',
    name: '立定跳远完整试跳',
    targets: ['pre-squat-knee', 'takeoff-knee', 'landing-buffer'],
    pattern: 'jump',
    impact: 'moderate',
    unit: 'reps',
    sets: 2,
    reps: 4,
    restSeconds: 120,
    setSeconds: 40,
    cue: '按完整技术链完成试跳，把预蹲、蹬伸、摆臂与落地串起来，不追求远度。',
  },
  {
    id: 'band-arm-swing',
    name: '弹力带摆臂',
    targets: ['backward-arm', 'forward-arm'],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 8,
    restSeconds: 60,
    setSeconds: 32,
    cue: '弹力带提供轻阻力，练后摆与前摆的完整轨迹，阻力以动作不变形为准。',
  },
  {
    id: 'trunk-control-drill',
    name: '躯干前倾控制',
    targets: ['pre-push-hip'],
    pattern: 'technique',
    impact: 'none',
    unit: 'reps',
    sets: 3,
    reps: 6,
    restSeconds: 60,
    setSeconds: 32,
    cue: '在预蹲与蹬伸中保持躯干角度稳定，可用镜子或同伴观察是否前后晃动。',
  },
]

/** 通用动态热身：不针对具体指标，用于把身体带进训练状态。 */
export const WARMUP_EXERCISES: readonly Exercise[] = [
  {
    id: 'warmup-march',
    name: '原地摆臂小步跑',
    targets: [],
    pattern: 'technique',
    impact: 'low',
    unit: 'seconds',
    sets: 2,
    reps: 90,
    restSeconds: 30,
    setSeconds: 90,
    cue: '小幅快频，手臂自然前后摆动，把心率逐步带起来。',
  },
  {
    id: 'warmup-lunge-walk',
    name: '动态弓步走',
    targets: [],
    pattern: 'technique',
    impact: 'low',
    unit: 'reps',
    sets: 3,
    reps: 8,
    restSeconds: 30,
    setSeconds: 40,
    cue: '每侧 8 次，前腿膝盖不超过脚尖，后腿髋部主动下沉。',
  },
  {
    id: 'warmup-arm-circle',
    name: '肩绕环与摆臂激活',
    targets: [],
    pattern: 'technique',
    impact: 'none',
    unit: 'seconds',
    sets: 2,
    reps: 40,
    restSeconds: 20,
    setSeconds: 40,
    cue: '由小到大绕环，再过渡到前后摆臂，幅度逐步打开。',
  },
]

/** 放松整理：静态拉伸，帮助训练后恢复。 */
export const COOLDOWN_EXERCISES: readonly Exercise[] = [
  {
    id: 'cooldown-quad',
    name: '股四头肌拉伸',
    targets: [],
    pattern: 'technique',
    impact: 'none',
    unit: 'seconds',
    sets: 2,
    reps: 30,
    restSeconds: 20,
    setSeconds: 30,
    cue: '每侧保持 30 秒，站稳后轻拉脚踝，不要憋气。',
  },
  {
    id: 'cooldown-hamstring',
    name: '腘绳肌拉伸',
    targets: [],
    pattern: 'technique',
    impact: 'none',
    unit: 'seconds',
    sets: 2,
    reps: 30,
    restSeconds: 20,
    setSeconds: 30,
    cue: '每侧保持 30 秒，膝盖微屈，感受大腿后侧舒展即可。',
  },
  {
    id: 'cooldown-calf-hip',
    name: '小腿与髋部拉伸',
    targets: [],
    pattern: 'technique',
    impact: 'none',
    unit: 'seconds',
    sets: 2,
    reps: 30,
    restSeconds: 20,
    setSeconds: 30,
    cue: '每侧保持 30 秒，先放松小腿，再顺势打开髋部。',
  },
]

export function findExerciseForMetric(metricId: MetricId): Exercise | undefined {
  return EXERCISES.find((exercise) => exercise.targets.includes(metricId))
}
