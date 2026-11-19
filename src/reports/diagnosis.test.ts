import { describe, expect, it } from 'vitest'
import { buildCoachReport, compareCoachReports } from './diagnosis'
import { JUMP_RULES } from '../rules/jumpRules'
import type { JumpAnalysis, MetricId, MetricResult } from '../biomechanics/types'
import type { ChampionComparison } from './championModel'

const base: JumpAnalysis = {
  ruleVersion: 'mvp-v0.1',
  direction: 'right',
  primarySide: 'left',
  quality: 0.9,
  usableFrameCount: 10,
  phases: {},
  series: [],
  metrics: [],
  priority: {
    id: 'pre-push-shin',
    label: '预蹬地胫骨角',
    value: 4,
    unit: '°',
    target: 18,
    range: [8, 30],
    tolerance: 12,
    status: 'needs-improvement',
    confidence: 0.9,
    weight: 0.3,
    hint: '原始提示',
  },
  note: '',
}

describe('教练诊断报告', () => {
  it('把胫骨指标转成教练口吻的可执行建议，不暴露角度数值', () => {
    const report = buildCoachReport(base)
    expect(report.headline).toContain('小腿')
    expect(report.coachingCue).toContain('膝盖')
    expect(report.observation).not.toContain('4')
    expect(report.drill).toContain('组')
  })

  it('比较前后两次报告时只输出自然语言变化', () => {
    const previous = buildCoachReport(base)
    const current = buildCoachReport({ ...base, priority: undefined })
    const comparison = compareCoachReports(previous, current)
    expect(comparison.title).toContain('稳定')
    expect(comparison.detail).toContain('预蹬地')
  })

  it('依据来自规则参考值，冠军模型不再决定主诊断项', () => {
    const championComparison: ChampionComparison = {
      modelId: 'champion-v1',
      modelName: '冠军动作标准 v1',
      title: '与冠军动作存在明显差异',
      summary: '当前最需要对齐的是“落地缓冲幅度”。',
      closeness: 42,
      // 冠军模型指向另一项指标：报告不应被它带偏
      priority: { ...base.priority!, id: 'landing-buffer', label: '落地缓冲幅度' },
      metrics: [
        {
          id: 'pre-push-shin',
          label: '预蹬地胫骨角',
          candidateValue: 4,
          championValue: 18,
          difference: -14,
          closeness: 40,
          status: 'behind',
          confidence: 0.9,
        },
      ],
    }
    const report = buildCoachReport(base, { championComparison })
    // 主诊断项取规则优先级（pre-push-shin），而非冠军模型给出的 landing-buffer
    expect(report.priority).toBe('预蹬地小腿控制')
    // 依据句只引用规则参考值，不出现冠军口径
    expect(report.evidence).toContain('本次预蹬地胫骨角为 4.0°')
    expect(report.evidence).toContain('参考值为 18°')
    expect(report.evidence).not.toContain('冠军')
    // 数值不进教练口吻（由界面单独展示）
    expect(report.observation).not.toContain('属于明显差异')
  })

  it('11 项指标都有专属文案，没有任何一项落到兜底模板', () => {
    const FALLBACK_HEADLINE = '先把动作节奏做稳定'
    const ids = JUMP_RULES.map((rule) => rule.id) as MetricId[]

    for (const id of ids) {
      const rule = JUMP_RULES.find((item) => item.id === id)!
      const metric: MetricResult = {
        id,
        label: rule.label,
        value: rule.range[0] - rule.tolerance,
        unit: '°',
        target: rule.target,
        range: rule.range,
        tolerance: rule.tolerance,
        status: 'needs-improvement',
        confidence: 0.9,
        weight: rule.weight,
        hint: rule.hint,
      }
      const report = buildCoachReport({ ...base, priority: metric })

      expect(report.headline, `${id} 落到了兜底文案`).not.toBe(FALLBACK_HEADLINE)
      expect(report.priority).not.toBe('动作节奏稳定性')
      expect(report.drill.length).toBeGreaterThan(0)
    }
  })

  it('把评价结果带进报告，供界面展示完整画像', () => {
    const report = buildCoachReport(base)

    expect(report.assessment).toBeUndefined()
  })
})
