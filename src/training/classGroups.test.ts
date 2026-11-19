import { describe, expect, it } from 'vitest'
import { buildClassGroupPlan } from './classGroups'
import type { LocalReport } from '../reports/localReports'
import type { JumpAnalysis, MetricId, MetricResult } from '../biomechanics/types'

function metric(
  id: MetricId,
  label: string,
  status: MetricResult['status'],
  value = 100,
): MetricResult {
  return {
    id,
    label,
    value,
    unit: '°',
    target: 100,
    range: [90, 110],
    tolerance: 10,
    status,
    confidence: 0.9,
    weight: 0.1,
    hint: '测试用提示',
  }
}

function makeReport(
  subjectId: string,
  createdAt: string,
  metrics: MetricResult[],
): LocalReport {
  const analysis: JumpAnalysis = {
    ruleVersion: 'mvp-v0.1',
    direction: 'right',
    primarySide: 'left',
    quality: 0.9,
    usableFrameCount: 20,
    phases: {},
    series: [],
    metrics,
    note: '',
  }
  return {
    id: `report-${subjectId}-${createdAt}`,
    subjectId,
    createdAt,
    videoName: 'test.mp4',
    videoSize: 1,
    analysis,
    coachReport: {
      hasPriority: false,
      headline: '测试',
      priority: '测试',
      observation: '测试',
      impact: '测试',
      coachingCue: '测试',
      drill: '测试',
      confidenceNote: '测试',
    },
  }
}

const GOOD = (): MetricResult[] => [
  metric('pre-squat-knee', '预蹲膝角', 'pass'),
  metric('landing-buffer', '落地缓冲幅度', 'pass'),
]

describe('班级分组', () => {
  it('没有受试者时返回空计划', () => {
    const plan = buildClassGroupPlan({ classId: '1班', members: [] })
    expect(plan.totalSubjects).toBe(0)
    expect(plan.groups).toHaveLength(0)
    expect(plan.problems).toHaveLength(0)
  })

  it('按每人最新报告统计待改进人数', () => {
    const plan = buildClassGroupPlan({
      classId: '1班',
      members: [
        { subjectId: 'S01', reports: [makeReport('S01', '2026-11-01', GOOD())] },
        {
          subjectId: 'S02',
          reports: [
            makeReport('S02', '2026-11-10', [
              metric('pre-squat-knee', '预蹲膝角', 'needs-improvement'),
              metric('landing-buffer', '落地缓冲幅度', 'pass'),
            ]),
          ],
        },
        {
          subjectId: 'S03',
          reports: [
            makeReport('S03', '2026-11-10', [
              metric('pre-squat-knee', '预蹲膝角', 'needs-improvement'),
              metric('landing-buffer', '落地缓冲幅度', 'needs-improvement'),
            ]),
          ],
        },
      ],
    })

    const squat = plan.problems.find((item) => item.metricId === 'pre-squat-knee')
    const buffer = plan.problems.find((item) => item.metricId === 'landing-buffer')
    expect(squat?.needsImprovementCount).toBe(2)
    expect(buffer?.needsImprovementCount).toBe(1)
    // 按人数降序，预蹲在前
    expect(plan.problems[0]?.metricId).toBe('pre-squat-knee')
  })

  it('只使用每人最新的一份报告，旧报告不参与统计', () => {
    const plan = buildClassGroupPlan({
      classId: '1班',
      members: [
        {
          subjectId: 'S01',
          reports: [
            makeReport('S01', '2026-11-01', [
              metric('pre-squat-knee', '预蹲膝角', 'needs-improvement'),
            ]),
            makeReport('S01', '2026-11-15', GOOD()),
          ],
        },
      ],
    })
    expect(plan.problems.find((item) => item.metricId === 'pre-squat-knee')).toBeUndefined()
    expect(plan.analyzedSubjects).toBe(1)
  })

  it('每名学生只归入一个组，且不重复不遗漏', () => {
    const members = Array.from({ length: 9 }, (_, index) => {
      const id = `S${String(index + 1).padStart(2, '0')}`
      const severe: MetricId = index % 2 === 0 ? 'pre-squat-knee' : 'landing-buffer'
      return {
        subjectId: id,
        reports: [
          makeReport(id, '2026-11-10', [
            metric(severe, severe, 'needs-improvement'),
            metric(
              index % 2 === 0 ? 'landing-buffer' : 'pre-squat-knee',
              'other',
              'pass',
            ),
          ]),
        ],
      }
    })

    const plan = buildClassGroupPlan({ classId: '1班', members })
    const assigned = plan.groups.flatMap((group) => group.memberIds)
    expect(assigned).toHaveLength(9)
    expect(new Set(assigned).size).toBe(9)
  })

  it('组数不超过上限，人数过少的组被合并', () => {
    const members = Array.from({ length: 20 }, (_, index) => {
      const id = `S${String(index + 1).padStart(2, '0')}`
      // 前 17 人集中在预蹲，3 人分散在其它指标
      const severe: MetricId =
        index < 17 ? 'pre-squat-knee' : index === 17 ? 'landing-buffer' : index === 18 ? 'knee-asymmetry' : 'takeoff-knee'
      return {
        subjectId: id,
        reports: [makeReport(id, '2026-11-10', [metric(severe, severe, 'needs-improvement')])],
      }
    })

    const plan = buildClassGroupPlan({ classId: '1班', members, maxGroups: 3 })
    expect(plan.groups.length).toBeLessThanOrEqual(3)
    // 全部 20 人仍被安排，没有丢人
    expect(plan.groups.flatMap((group) => group.memberIds)).toHaveLength(20)
  })

  it('没有待改进指标的学生进入巩固组，不计入问题组', () => {
    const plan = buildClassGroupPlan({
      classId: '1班',
      members: [
        { subjectId: 'S01', reports: [makeReport('S01', '2026-11-10', GOOD())] },
        {
          subjectId: 'S02',
          reports: [
            makeReport('S02', '2026-11-10', [
              metric('pre-squat-knee', '预蹲膝角', 'needs-improvement'),
            ]),
          ],
        },
      ],
    })
    const consolidation = plan.groups.find((group) => group.kind === 'consolidation')
    expect(consolidation?.memberIds).toEqual(['S01'])
  })

  it('没有可用报告的学生列在未分组里，不静默丢弃', () => {
    const plan = buildClassGroupPlan({
      classId: '1班',
      members: [
        { subjectId: 'S01', reports: [] },
        {
          subjectId: 'S02',
          reports: [
            makeReport('S02', '2026-11-10', [
              metric('pre-squat-knee', '预蹲膝角', 'needs-improvement'),
            ]),
          ],
        },
      ],
    })
    expect(plan.ungrouped.map((item) => item.subjectId)).toEqual(['S01'])
    expect(plan.ungrouped[0]?.reason).toBeTruthy()
  })
})
