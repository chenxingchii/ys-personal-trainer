import {
  Activity,
  ArrowLeftRight,
  Camera,
  Check,
  ClipboardList,
  Dumbbell,
  Download,
  FileVideo,
  FileText,
  FolderOpen,
  History,
  LoaderCircle,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Square,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { useVideoSelection } from './capture/useVideoSelection'
import { formatBytes, formatDuration } from './capture/video'
import { checkAnalysisQuality, checkVideoMetadata, type VideoQualityResult } from './capture/quality'
import { PoseOverlay } from './pose/PoseOverlay'
import type { PoseEngineState } from './pose/types'
import type { JumpAnalysis } from './biomechanics/types'
import { usePoseLandmarker } from './pose/usePoseLandmarker'
import { analyzeJump } from './biomechanics/jumpAnalysis'
import {
  buildCoachReport,
  compareCoachReports,
  type CoachReport,
  type ComparisonReport,
} from './reports/diagnosis'
import { buildAssessment } from './reports/assessment'
import type { LocalReport } from './reports/localReports'
import { getActiveSubject, listSubjects, createSubject, setActiveSubjectId, type Subject } from './storage/subjects'
import { listReportsBySubject, saveReport, updateReport } from './storage/reports'
import { buildExportPayload, downloadExport } from './storage/exportData'
import { getAnonymousAthleteId } from './training/anonymousId'
import { TrainingView } from './training/TrainingView'
import { ClassGroupView } from './training/ClassGroupView'
import championModelData from './reports/champion-v1.json'
import {
  compareAnalysisToChampion,
  type ChampionComparison,
  type ChampionModel,
} from './reports/championModel'

const championModel = championModelData as unknown as ChampionModel

type VideoInputProps = {
  capture?: 'environment'
  icon: typeof Camera
  label: string
  tone: 'primary' | 'secondary'
  onSelect: (file: File | null) => void
}

type AppView = 'home' | 'diagnosis' | 'history' | 'training' | 'class' | 'movement'

const viewItems: Array<{ id: AppView; label: string; icon: typeof ClipboardList }> = [
  { id: 'diagnosis', label: '动作诊断', icon: ClipboardList },
  { id: 'history', label: '历史报告', icon: History },
  { id: 'training', label: '训练计划', icon: Dumbbell },
  { id: 'class', label: '班级分组', icon: Users },
  { id: 'movement', label: '动作切换', icon: ArrowLeftRight },
]

function VideoInput({ capture, icon: Icon, label, tone, onSelect }: VideoInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  const openPicker = () => {
    const input = inputRef.current
    if (!input) return
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker()
        return
      }
    } catch {
      // 某些 Android WebView 不允许 showPicker，继续使用 click 回退。
    }
    input.click()
  }

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onSelect(event.target.files?.[0] ?? null)
    event.target.value = ''
  }

  return (
    <>
      <button className={`video-input video-input--${tone}`} type="button" onClick={openPicker}>
        <Icon aria-hidden="true" size={21} strokeWidth={2.2} />
        <span>{label}</span>
      </button>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept="video/*"
        capture={capture}
        onChange={handleChange}
        tabIndex={-1}
      />
    </>
  )
}

