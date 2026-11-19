import type { MetricId, MetricResult } from '../biomechanics/types'
import type { LocalReport } from '../reports/localReports'

/**
 * 班级层面的诊断聚合与自动分组。
 *
 * 用途（2026-11-19 起）：导师意见要求 AI 面向一个班做「主要问题／次要问题」分层，
 * 输出分组训练方案交教师执行。本模块只做纯计算，不触碰 IndexedDB 与 React：
 *
 *   输入：一批受试者 + 各自的诊断报告
 *   输出：班级问题频次排名 + 按主问题聚类的训练分组
 *
 * 设计取舍：
 * - **只用每人最新的一份报告**。历史报告会稀释当前问题分布。
 * - **主问题 = 该生偏离最严重的待改进指标**（|value−target| / tolerance 最大），
 *   一个学生只进一个组，避免教师在同一节课里对他重复安排。
 * - **组数受 maxGroups 限制**：一节课 25–30 分钟，教师最多同时推进 4 个组。
 *   超出的组与人数过少的组并入「综合技术组」，而不是丢弃。
 * - **没有报告的学生显式列入 ungrouped**，不静默消失——教师需要知道谁还没测。
 */

export type ClassMember = {
  subjectId: string
  name?: string
  /** 该受试者的报告，顺序不限，内部按 createdAt 取最新 */
  reports: LocalReport[]
}

export type ProblemStat = {
  metricId: MetricId
  label: string
  /** 该项判为 needs-improvement 的人数 */
  needsImprovementCount: number
  /** 参与统计的人数（有可用报告的） */
  totalCount: number
  /** 占比，0–1 */
  ratio: number
}

export type GroupKind = 'problem' | 'consolidation'

export type GroupMember = {
  subjectId: string
  name?: string
}

export type TrainingGroup = {
  id: string
  kind: GroupKind
  /** 该组针对的指标；巩固组与综合组为空 */
  metricId?: MetricId
  label: string
  memberIds: string[]
  members: GroupMember[]
}

export type UngroupedMember = {
  subjectId: string
  name?: string
  reason: string
}

export type ClassGroupPlan = {
  classId: string
  totalSubjects: number
  /** 有可用报告、进入统计的人数 */
  analyzedSubjects: number
  /** 按待改进人数降序 */
  problems: ProblemStat[]
  groups: TrainingGroup[]
  ungrouped: UngroupedMember[]
}

export type BuildClassGroupOptions = {
  classId: string
  members: ClassMember[]
  /** 最多分几组，默认 4（一节课能推进的上限） */
  maxGroups?: number
  /** 组内最少人数，低于此值并入综合组，默认 3 */
  minGroupSize?: number
}

const DEFAULT_MAX_GROUPS = 4
const DEFAULT_MIN_GROUP_SIZE = 3
const CONSOLIDATION_LABEL = '巩固组（无明显待改进项）'
const MIXED_LABEL = '综合技术组'

function latestReport(reports: LocalReport[]): LocalReport | undefined {
  if (reports.length === 0) return undefined
  return [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

/** 偏离度：偏离目标值多少个容差单位。值缺失按 0 处理。 */
function deviation(metric: MetricResult): number {
  if (metric.value === undefined) return 0
  return Math.abs(metric.value - metric.target) / Math.max(metric.tolerance, 1)
}

export function buildClassGroupPlan(options: BuildClassGroupOptions): ClassGroupPlan {
  const maxGroups = Math.max(1, options.maxGroups ?? DEFAULT_MAX_GROUPS)
  const minGroupSize = Math.max(1, options.minGroupSize ?? DEFAULT_MIN_GROUP_SIZE)

  const analyzed: { member: GroupMember; metrics: MetricResult[] }[] = []
  const ungrouped: UngroupedMember[] = []

  for (const member of options.members) {
    const report = latestReport(member.reports)
    if (!report) {
      ungrouped.push({ subjectId: member.subjectId, name: member.name, reason: '尚无诊断报告' })
      continue
    }
    const usable = report.analysis.metrics.filter((item) => item.status !== 'unavailable')
    if (usable.length === 0) {
      ungrouped.push({ subjectId: member.subjectId, name: member.name, reason: '报告无可用指标' })
      continue
    }
    analyzed.push({ member: { subjectId: member.subjectId, name: member.name }, metrics: usable })
  }

  const totalCount = analyzed.length

  // ── 1. 班级问题频次 ─────────────────────────────────────────────
  const counts = new Map<MetricId, { label: string; count: number }>()
  for (const { metrics } of analyzed) {
    for (const metric of metrics) {
      if (metric.status !== 'needs-improvement') continue
      const entry = counts.get(metric.id)
      if (entry) entry.count += 1
      else counts.set(metric.id, { label: metric.label, count: 1 })
    }
  }

  const problems: ProblemStat[] = [...counts.entries()]
    .map(([metricId, entry]) => ({
      metricId,
      label: entry.label,
      needsImprovementCount: entry.count,
      totalCount,
      ratio: totalCount === 0 ? 0 : entry.count / totalCount,
    }))
    .sort((a, b) => b.needsImprovementCount - a.needsImprovementCount || a.metricId.localeCompare(b.metricId))

  // ── 2. 每名学生归到自己的主问题 ───────────────────────────────
  const byMetric = new Map<MetricId, { label: string; members: GroupMember[] }>()
  const consolidation: GroupMember[] = []

  for (const { member, metrics } of analyzed) {
    const worst = metrics
      .filter((metric) => metric.status === 'needs-improvement')
      .sort((a, b) => deviation(b) - deviation(a))[0]
    if (!worst) {
      consolidation.push(member)
      continue
    }
    const entry = byMetric.get(worst.id)
    if (entry) entry.members.push(member)
    else byMetric.set(worst.id, { label: worst.label, members: [member] })
  }

  // ── 3. 控制组数：人数过少或超出上限的组并入综合组 ─────────────
  const ordered = [...byMetric.entries()].sort((a, b) => b[1].members.length - a[1].members.length)

  const keep: [MetricId, { label: string; members: GroupMember[] }][] = []
  const mixedMembers: GroupMember[] = []
  // 非巩固组可用的名额：留一个位置给巩固组（若存在）
  const slotsForProblemGroups = consolidation.length > 0 ? Math.max(1, maxGroups - 1) : maxGroups

  ordered.forEach((entry) => {
    const [, value] = entry
    const overLimit = keep.length >= slotsForProblemGroups
    if (overLimit || value.members.length < minGroupSize) mixedMembers.push(...value.members)
    else keep.push(entry)
  })

  const groups: TrainingGroup[] = keep.map(([metricId, value], index) => ({
    id: `group-${index + 1}`,
    kind: 'problem',
    metricId,
    label: `${value.label}专项组`,
    memberIds: value.members.map((item) => item.subjectId),
    members: value.members,
  }))

  if (mixedMembers.length > 0) {
    groups.push({
      id: `group-${groups.length + 1}`,
      kind: 'problem',
      label: MIXED_LABEL,
      memberIds: mixedMembers.map((item) => item.subjectId),
      members: mixedMembers,
    })
  }

  if (consolidation.length > 0) {
    groups.push({
      id: `group-${groups.length + 1}`,
      kind: 'consolidation',
      label: CONSOLIDATION_LABEL,
      memberIds: consolidation.map((item) => item.subjectId),
      members: consolidation,
    })
  }

  return {
    classId: options.classId,
    totalSubjects: options.members.length,
    analyzedSubjects: totalCount,
    problems,
    groups,
    ungrouped,
  }
}
