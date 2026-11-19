import type { MetricId } from '../biomechanics/types'

export const JUMP_RULE_VERSION = 'mvp-v0.1'

export type JumpRule = {
  id: MetricId
  label: string
  target: number
  range: [number, number]
  tolerance: number
  weight: number
  hint: string
  /**
   * 该阈值的证据来源。
   *
   * 留空 = 该领域尚无公认规范区间，阈值由技术原理与专家复核确定，
   * 论文中必须按「专家复核区间」表述，不得声称有文献标准值。
   *
   * 已填写的条目需能回溯到原文；只有综述转引的，必须标注 pending。
   */
  source?: string
}

export const JUMP_RULES: readonly JumpRule[] = [
  {
    id: 'pre-squat-knee',
    label: '预蹲膝角',
    target: 105,
    range: [90, 120],
    tolerance: 15,
    weight: 0.15,
    hint: '预蹲时保持稳定下沉，不要过深或过浅。',
  },
  {
    id: 'pre-push-shin',
    label: '预蹬地胫骨角',
    target: 18,
    range: [8, 30],
    tolerance: 12,
    weight: 0.3,
    hint: '预蹬地时让小腿保持自然前倾，膝盖沿脚尖方向推进，避免小腿过度后坐。',
  },
  {
    id: 'pre-push-hip',
    label: '预蹬地髋角',
    target: 50,
    range: [35, 75],
    tolerance: 20,
    weight: 0.2,
    hint: '预蹬地时髋部主动折叠并保持躯干控制，为伸髋发力留出空间。',
  },
  {
    id: 'takeoff-knee',
    label: '离地膝角',
    target: 168,
    range: [160, 176],
    tolerance: 8,
    weight: 0.25,
    hint: '离地前主动完成髋、膝、踝的连续伸展。',
  },
  {
    id: 'backward-arm',
    label: '后摆臂',
    target: -30,
    range: [-40, -20],
    tolerance: 10,
    weight: 0.1,
    hint: '预蹲时手臂向后摆出，为起跳蓄力。',
  },
  {
    id: 'forward-arm',
    label: '前摆臂',
    target: 95,
    range: [80, 110],
    tolerance: 15,
    weight: 0.1,
    hint: '起跳时快速向前上方摆臂，和蹬伸保持同步。',
  },
  {
    id: 'arm-swing-range',
    label: '摆臂总幅度',
    target: 130,
    range: [110, 150],
    tolerance: 20,
    weight: 0.1,
    hint: '让后摆到前摆形成完整、连贯的摆臂幅度。',
  },
  {
    id: 'landing-contact-knee',
    label: '落地接触膝角',
    target: 155,
    // 上限从 165 收紧到 160：文献报告初始接触膝屈曲 <20°（即膝角 >160°）
    // 与非接触性 ACL 损伤风险升高相关，超过此边界不应判为正常。
    range: [145, 160],
    tolerance: 10,
    weight: 0.1,
    hint: '落地时保持膝盖有弹性的屈曲，避免完全锁死。',
    source:
      'Stiff landings 系统评价（Int J Environ Res Public Health 2021;18(7):3826, PMID 33917488）转引：初始接触膝屈曲 ≤20° 与非接触性 ACL 损伤风险升高相关。' +
      '【pending】该数值为综述转引，原文尚未核对，投稿前须回溯原始研究。',
  },
  {
    id: 'landing-lowest-knee',
    label: '落地最低膝角',
    target: 112,
    range: [97, 127],
    tolerance: 15,
    weight: 0.1,
    hint: '落地后顺势屈膝吸收冲击，再逐步稳定身体。',
    source:
      '无直接文献阈值。依据：Limited hip and knee flexion during landing is associated with increased frontal plane knee motion' +
      '（Clin Biomech 2010, PMID 19913961）报告的髋膝屈曲不足与额状面膝外翻增加的关联。【待补】具体区间需由本研究基线分布确定。',
  },
  {
    id: 'landing-buffer',
    label: '落地缓冲幅度',
    target: 50,
    range: [40, 60],
    tolerance: 10,
    weight: 0.05,
    hint: '接触到最低点之间留出适度缓冲，不要僵硬落地。',
    source:
      '“stiff landing”（僵硬落地）概念及髋 ROM 与损伤风险的剂量关系见 Stiff landings 系统评价' +
      '（Int J Environ Res Public Health 2021;18(7):3826, PMID 33917488）。【待补】缓冲幅度的具体下限尚无公认值，需由本研究基线确定。',
  },
  {
    id: 'knee-asymmetry',
    label: '左右膝角差',
    target: 0,
    range: [0, 10],
    tolerance: 10,
    weight: 0.05,
    hint: '两侧膝角尽量接近；侧面遮挡严重时不作判断。',
  },
]