function EmptyStage() {
  return (
    <div className="empty-stage" aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}side-jump-guide.svg`} alt="" />
      <div className="ground-line">
        <span>起跳区</span>
        <span>落地区</span>
      </div>
    </div>
  )
}

const loadingLabels = {
  wasm: '正在准备识别引擎',
  gpu: '正在启动 GPU 模型',
  cpu: '正在切换 CPU 模型',
} as const

function PoseStatus({ state }: { state: PoseEngineState }) {
  if (state.phase === 'loading') {
    return <span>{loadingLabels[state.loadingStage ?? 'wasm']}</span>
  }
  if (state.phase === 'analyzing') {
    if (state.analysis) {
      const progress = state.analysis.progress
      return (
        <span>
          正在分析整段视频 · 已处理 {state.analysis.processedFrames} 帧
          {state.analysis.totalFrames ? ` / ${state.analysis.totalFrames} 帧` : ''}
          {progress !== undefined ? ` · ${Math.round(progress * 100)}%` : ''}
        </span>
      )
    }
    return <span>正在识别当前画面</span>
  }
  if (state.analysis?.completed) {
    return <span>分析完成 · 有效姿态帧 {state.frames.length} 帧</span>
  }
  if (state.phase === 'success' && state.frame) {
    return (
      <span>
        已识别 {state.frame.landmarks.length} 个关键点 · {state.frame.delegate} ·{' '}
        {Math.round(state.frame.inferenceTimeMs)} ms
      </span>
    )
  }
  if (state.phase === 'no-pose') return <span>未识别到完整人体，请暂停到全身清晰可见的一帧</span>
  if (state.phase === 'error') return <span>{state.error}</span>
  if (state.phase === 'ready') return <span>模型已准备，暂停后可继续识别</span>
  return <span>暂停到身体完整可见的一帧</span>
}

function AnalysisReport({
  report,
  comparison,
  championComparison,
  championBackendState,
  degraded,
}: {
  report: CoachReport
  comparison?: ComparisonReport
  championComparison?: ChampionComparison
  championBackendState?: 'idle' | 'ok' | 'unavailable'
  degraded?: string[]
}) {
  return (
    <section className="analysis-report" aria-labelledby="analysis-report-title">
      <div className="report-heading">
        <div>
          <span className="report-kicker">02 · 训练建议</span>
          <h2 id="analysis-report-title">{report.headline}</h2>
        </div>
      </div>
      {degraded?.length ? (
        <p className="analysis-degraded-note">本次结果受限：{degraded.join('；')}</p>
      ) : null}
      {report.assessment ? (
        <div className="assessment-card" aria-label="动作评价">
          <div className="assessment-card__head">
            <div className="assessment-card__score">
              <strong>{report.assessment.totalScore ?? '—'}</strong>
              <span>分</span>
            </div>
            <div className="assessment-card__summary">
              <span className="assessment-card__level">{report.assessment.levelLabel}</span>
              <p>{report.assessment.headline}</p>
            </div>
          </div>
          <div className="assessment-phases">
            {report.assessment.phases.map((phase) => (
              <div className="assessment-phase" key={phase.phase}>
                <span>{phase.label}</span>
                <strong>{phase.score !== undefined ? phase.score : '—'}</strong>
                {phase.weakCount ? <small>{phase.weakCount} 项待改进</small> : null}
              </div>
            ))}
          </div>
          {report.assessment.causality.length ? (
            <ul className="assessment-causality">
              {report.assessment.causality.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {report.hasPriority ? (
        <div className="priority-report">
          <div className="priority-icon">
            <Activity aria-hidden="true" size={20} />
          </div>
          <div>
            <span>优先建议</span>
            <strong>{report.priority}</strong>
            <p>{report.observation}</p>
          </div>
        </div>
      ) : (
        <div className="priority-report priority-report--quiet">
          <div className="priority-icon">
            <Check aria-hidden="true" size={20} />
          </div>
          <div>
            <span>本次结果</span>
            <strong>{report.priority}</strong>
            <p>{report.observation}</p>
          </div>
        </div>
      )}
      <div className="report-sections">
        <div className="report-section">
          <span>教练观察</span>
          <p>{report.observation}</p>
        </div>
        <div className="report-section">
          <span>可能影响</span>
          <p>{report.impact}</p>
        </div>
        <div className="report-section report-section--cue">
          <span>下一次这样做</span>
          <p>{report.coachingCue}</p>
        </div>
        <div className="report-section">
          <span>建议练习</span>
          <p>{report.drill}</p>
        </div>
      </div>
      {report.evidence || report.trend ? (
        <div className="report-evidence">
          <span>本次判断依据</span>
          {report.evidence ? <p>{report.evidence}</p> : null}
          {report.trend ? <p>{report.trend}</p> : null}
        </div>
      ) : null}
      <p className="analysis-note">{report.confidenceNote}</p>
      {championComparison ? (
        <div className="champion-comparison" aria-label="冠军动作对比">
          <div className="champion-comparison__heading">
            <span>冠军标准 · {championComparison.modelId}</span>
            <strong>{championComparison.closeness}% 接近度</strong>
          </div>
          {championBackendState === 'unavailable' ? (
            <small className="champion-comparison__source">
              本地标准 · 与内置 {championComparison.modelId} 比对（当前访问地址未连接后端）
            </small>
          ) : null}
          <strong>{championComparison.title}</strong>
          <p>{championComparison.summary}</p>
        </div>
      ) : null}
      {comparison ? (
        <div className="comparison-report">
          <span>复测对比</span>
          <strong>{comparison.title}</strong>
          <p>{comparison.detail}</p>
          <p>{comparison.action}</p>
        </div>
      ) : null}
    </section>
  )
}

function LocalHistory({ reports }: { reports: LocalReport[] }) {
  if (!reports.length) return null
  return (
    <div className="local-history" aria-label="本机历史报告">
      <div>
        <strong>本机历史</strong>
        <span>仅保存在这台设备</span>
      </div>
      <div className="history-items">
        {reports.slice(0, 3).map((report) => (
          <div className="history-item" key={report.id}>
            <span>{new Date(report.createdAt).toLocaleDateString('zh-CN')}</span>
            <strong>{report.coachReport.priority}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

function SubjectBar({
  activeSubject,
  subjects,
  onSwitch,
  onCreate,
  onExport,
  exportHint,
}: {
  activeSubject: Subject | null
  subjects: Subject[]
  onSwitch: (subject: Subject) => void
  onCreate: (input: {
    id: string
    name?: string
    group: string
    experimentGroup?: 'G1' | 'G2' | 'G3'
  }) => void
  onExport: () => void
  exportHint: string | null
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [newId, setNewId] = useState('')
  const [newName, setNewName] = useState('')
  const [newGroup, setNewGroup] = useState('')
  const [newExpGroup, setNewExpGroup] = useState<'' | 'G1' | 'G2' | 'G3'>('')

  const keyword = query.trim().toLowerCase()
  const filtered = keyword
    ? subjects.filter(
        (subject) =>
          subject.id.toLowerCase().includes(keyword) || (subject.name ?? '').toLowerCase().includes(keyword),
      )
    : subjects

  const grouped = new Map<string, Subject[]>()
  for (const subject of filtered) {
    const list = grouped.get(subject.group) ?? []
    list.push(subject)
    grouped.set(subject.group, list)
  }

  const submit = () => {
    const id = newId.trim()
    if (!id) return
    onCreate({ id, name: newName.trim() || undefined, group: newGroup.trim() || '未分组', experimentGroup: newExpGroup || undefined })
    setNewId('')
    setNewName('')
    setNewGroup('')
    setNewExpGroup('')
    setOpen(false)
  }

  return (
    <div className="subject-bar">
      <button className="subject-bar__current" type="button" onClick={() => setOpen((value) => !value)}>
        <UserRound aria-hidden="true" size={16} />
        {activeSubject ? (
          <span>
            当前受试者 · <strong>{activeSubject.id}</strong>
            {activeSubject.name ? ` ${activeSubject.name}` : ''} · {activeSubject.group}
          </span>
        ) : (
          <span className="subject-bar__empty">未选择受试者 —— 点此新建或选择</span>
        )}
      </button>

      {open ? (
        <div className="subject-panel">
          <input
            className="subject-panel__search"
            placeholder="搜索编号或姓名"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="subject-panel__list">
            {[...grouped.entries()].map(([group, list]) => (
              <div className="subject-group" key={group}>
                <span>{group}</span>
                <div>
                  {list.map((subject) => (
                    <button
                      className={`subject-chip ${activeSubject?.id === subject.id ? 'subject-chip--active' : ''}`}
                      key={subject.id}
                      type="button"
                      onClick={() => {
                        onSwitch(subject)
                        setOpen(false)
                      }}
                    >
                      {subject.id}
                      {subject.name ? ` ${subject.name}` : ''}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {subjects.length === 0 ? (
              <p className="subject-panel__hint">还没有受试者，先在下面新建一个。</p>
            ) : null}
          </div>
          <div className="subject-panel__create">
            <input placeholder="编号（必填，如 S01）" value={newId} onChange={(e) => setNewId(e.target.value)} />
            <input placeholder="姓名（可选）" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <input placeholder="班级/组别（如 1班）" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} />
            <select
              value={newExpGroup}
              onChange={(e) => setNewExpGroup(e.target.value as '' | 'G1' | 'G2' | 'G3')}
            >
              <option value="">实验分组（可选）</option>
              <option value="G1">G1 软件组</option>
              <option value="G2">G2 教师组</option>
              <option value="G3">G3 参照组</option>
            </select>
            <button type="button" onClick={submit} disabled={!newId.trim()}>
              新建并切换
            </button>
          </div>
          <div className="subject-panel__export">
            <button type="button" onClick={onExport}>
              <Download aria-hidden="true" size={16} />
              <span>导出全部数据（JSON）</span>
            </button>
            {exportHint ? <span className="subject-panel__hint">{exportHint}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MainNavigation({
  activeView,
  onNavigate,
}: {
  activeView: AppView
  onNavigate: (view: AppView) => void
}) {
  return (
    <nav className="main-navigation" aria-label="主功能导航">
      {viewItems.map(({ id, label, icon: Icon }) => (
        <button
          className={`main-navigation__item ${activeView === id ? 'main-navigation__item--active' : ''}`}
          key={id}
          type="button"
          onClick={() => onNavigate(id)}
          aria-current={activeView === id ? 'page' : undefined}
        >
          <Icon aria-hidden="true" size={18} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}

function Dashboard({ reports, onNavigate }: { reports: LocalReport[]; onNavigate: (view: AppView) => void }) {
  return (
    <section className="dashboard" aria-labelledby="dashboard-title">
      <div className="dashboard-heading">
        <span className="dashboard-kicker">YS TRAINER / HOME</span>
        <h1 id="dashboard-title">今天，先把这一跳看清楚。</h1>
        <p>从一次侧面视频开始，找到最值得优先调整的动作。</p>
      </div>
      <div className="dashboard-grid">
        <button
          className="dashboard-card dashboard-card--primary"
          type="button"
          onClick={() => onNavigate('diagnosis')}
        >
          <ClipboardList aria-hidden="true" size={24} />
          <span className="dashboard-card__label">动作诊断</span>
          <strong>拍摄或选择视频</strong>
          <span>生成一份教练式动作报告</span>
        </button>
        <button className="dashboard-card" type="button" onClick={() => onNavigate('history')}>
          <History aria-hidden="true" size={24} />
          <span className="dashboard-card__label">历史报告</span>
          <strong>{reports.length ? `${reports.length} 份本机记录` : '还没有历史记录'}</strong>
          <span>查看之前上传的视频与报告</span>
        </button>
        <button className="dashboard-card" type="button" onClick={() => onNavigate('training')}>
          <Dumbbell aria-hidden="true" size={24} />
          <span className="dashboard-card__label">训练计划</span>
          <strong>{reports.length ? '生成本次训练方案' : '针对问题安排训练'}</strong>
          <span>{reports.length ? '把诊断结果安排成一节训练课' : '完成一次诊断后即可生成'}</span>
        </button>
        <button
          className="dashboard-card dashboard-card--disabled"
          type="button"
          onClick={() => onNavigate('movement')}
        >
          <ArrowLeftRight aria-hidden="true" size={24} />
          <span className="dashboard-card__label">动作切换</span>
          <strong>选择其他训练动作</strong>
          <span>即将开放 · 当前仅用于展示</span>
        </button>
      </div>
      <div className="dashboard-footnote">
        <span>当前支持</span>
        <strong>立定跳远 · 侧面固定机位</strong>
      </div>
    </section>
  )
}

function HistoryView({
  reports,
  selectedReport,
  onOpenReport,
  onCloseReport,
}: {
  reports: LocalReport[]
  selectedReport: LocalReport | null
  onOpenReport: (report: LocalReport) => void
  onCloseReport: () => void
}) {
  return (
    <section className="subpage" aria-labelledby="history-title">
      <div className="subpage-heading">
        <span className="dashboard-kicker">02 / HISTORY</span>
        <h1 id="history-title">历史报告</h1>
        <p>这里保存本机分析过的视频记录和对应的诊断报告。</p>
      </div>
      {selectedReport ? (
        <div className="history-detail">
          <button className="history-back" type="button" onClick={onCloseReport}>
            <ArrowLeftRight aria-hidden="true" size={16} />
            <span>返回历史列表</span>
          </button>
          <div className="history-detail__meta">
            <FileVideo aria-hidden="true" size={19} />
            <strong>{selectedReport.videoName}</strong>
            <span>{new Date(selectedReport.createdAt).toLocaleString('zh-CN')}</span>
          </div>
          <AnalysisReport
            report={selectedReport.coachReport}
            championComparison={selectedReport.championComparison}
          />
        </div>
      ) : null}
      {!selectedReport && reports.length ? (
        <div className="history-list">
          {reports.map((report) => (
            <article className="history-card" key={report.id}>
              <div className="history-card__icon">
                <FileVideo aria-hidden="true" size={22} />
              </div>
              <div className="history-card__body">
                <strong title={report.videoName}>{report.videoName}</strong>
                <span>
                  {new Date(report.createdAt).toLocaleString('zh-CN')} · {formatBytes(report.videoSize)}
                </span>
                <p>{report.coachReport.priority}</p>
              </div>
              <button className="history-card__action" type="button" onClick={() => onOpenReport(report)}>
                <FileText aria-hidden="true" size={17} />
                <span>查看报告</span>
              </button>
            </article>
          ))}
        </div>
      ) : !selectedReport ? (
        <div className="empty-subpage">
          <History aria-hidden="true" size={30} />
          <strong>还没有历史报告</strong>
          <span>完成第一次动作诊断后，报告会保存在这台设备上。</span>
        </div>
      ) : null}
    </section>
  )
}

function MovementPlaceholder() {
  return (
    <section className="subpage" aria-labelledby="placeholder-title">
      <div className="placeholder-panel">
        <span className="placeholder-icon">
          <ArrowLeftRight aria-hidden="true" size={30} />
        </span>
        <span className="dashboard-kicker">04 / MOVEMENT</span>
        <h1 id="placeholder-title">动作切换</h1>
        <p>这里会切换到深蹲、引体向上等其他动作。</p>
        <button className="placeholder-button" type="button" disabled>
          更多动作即将开放
        </button>
      </div>
    </section>
  )
}

function App() {
  const { clearVideo, error, metadata, selectVideo, selectedVideo } = useVideoSelection()
  const { analyzeFrame, analyzeVideo, clearResult, reset: resetPose, state: poseState } = usePoseLandmarker()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [activeSubject, setActiveSubject] = useState<Subject | null>(null)
  const [subjectReports, setSubjectReports] = useState<LocalReport[]>([])
  const savedReportVideoRef = useRef<string | null>(null)
  const [qualityCheck, setQualityCheck] = useState<VideoQualityResult | null>(null)
  const [isRetest, setIsRetest] = useState(false)
  const [backendChampionComparison, setBackendChampionComparison] = useState<ChampionComparison | null>(null)
  const [championBackendState, setChampionBackendState] = useState<'idle' | 'ok' | 'unavailable'>('idle')
  const [previousAnalysisForReport, setPreviousAnalysisForReport] = useState<JumpAnalysis | undefined>()
  const [trainingConsent, setTrainingConsent] = useState(false)
  const [trainingUploadStatus, setTrainingUploadStatus] = useState<
    'idle' | 'uploading' | 'saved' | 'unavailable'
  >('idle')
  const trainingUploadVideoRef = useRef<string | null>(null)
  const anonymousAthleteId = useMemo(() => getAnonymousAthleteId(), [])
  const comparisonBaseRef = useRef<CoachReport | null>(null)
  const [reportSnapshot, setReportSnapshot] = useState<{
    report: CoachReport
    comparison?: ComparisonReport
    championComparison?: ChampionComparison
  } | null>(null)
  const [showReport, setShowReport] = useState(false)
  const [activeView, setActiveView] = useState<AppView>('home')
  const [selectedHistoryReport, setSelectedHistoryReport] = useState<LocalReport | null>(null)

  useEffect(() => {
    void (async () => {
      setSubjects(await listSubjects())
      setActiveSubject(await getActiveSubject())
    })()
  }, [])

  useEffect(() => {
    const subjectId = activeSubject?.id
    if (!subjectId) {
      setSubjectReports([])
      return
    }
    let alive = true
    void listReportsBySubject(subjectId).then((reports) => {
      if (alive) setSubjectReports(reports)
    })
    return () => {
      alive = false
    }
  }, [activeSubject?.id])

  useEffect(() => resetPose(), [selectedVideo?.url, resetPose])
  useEffect(() => {
    savedReportVideoRef.current = null
  }, [selectedVideo?.url])
  useEffect(() => {
    setQualityCheck(
      metadata.value
        ? checkVideoMetadata({
            duration: metadata.value.duration,
            videoWidth: metadata.value.width,
            videoHeight: metadata.value.height,
          })
        : null,
    )
  }, [metadata.value])

  const handleAnalyzeFrame = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    video.pause()
    void analyzeFrame(video).catch(() => undefined)
  }, [analyzeFrame])

  const handleAnalyzeVideo = useCallback(() => {
    if (poseState.phase === 'analyzing') {
      resetPose()
      return
    }
    const video = videoRef.current
    if (!video) return
    void analyzeVideo(video).catch(() => undefined)
  }, [analyzeVideo, poseState.phase, resetPose])

  const handleVideoPositionChange = useCallback(() => {
    if (poseState.analysis && !poseState.analysis.completed) return
    if (poseState.phase === 'loading' || poseState.phase === 'analyzing') {
      resetPose()
    } else {
      clearResult()
    }
  }, [clearResult, poseState.analysis, poseState.phase, resetPose])

  const poseIsBusy = poseState.phase === 'loading' || poseState.phase === 'analyzing'
  const analysisProgress = poseState.analysis?.progress
  const jumpAnalysis = useMemo(
    () => (poseState.analysis?.completed ? analyzeJump(poseState.frames) : undefined),
    [poseState.analysis?.completed, poseState.frames],
  )
  const analysisQuality = useMemo(
    () => (jumpAnalysis ? checkAnalysisQuality(jumpAnalysis, metadata.value) : null),
    [jumpAnalysis, metadata.value],
  )
  const localChampionComparison = useMemo(
    () =>
      jumpAnalysis && (!analysisQuality || !analysisQuality.blocked)
        ? compareAnalysisToChampion(jumpAnalysis, championModel)
        : undefined,
    [analysisQuality, jumpAnalysis],
  )
  useEffect(() => {
    setBackendChampionComparison(null)
    setChampionBackendState('idle')
    if (!jumpAnalysis || analysisQuality?.blocked) return
    let active = true
    void fetch('/api/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jumpAnalysis),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('后台冠军比较暂不可用。')
        return (await response.json()) as ChampionComparison
      })
      .then((comparison) => {
        if (!active) return
        setBackendChampionComparison(comparison)
        setChampionBackendState('ok')
      })
      .catch(() => {
        if (active) setChampionBackendState('unavailable')
      })
    return () => {
      active = false
    }
  }, [analysisQuality, jumpAnalysis])
  const assessment = useMemo(() => (jumpAnalysis ? buildAssessment(jumpAnalysis) : undefined), [jumpAnalysis])
  const championComparison = backendChampionComparison ?? localChampionComparison
  const coachReport = useMemo(
    () =>
      jumpAnalysis && (!analysisQuality || !analysisQuality.blocked)
        ? buildCoachReport(jumpAnalysis, {
            championComparison,
            previousAnalysis: previousAnalysisForReport,
            assessment,
          })
        : undefined,
    [analysisQuality, assessment, championComparison, jumpAnalysis, previousAnalysisForReport],
  )
  const latestReport = subjectReports[0]
  const previousReport = comparisonBaseRef.current ?? latestReport?.coachReport
  const comparison = useMemo(
    () =>
      isRetest && previousReport && coachReport
        ? compareCoachReports(previousReport, coachReport)
        : undefined,
    [coachReport, isRetest, previousReport],
  )

  useEffect(() => {
    if (
      !selectedVideo ||
      !coachReport ||
      !jumpAnalysis ||
      !activeSubject ||
      savedReportVideoRef.current === selectedVideo.url
    )
      return
    const subjectId = activeSubject.id
    savedReportVideoRef.current = selectedVideo.url
    void saveReport({
      subjectId,
      videoName: selectedVideo.file.name,
      videoSize: selectedVideo.file.size,
      analysis: jumpAnalysis,
      coachReport,
      championComparison,
      qualityTier: analysisQuality?.passed ? 'verified' : 'degraded',
    }).then(() => listReportsBySubject(subjectId).then(setSubjectReports))
  }, [activeSubject, analysisQuality, championComparison, coachReport, jumpAnalysis, selectedVideo])

  useEffect(() => {
    if (!coachReport) return
    setReportSnapshot({ report: coachReport, comparison, championComparison })
    setShowReport(true)
  }, [championComparison, coachReport, comparison])

  useEffect(() => {
    trainingUploadVideoRef.current = null
    setTrainingUploadStatus('idle')
  }, [selectedVideo?.url])

  useEffect(() => {
    if (
      !trainingConsent ||
      !selectedVideo ||
      !jumpAnalysis ||
      !coachReport ||
      trainingUploadVideoRef.current === selectedVideo.url
    )
      return
    trainingUploadVideoRef.current = selectedVideo.url
    setTrainingUploadStatus('uploading')
    void fetch('/api/training-samples', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        consent: true,
        consentVersion: 'training-data-v1',
        athleteIdHash: anonymousAthleteId,
        analysis: jumpAnalysis,
        championComparison,
        metadata: metadata.value,
      }),
    })
      .then((response) => {
        if (!response.ok) throw new Error('后台训练数据采集尚未配置。')
        setTrainingUploadStatus('saved')
      })
      .catch(() => {
        trainingUploadVideoRef.current = null
        setTrainingUploadStatus('unavailable')
      })
  }, [
    anonymousAthleteId,
    championComparison,
    coachReport,
    jumpAnalysis,
    metadata.value,
    selectedVideo,
    trainingConsent,
  ])

  const qualityMessage =
    qualityCheck && !qualityCheck.passed
      ? qualityCheck.issues[0]
      : analysisQuality?.blocked
        ? analysisQuality.issues[0]
        : null
  const qualityAdvice =
    qualityCheck && !qualityCheck.passed
      ? qualityCheck.advice[0]
      : analysisQuality?.blocked
        ? analysisQuality.advice[0]
        : null

  const handleRetestSelect = useCallback(
    (file: File | null) => {
      comparisonBaseRef.current = coachReport ?? latestReport?.coachReport ?? null
      setPreviousAnalysisForReport(jumpAnalysis ?? latestReport?.analysis)
      setIsRetest(true)
      setShowReport(false)
      selectVideo(file)
    },
    [coachReport, jumpAnalysis, latestReport, selectVideo],
  )

  const handleReplaceVideo = useCallback(
    (file: File | null) => {
      setPreviousAnalysisForReport(latestReport?.analysis)
      setShowReport(false)
      selectVideo(file)
    },
    [latestReport, selectVideo],
  )

  const handleOpenHistoryReport = useCallback((report: LocalReport) => {
    setSelectedHistoryReport(report)
  }, [])

  const [exportHint, setExportHint] = useState<string | null>(null)
  const [scoreInput, setScoreInput] = useState('')
  const [timepointInput, setTimepointInput] = useState<'' | 'T0' | 'T1' | 'T2'>('')
  const [scoreHint, setScoreHint] = useState<string | null>(null)

  const handleExport = useCallback(() => {
    void (async () => {
      const payload = await buildExportPayload()
      downloadExport(payload)
      setExportHint(`已导出 ${payload.subjects.length} 名受试者 · ${payload.reports.length} 条记录`)
    })()
  }, [])

  useEffect(() => {
    setScoreInput(latestReport?.longJumpCm !== undefined ? String(latestReport.longJumpCm) : '')
    setTimepointInput(latestReport?.timepoint ?? '')
    setScoreHint(null)
  }, [latestReport?.id, latestReport?.longJumpCm, latestReport?.timepoint])

  const handleSaveScore = useCallback(() => {
    const target = latestReport
    if (!target) return
    const parsed = scoreInput.trim() === '' ? undefined : Number(scoreInput)
    if (parsed !== undefined && !Number.isFinite(parsed)) {
      setScoreHint('成绩需要填数字，单位为厘米。')
      return
    }
    void updateReport(target.id, {
      longJumpCm: parsed,
      timepoint: timepointInput || undefined,
    }).then(async () => {
      setSubjectReports(await listReportsBySubject(target.subjectId))
      setScoreHint('已保存')
    })
  }, [latestReport, scoreInput, timepointInput])

  const handleSwitchSubject = useCallback((subject: Subject) => {
    setActiveSubject(subject)
    setActiveSubjectId(subject.id)
    // 切换受试者时必须清掉所有与"上一个人"绑定的瞬态，否则复测基线与详情页会串人。
    setSelectedHistoryReport(null)
    setReportSnapshot(null)
    setShowReport(false)
    setPreviousAnalysisForReport(undefined)
    comparisonBaseRef.current = null
    savedReportVideoRef.current = null
  }, [])

  const handleCreateSubject = useCallback(
    (input: { id: string; name?: string; group: string }) => {
      void (async () => {
        const subject = await createSubject(input)
        setSubjects(await listSubjects())
        handleSwitchSubject(subject)
      })()
    },
    [handleSwitchSubject],
  )

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="brand"
          type="button"
          onClick={() => setActiveView('home')}
          aria-label="YS专属训练师首页"
        >
          <span className="brand-mark">YS</span>
          <span>专属训练师</span>
        </button>
        <div className="privacy-status">
          <ShieldCheck aria-hidden="true" size={17} />
          <span>本地处理</span>
        </div>
      </header>

      <SubjectBar
        activeSubject={activeSubject}
        subjects={subjects}
        onSwitch={handleSwitchSubject}
        onCreate={handleCreateSubject}
        onExport={handleExport}
        exportHint={exportHint}
      />

      <div className="navigation-wrap">
        <MainNavigation activeView={activeView} onNavigate={setActiveView} />
      </div>

      <main>
        {activeView === 'home' ? <Dashboard reports={subjectReports} onNavigate={setActiveView} /> : null}
        {activeView === 'history' ? (
          <HistoryView
            reports={subjectReports}
            selectedReport={selectedHistoryReport}
            onOpenReport={handleOpenHistoryReport}
            onCloseReport={() => setSelectedHistoryReport(null)}
          />
        ) : null}
        {activeView === 'training' ? (
          <TrainingView analysis={jumpAnalysis ?? latestReport?.analysis} subject={activeSubject} />
        ) : null}
        {activeView === 'class' ? <ClassGroupView /> : null}
        {activeView === 'movement' ? <MovementPlaceholder /> : null}
        {activeView === 'diagnosis' ? (
          <>
            <section className="capture-section" aria-labelledby="capture-title">
              <div className="capture-copy">
                <div className="step-label">
                  <span>01</span>
                  <span>准备视频</span>
                </div>
                <h1 id="capture-title">拍下这一跳，找到下一次的发力重点。</h1>
                <p className="lead">固定侧面机位，完整拍摄准备、起跳和落地。</p>

                {!selectedVideo ? (
                  <div className="capture-actions" aria-label="选择视频来源">
                    <VideoInput
                      capture="environment"
                      icon={Camera}
                      label="拍摄视频"
                      tone="primary"
                      onSelect={selectVideo}
                    />
                    <VideoInput
                      icon={FolderOpen}
                      label="选择已有视频"
                      tone="secondary"
                      onSelect={selectVideo}
                    />
                  </div>
                ) : (
                  <div className="ready-status" role="status">
                    <span className="ready-icon">
                      <Check aria-hidden="true" size={18} strokeWidth={3} />
                    </span>
                    <div>
                      <strong>视频已准备</strong>
                      <span>确认画面包含完整的准备、起跳和落地</span>
                    </div>
                  </div>
                )}

                {error ? (
                  <p className="error-message" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className={`video-stage ${selectedVideo ? 'video-stage--active' : ''}`}>
                <div className="stage-toolbar">
                  <span className="stage-state">
                    <span className="stage-dot" />
                    侧面固定机位
                  </span>
                  <span className="stage-format">单人 / 横屏</span>
                </div>

                {selectedVideo ? (
                  <>
                    <div className="video-frame">
                      <video
                        ref={videoRef}
                        key={selectedVideo.url}
                        src={selectedVideo.url}
                        controls
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={metadata.handleLoadedMetadata}
                        onError={metadata.handleVideoError}
                        onPlay={handleVideoPositionChange}
                        onSeeking={handleVideoPositionChange}
                      />
                      {!metadata.value ? <div className="video-loading">正在读取视频信息</div> : null}
                      {poseState.frame ? <PoseOverlay frame={poseState.frame} /> : null}
                      {poseState.phase === 'success' ? (
                        <div className="pose-detected-badge">骨架已锁定</div>
                      ) : null}
                    </div>
                    {metadata.value ? (
                      <div className={`pose-controls pose-controls--${poseState.phase}`}>
                        <div className="pose-state" role={poseState.phase === 'error' ? 'alert' : 'status'}>
                          <span className="pose-state-icon">
                            {poseIsBusy ? (
                              <LoaderCircle className="spinner" aria-hidden="true" size={18} />
                            ) : (
                              <ScanLine aria-hidden="true" size={18} />
                            )}
                          </span>
                          <div>
                            <strong>姿态识别</strong>
                            <PoseStatus state={poseState} />
                            {poseState.fallbackReason ? <small>{poseState.fallbackReason}</small> : null}
                            {poseState.analysis ? (
                              <div className="analysis-progress" aria-label="整段分析进度">
                                <span
                                  style={{
                                    width: `${analysisProgress === undefined ? 100 : Math.round(analysisProgress * 100)}%`,
                                  }}
                                />
                              </div>
                            ) : null}
                          </div>
                        </div>
                        <div className="analysis-actions">
                          <button
                            className="analyze-button"
                            type="button"
                            onClick={handleAnalyzeFrame}
                            disabled={poseIsBusy}
                          >
                            <ScanLine aria-hidden="true" size={19} />
                            <span>{poseState.phase === 'success' ? '重新识别当前帧' : '识别当前帧'}</span>
                          </button>
                          <button
                            className="analyze-button analyze-button--secondary"
                            type="button"
                            onClick={handleAnalyzeVideo}
                            disabled={
                              poseState.phase === 'loading' || Boolean(qualityCheck && !qualityCheck.passed)
                            }
                          >
                            {poseState.phase === 'analyzing' && poseState.analysis ? (
                              <Square aria-hidden="true" size={17} />
                            ) : (
                              <ScanLine aria-hidden="true" size={17} />
                            )}
                            <span>{poseState.phase === 'analyzing' ? '停止整段分析' : '分析整段视频'}</span>
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {qualityMessage ? (
                      <div className="quality-warning" role="alert">
                        <strong>暂时不能生成可靠诊断</strong>
                        <span>{qualityMessage}</span>
                        {qualityAdvice ? <span>{qualityAdvice}</span> : null}
                      </div>
                    ) : null}
                    {reportSnapshot ? (
                      <div className="training-consent">
                        <label>
                          <input
                            type="checkbox"
                            checked={trainingConsent}
                            onChange={(event) => setTrainingConsent(event.target.checked)}
                          />
                          <span>允许上传匿名动作特征，用于改进冠军比较模型</span>
                        </label>
                        <small>
                          只上传姿态关键点和动作指标，不上传原始视频。
                          {trainingUploadStatus === 'uploading' ? '正在保存…' : null}
                          {trainingUploadStatus === 'saved' ? '已保存。' : null}
                          {trainingUploadStatus === 'unavailable'
                            ? '当前访问地址不提供数据上传，本次记录只保存在本机。'
                            : null}
                        </small>
                      </div>
                    ) : null}
                    {reportSnapshot ? (
                      <button
                        className="report-toggle"
                        type="button"
                        onClick={() => setShowReport((visible) => !visible)}
                        aria-expanded={showReport}
                      >
                        <FileText aria-hidden="true" size={18} />
                        <span>{showReport ? '收起诊断报告' : '查看诊断报告'}</span>
                      </button>
                    ) : null}
                    {reportSnapshot && showReport ? (
                      <AnalysisReport
                        report={reportSnapshot.report}
                        comparison={reportSnapshot.comparison}
                        championComparison={reportSnapshot.championComparison}
                        championBackendState={championBackendState}
                        degraded={analysisQuality?.degraded}
                      />
                    ) : null}
                    {reportSnapshot && showReport ? <LocalHistory reports={subjectReports} /> : null}
                    {reportSnapshot && showReport && latestReport ? (
                      <div className="score-entry" aria-label="补录本次测试成绩">
                        <div className="score-entry__head">
                          <span>补录本次测试</span>
                          <small>成绩与时点会随报告一起导出，供统计分析使用</small>
                        </div>
                        <div className="score-entry__fields">
                          <label>
                            立定跳远
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.1"
                              min="0"
                              placeholder="cm"
                              value={scoreInput}
                              onChange={(event) => setScoreInput(event.target.value)}
                            />
                            cm
                          </label>
                          <label>
                            测试时点
                            <select
                              value={timepointInput}
                              onChange={(event) =>
                                setTimepointInput(event.target.value as '' | 'T0' | 'T1' | 'T2')
                              }
                            >
                              <option value="">未标注</option>
                              <option value="T0">T0 前测</option>
                              <option value="T1">T1 中测</option>
                              <option value="T2">T2 后测</option>
                            </select>
                          </label>
                          <button type="button" onClick={handleSaveScore}>
                            保存成绩
                          </button>
                        </div>
                        {scoreHint ? <p className="score-entry__hint">{scoreHint}</p> : null}
                      </div>
                    ) : null}
                    {reportSnapshot ? (
                      <div className="retest-prompt">
                        <div>
                          <strong>想看看训练有没有效果？</strong>
                          <span>再上传一次视频，系统会用同样的标准帮你做前后对比。</span>
                        </div>
                        <div className="retest-actions">
                          <VideoInput
                            capture="environment"
                            icon={Camera}
                            label="拍摄第二次视频"
                            tone="secondary"
                            onSelect={handleRetestSelect}
                          />
                          <VideoInput
                            icon={FolderOpen}
                            label="选择第二次视频"
                            tone="secondary"
                            onSelect={handleRetestSelect}
                          />
                        </div>
                      </div>
                    ) : null}
                    <div className="video-summary">
                      <div className="file-identity">
                        <FileVideo aria-hidden="true" size={21} />
                        <div>
                          <strong title={selectedVideo.file.name}>{selectedVideo.file.name}</strong>
                          <span>{formatBytes(selectedVideo.file.size)}</span>
                        </div>
                      </div>
                      {metadata.value ? (
                        <dl className="video-metadata">
                          <div>
                            <dt>时长</dt>
                            <dd>{formatDuration(metadata.value.duration)}</dd>
                          </div>
                          <div>
                            <dt>画面</dt>
                            <dd>
                              {metadata.value.width} × {metadata.value.height}
                            </dd>
                          </div>
                        </dl>
                      ) : null}
                      <div className="video-tools">
                        <VideoInput
                          icon={RotateCcw}
                          label="更换"
                          tone="secondary"
                          onSelect={handleReplaceVideo}
                        />
                        <button
                          className="icon-button"
                          type="button"
                          onClick={clearVideo}
                          title="移除视频"
                          aria-label="移除视频"
                        >
                          <Trash2 aria-hidden="true" size={20} />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <EmptyStage />
                )}
              </div>
            </section>

            <section className="shooting-checks" aria-labelledby="checks-title">
              <div className="checks-heading">
                <span>拍摄基线</span>
                <h2 id="checks-title">一次拍全，分析才有依据。</h2>
              </div>
              <ol>
                <li>
                  <span className="check-number">1</span>
                  <div>
                    <strong>机位固定</strong>
                    <span>镜头与跳跃方向垂直</span>
                  </div>
                </li>
                <li>
                  <span className="check-number">2</span>
                  <div>
                    <strong>全身入镜</strong>
                    <span>保留起跳与落地区域</span>
                  </div>
                </li>
                <li>
                  <span className="check-number">3</span>
                  <div>
                    <strong>动作完整</strong>
                    <span>从站稳开始，到落地稳定结束</span>
                  </div>
                </li>
              </ol>
            </section>
          </>
        ) : null}
      </main>

      <footer>
        <span>YS专属训练师</span>
        <span>当前阶段：动作指标分析</span>
      </footer>
    </div>
  )
}

export default App
