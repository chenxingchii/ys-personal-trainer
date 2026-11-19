import { describe, expect, it } from 'vitest'
import { JUMP_RULES } from './jumpRules'

const rule = (id: string) => JUMP_RULES.find((item) => item.id === id)!

describe('落地阶段判定阈值', () => {
  it('落地接触膝角上限不超过 160°，与「屈曲 <20° 属风险区」对齐', () => {
    // 初始接触膝屈曲 <20° 等价于膝角 >160°，因此 160 是上界
    expect(rule('landing-contact-knee').range[1]).toBe(160)
  })

  it('原冠军视频的落地接触膝角（178.97°）落在判定区间之外', () => {
    const { range } = rule('landing-contact-knee')
    const championVideoValue = 178.97
    expect(championVideoValue).toBeGreaterThan(range[1])
  })

  it('落地三项都写明了证据来源，其余条目留空表示无公认规范值', () => {
    expect(rule('landing-contact-knee').source).toContain('PMID 33917488')
    expect(rule('landing-lowest-knee').source).toBeTruthy()
    expect(rule('landing-buffer').source).toBeTruthy()
    // 预蹲/蹬伸/摆臂尚无文献规范值，不得凭空编造出处
    expect(rule('pre-squat-knee').source).toBeUndefined()
    expect(rule('pre-push-hip').source).toBeUndefined()
    expect(rule('arm-swing-range').source).toBeUndefined()
  })
})
