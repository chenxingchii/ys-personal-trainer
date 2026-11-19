import { useEffect, useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import { listSubjects, type Subject } from '../storage/subjects'
import { listReportsBySubject } from '../storage/reports'
import { buildClassGroupPlan, type ClassMember, type TrainingGroup } from './classGroups'
import { generateTrainingPlan } from './planGenerator'
import './ClassGroupView.css'

/**
 * 班级视图：把一整个班的诊断结果聚合成分组训练方案，供教师直接执行。
 *
 * 对应实验设计 §4.1：G1 时段的教师依此页面的分组与方案组织训练。
 * 页面自己承担三件事：
 *   1. 按 `subject.group`（班级）聚合受试者
 *   2. 拉取每人最新报告，交给 `buildClassGroupPlan` 做纯计算
 *   3. 按组渲染训练重点（复用 `generateTrainingPlan`，与个体方案同一套引擎）
 */

type LoadedMember = ClassMember & { subject: Subject }

export function ClassGroupView() {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [members, setMembers] = useState<LoadedMember[]>([])
  const [classId, setClassId] = useState<string>('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    void (async () => {
      const list = await listSubjects()
      if (!alive) return
      setSubjects(list)
      const loaded = await Promise.all(
        list.map(async (subject) => ({
          subject,
          subjectId: subject.id,
          name: subject.name,
          reports: await listReportsBySubject(subject.id),
        })),
      )
      if (!alive) return
      setMembers(loaded)
      const classes = [...new Set(list.map((item) => item.group).filter(Boolean))]
      setClassId((current) => current || classes[0] || '')
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [])

  const classes = useMemo(
    () => [...new Set(subjects.map((item) => item.group).filter(Boolean))].sort(),
    [subjects],
  )

  const plan = useMemo(() => {
    if (!classId) return undefined
    const scoped = members.filter((item) => item.subject.group === classId)
    return buildClassGroupPlan({ classId, members: scoped })
  }, [classId, members])

  if (loading) {
    return (
      <section className="class-group">
        <p className="class-group__empty">正在读取班级名册…</p>
      </section>
    )
  }

  if (classes.length === 0) {
    return (
      <section className="class-group">
        <h2>
          <Users size={18} aria-hidden /> 班级分组
        </h2>
        <p className="class-group__empty">
          还没有受试者。先在教师面板里建立名册并填写「班级」，完成诊断后这里会自动出现分组。
        </p>
      </section>
    )
  }

  return (
    <section className="class-group">
      <header className="class-group__head">
        <h2>
          <Users size={18} aria-hidden /> 班级分组
        </h2>
        <label className="class-group__picker">
          班级
          <select value={classId} onChange={(event) => setClassId(event.target.value)}>
            {classes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </header>

      {plan ? (
        <>
          <div className="class-group__stats">
            <span>名册 {plan.totalSubjects} 人</span>
            <span>已有诊断 {plan.analyzedSubjects} 人</span>
            <span>分成 {plan.groups.length} 组</span>
          </div>

          {plan.ungrouped.length > 0 ? (
            <p className="class-group__warn">
              未进入分组：{plan.ungrouped.map((item) => `${item.subjectId}（${item.reason}）`).join('、')}
            </p>
          ) : null}

          <div className="class-group__problems">
            <h3>班级问题分布</h3>
            {plan.problems.length === 0 ? (
              <p className="class-group__empty">本班暂未发现待改进指标。</p>
            ) : (
              <ul>
                {plan.problems.map((item) => (
                  <li key={item.metricId}>
                    <span className="class-group__metric">{item.label}</span>
                    <span className="class-group__bar" aria-hidden>
                      <i style={{ width: `${Math.round(item.ratio * 100)}%` }} />
                    </span>
                    <span className="class-group__count">
                      {item.needsImprovementCount}/{item.totalCount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="class-group__groups">
            <h3>分组训练方案</h3>
            {plan.groups.map((group) => (
              <GroupCard key={group.id} group={group} members={members} classId={classId} />
            ))}
          </div>
        </>
      ) : null}
    </section>
  )
}

function GroupCard({
  group,
  members,
  classId,
}: {
  group: TrainingGroup
  members: LoadedMember[]
  classId: string
}) {
  // 用组内偏离最严重的那位成员的诊断生成该组方案——同一主问题的学生，训练重点一致。
  const analysis = useMemo(() => {
    for (const id of group.memberIds) {
      const member = members.find(
        (item) => item.subjectId === id && item.subject.group === classId,
      )
      if (!member) continue
      const latest = [...member.reports].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      )[0]
      if (latest) return latest.analysis
    }
    return undefined
  }, [group.memberIds, members, classId])

  const plan = useMemo(
    () => (group.kind === 'problem' ? generateTrainingPlan(analysis) : undefined),
    [analysis, group.kind],
  )

  return (
    <article className="class-group__card">
      <header>
        <strong>{group.label}</strong>
        <span>{group.memberIds.length} 人</span>
      </header>
      <p className="class-group__members">{group.memberIds.join('、')}</p>
      {plan ? (
        <>
          <p className="class-group__focus">训练重点：{plan.focusMetrics.join('、') || '巩固现有动作'}</p>
          <ul className="class-group__items">
            {plan.sections
              .find((section) => section.kind === 'main')
              ?.items.slice(0, 4)
              .map((item, index) => (
                <li key={`${group.id}-${index}`}>
                  {item.exercise.name} · {item.exercise.sets} 组 × {item.exercise.reps}
                  {item.exercise.unit === 'seconds' ? ' 秒' : ' 次'}
                </li>
              ))}
          </ul>
          <p className="class-group__meta">{plan.totalMinutes}</p>
        </>
      ) : (
        <p className="class-group__focus">按现有节奏保持，做完整动作的质量复现。</p>
      )}
    </article>
  )
}
