import { describe, expect, it } from 'vitest'
import { EXERCISES } from './exerciseLibrary'
import { JUMP_RULES } from '../rules/jumpRules'

/**
 * 动作库定位约束（2026-11-19）。
 *
 * 背景：本课定位为「基于动作模式的矫正性练习课」，不是爆发力训练课。
 * 原库 11 个主体动作里 7 个是完整跳跃，8 周下来足以引起下肢爆发力增长，
 * 与「技术干预」的定位不符（见 干预实验设计方案 §〇之二）。
 *
 * 本测试把三条约束固定下来，防止以后回退。
 */
describe('动作库定位约束', () => {
  it('每个主体动作都标注了类型与冲击等级', () => {
    for (const exercise of EXERCISES) {
      expect(exercise.pattern, `${exercise.name} 缺少 pattern`).toBeDefined()
      expect(['technique', 'jump']).toContain(exercise.pattern)
      expect(['none', 'low', 'moderate']).toContain(exercise.impact)
    }
  })

  it('跳跃类动作不超过主体动作的三分之一', () => {
    const jumps = EXERCISES.filter((exercise) => exercise.pattern === 'jump')
    expect(jumps.length).toBeLessThanOrEqual(Math.floor(EXERCISES.length / 3))
  })

  it('11 项指标仍全部能找到对应动作', () => {
    for (const rule of JUMP_RULES) {
      const matched = EXERCISES.filter((exercise) => exercise.targets.includes(rule.id))
      expect(matched.length, `${rule.label} 没有对应动作`).toBeGreaterThan(0)
    }
  })

  it('动作要领不出现追求最大输出类的措辞', () => {
    const banned = ['最大化', '尽全力', '拼尽', '爆发式', '越快越好', '全力']
    for (const exercise of EXERCISES) {
      for (const word of banned) {
        expect(exercise.cue.includes(word), `${exercise.name} 的要领含「${word}」`).toBe(false)
      }
    }
  })
})
