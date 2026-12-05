
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Directory, Filesystem } from '@capacitor/filesystem'

import {
  ApiError,
  checkHealth,
  getCurrentUser,
  getMistakeDetail,
  getMistakeProcessingStatus,
  logout,
  uploadMistake,
  type MistakeDetailResponse,
  type MistakeProcessingStatus,
  type UserResponse,
} from './lib/api'

import Login from './components/Login'
import MathText from './components/MathText'

const PHOTO_PATH = 'latest-photo.jpg'
const CAPTURE_ID_PATH = 'latest-photo-id.txt'
const SERVER_MISTAKE_ID_PATH = 'latest-server-mistake-id.txt'

type ProcessingViewState =
  | 'idle'
  | 'processing'
  | 'complete'
  | 'needs_information'
  | 'failed'
  | 'timeout'

type AnalysisData = Record<string, unknown>

function parseAnalysis(value: string | null): AnalysisData {
  if (!value) return {}

  try {
    const parsed: unknown = JSON.parse(value)

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as AnalysisData
    }
  } catch {
    // 后端返回内容不是 JSON 时，使用详情字段兜底
  }

  return {}
}

function getText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return ''
}

function App() {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('欢迎使用知序')

  const [isTakingPhoto, setIsTakingPhoto] = useState(false)
  const [isSelectingPhoto, setIsSelectingPhoto] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isCheckingApi, setIsCheckingApi] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isCheckingMistake, setIsCheckingMistake] = useState(false)

  const [captureId, setCaptureId] = useState<string | null>(null)
  const [uploadedMistakeId, setUploadedMistakeId] = useState<string | null>(null)

  const [user, setUser] = useState<UserResponse | null>(null)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [sessionMessage, setSessionMessage] = useState('')

  const [processingState, setProcessingState] =
    useState<ProcessingViewState>('idle')
  const [mistakeDetail, setMistakeDetail] =
    useState<MistakeDetailResponse | null>(null)
  const [processingError, setProcessingError] = useState<string | null>(null)

  // 恢复登录状态
  useEffect(() => {
    let active = true

    async function restoreSession() {
      try {
        const currentUser = await getCurrentUser()

        if (!active) return

        setUser(currentUser)
        setMessage(`欢迎回来，${currentUser.name}`)
        setSessionMessage('')
      } catch (error) {
        if (!active) return

        if (error instanceof ApiError && error.status === 401) {
          setSessionMessage('请登录知序账号')
        } else {
          setSessionMessage('暂时无法恢复登录状态，请检查后端连接后重新登录。')
        }

        setUser(null)
      } finally {
        if (active) setIsCheckingSession(false)
      }
    }

    restoreSession()

    return () => {
      active = false
    }
  }, [])

  // 恢复本地照片、UUID 和服务器错题 ID
  useEffect(() => {
    let active = true

    async function loadSavedData() {
      try {
        const photo = await Filesystem.readFile({
          path: PHOTO_PATH,
          directory: Directory.Data,
        })

        if (!active || typeof photo.data !== 'string') return

        setPhotoUrl(`data:image/jpeg;base64,${photo.data}`)

        try {
          const savedId = await Filesystem.readFile({
            path: CAPTURE_ID_PATH,
            directory: Directory.Data,
          })

          if (active && typeof savedId.data === 'string' && savedId.data) {
            setCaptureId(savedId.data)
          }
        } catch {
          // 旧照片可能没有 UUID
        }

        try {
          const serverId = await Filesystem.readFile({
            path: SERVER_MISTAKE_ID_PATH,
            directory: Directory.Data,
          })

          if (active && typeof serverId.data === 'string' && serverId.data) {
            setUploadedMistakeId(serverId.data)
          }
        } catch {
          // 尚未上传过的照片没有服务器记录 ID
        }

        if (active) setMessage('已恢复上次保存的照片')
      } catch (error) {
        console.log('暂时没有已保存的照片', error)

        if (active && !user) setMessage('欢迎使用知序')
      }
    }

    loadSavedData()

    return () => {
      active = false
    }
  }, [user])

  const handleLoginSuccess = (currentUser: UserResponse) => {
    setUser(currentUser)
    setSessionMessage('')
    setMessage(`登录成功，欢迎 ${currentUser.name}`)
  }

  // 保存新照片并更新本地记录
  const saveNewPhoto = async (base64String: string) => {
    if (!base64String) {
      throw new Error('没有获取到图片内容')
    }

    await Filesystem.writeFile({
      path: PHOTO_PATH,
      data: base64String,
      directory: Directory.Data,
    })

    const newCaptureId = crypto.randomUUID()

    await Filesystem.writeFile({
      path: CAPTURE_ID_PATH,
      data: newCaptureId,
      directory: Directory.Data,
    })

    try {
      await Filesystem.deleteFile({
        path: SERVER_MISTAKE_ID_PATH,
        directory: Directory.Data,
      })
    } catch {
      // 文件不存在时不影响保存
    }

    setCaptureId(newCaptureId)
    setUploadedMistakeId(null)
    setMistakeDetail(null)
    setProcessingState('idle')
    setProcessingError(null)
    setPhotoUrl(`data:image/jpeg;base64,${base64String}`)
  }

  const takePhoto = async () => {
    try {
      setIsTakingPhoto(true)
      setMessage('正在启动相机...')

      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: CameraSource.Camera,
      })

      if (!photo.base64String) {
        setMessage('没有获取到照片，请重试')
        return
      }

      await saveNewPhoto(photo.base64String)
      setMessage('拍照成功，照片已保存到本地！')
    } catch (error) {
      console.error('拍照或保存失败：', error)
      setMessage('拍照未完成，请检查相机权限或重试。')
    } finally {
      setIsTakingPhoto(false)
    }
  }

  const selectPhoto = async () => {
    try {
      setIsSelectingPhoto(true)
      setMessage('正在打开系统相册...')

      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Base64,
        source: CameraSource.Photos,
      })

      if (!photo.base64String) {
        setMessage('没有获取到图片内容，请重新选择')
        return
      }

      await saveNewPhoto(photo.base64String)
      setMessage('相册图片选择成功，已保存到本地！')
    } catch (error) {
      console.error('选择或保存图片失败：', error)

      const errorMessage =
        error instanceof Error ? error.message.toLowerCase() : ''

      if (
        errorMessage.includes('cancel') ||
        errorMessage.includes('cancelled') ||
        errorMessage.includes('canceled')
      ) {
        setMessage('已取消选择图片')
      } else {
        setMessage('选择图片失败，请检查相册权限或重试。')
      }
    } finally {
      setIsSelectingPhoto(false)
    }
  }

  // 查询处理状态，并在终态时获取详情
  const refreshMistakeResult = async (id: string) => {
    const statusResult = await getMistakeProcessingStatus(id)
    const status = statusResult.status as MistakeProcessingStatus

    if (status === 'complete') {
      const detail = await getMistakeDetail(id)
      setMistakeDetail(detail)
      setProcessingState('complete')
      setProcessingError(null)
      setMessage('AI 已完成处理，请核对题目和解答。')
      return status
    }

    if (status === 'needs_information') {
      const detail = await getMistakeDetail(id)
      setMistakeDetail(detail)
      setProcessingState('needs_information')
      setProcessingError(statusResult.error || null)
      setMessage('图片需要补充信息，请检查图片或题目内容。')
      return status
    }

    if (status === 'failed') {
      try {
        const detail = await getMistakeDetail(id)
        setMistakeDetail(detail)
      } catch (error) {
        console.warn('获取失败记录详情时出现问题：', error)
      }

      setProcessingState('failed')
      setProcessingError(statusResult.error || '处理失败，请稍后重试。')
      setMessage('AI 处理失败，可以重新检查或稍后重试。')
      return status
    }

    setProcessingState('processing')
    setProcessingError(null)
    setMessage('图片已上传，AI 正在识别和分析题目...')
    return status
  }

  // 上传后自动轮询处理状态
  useEffect(() => {
    if (!uploadedMistakeId || !user) return

    let active = true

    async function pollProcessingResult() {
      setProcessingState('processing')
      setMistakeDetail(null)
      setProcessingError(null)

      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (!active) return

        try {
          const status = await refreshMistakeResult(uploadedMistakeId!)

          if (!active) return

          if (
            status === 'complete' ||
            status === 'needs_information' ||
            status === 'failed'
          ) {
            return
          }
        } catch (error) {
          if (!active) return

          console.error('查询错题处理状态失败：', error)
          setProcessingError(
            error instanceof Error ? error.message : '暂时无法查询处理结果',
          )
          setMessage('暂时无法查询 AI 处理结果，请检查后端连接后重试。')
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 3000))
      }

      if (active) {
        setProcessingState('timeout')
        setMessage('AI 仍在处理中。你可以稍后点击“检查处理结果”。')
      }
    }

    pollProcessingResult()

    return () => {
      active = false
    }
  }, [uploadedMistakeId, user])

  const uploadPhoto = async () => {
    if (isUploading || isTakingPhoto || isSelectingPhoto) return

    try {
      setIsUploading(true)
      setMessage('正在读取本地照片...')

      const photo = await Filesystem.readFile({
        path: PHOTO_PATH,
        directory: Directory.Data,
      })

      if (typeof photo.data !== 'string' || !photo.data) {
        throw new Error('没有找到本地照片，请重新拍摄或选择')
      }

      let currentCaptureId = captureId

      if (!currentCaptureId) {
        try {
          const savedId = await Filesystem.readFile({
            path: CAPTURE_ID_PATH,
            directory: Directory.Data,
          })

          if (typeof savedId.data === 'string' && savedId.data) {
            currentCaptureId = savedId.data
          }
        } catch {
          // 旧照片尚未生成 UUID
        }
      }

      if (!currentCaptureId) {
        currentCaptureId = crypto.randomUUID()

        await Filesystem.writeFile({
          path: CAPTURE_ID_PATH,
          data: currentCaptureId,
          directory: Directory.Data,
        })
      }

      setCaptureId(currentCaptureId)
      setMessage('正在上传错题照片...')

      const result = await uploadMistake(photo.data, currentCaptureId)

      if (!result.mistakeId) {
        throw new Error('服务器没有返回错题记录 ID')
      }

      await Filesystem.writeFile({
        path: SERVER_MISTAKE_ID_PATH,
        data: result.mistakeId,
        directory: Directory.Data,
      })

      setMistakeDetail(null)
      setProcessingError(null)
      setProcessingState('processing')
      setUploadedMistakeId(result.mistakeId)
      setMessage('上传成功！AI 正在处理这道题目。')

      console.log('[错题上传成功]', result)
    } catch (error) {
      console.error('[错题上传失败]', error)

      if (error instanceof Error) {
        if (error instanceof ApiError && error.status === 401) {
          setMessage('登录状态已失效，请重新登录后再上传。')
        } else {
          setMessage(`上传失败：${error.message}。本地照片仍然保留，可以重试。`)
        }
      } else {
        setMessage('上传失败，本地照片仍然保留，可以重试。')
      }
    } finally {
      setIsUploading(false)
    }
  }

  const checkMistakeResult = async () => {
    if (!uploadedMistakeId || isCheckingMistake) return

    try {
      setIsCheckingMistake(true)
      setMessage('正在检查 AI 处理结果...')

      const status = await refreshMistakeResult(uploadedMistakeId)

      if (status === 'queued' || status === 'processing') {
        setMessage('AI 仍在处理中，请稍后再次检查。')
      }
    } catch (error) {
      console.error('手动检查处理结果失败：', error)

      setMessage(
        error instanceof Error
          ? `检查失败：${error.message}`
          : '检查失败，请检查后端连接。',
      )
    } finally {
      setIsCheckingMistake(false)
    }
  }

  const testBackend = async () => {
    try {
      setIsCheckingApi(true)
      setMessage('正在连接知序后端...')

      const result = await checkHealth()

      setMessage(result.ok ? '后端连接成功！' : '后端返回异常状态')
    } catch (error) {
      console.error('后端连接失败：', error)
      setMessage(
        error instanceof Error
          ? `连接失败：${error.message}`
          : '连接失败，请检查网络配置',
      )
    } finally {
      setIsCheckingApi(false)
    }
  }

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true)
      setMessage('正在退出登录...')

      await logout()

      setUser(null)
      setSessionMessage('已退出登录，请重新登录')
      setMessage('已退出登录')
    } catch (error) {
      console.error('退出登录失败：', error)
      setMessage(
        error instanceof Error
          ? `退出失败：${error.message}`
          : '退出登录失败，请重试',
      )
    } finally {
      setIsLoggingOut(false)
    }
  }

  if (isCheckingSession) {
    return (
      <main style={styles.loadingContainer}>
        <div style={styles.loadingLogo}>知</div>
        <h2 style={styles.loadingTitle}>知序 KnowFlow</h2>
        <p style={styles.loadingText}>正在检查登录状态...</p>
      </main>
    )
  }

  if (!user) {
    return (
      <Login
        onLoginSuccess={handleLoginSuccess}
        notice={sessionMessage}
      />
    )
  }

  const isBusy = isTakingPhoto || isSelectingPhoto || isUploading
  const analysis = parseAnalysis(mistakeDetail?.aiAnalysis ?? null)

  const questionText =
    getText(analysis.question) || mistakeDetail?.content || ''

  const finalAnswer =
    getText(analysis.finalAnswer) || mistakeDetail?.answer || ''

  const standardSolution = getText(analysis.standardSolution)
  const coreConcept = getText(analysis.coreConcept)
  const method = getText(analysis.method)
  const reviewTip = getText(analysis.reviewTip)

  const uncertainty =
    getText(analysis.uncertainty) || mistakeDetail?.errorReason || ''

  const processingStateText: Record<ProcessingViewState, string> = {
    idle: '尚未上传',
    processing: 'AI 正在处理中',
    complete: 'AI 处理完成，请核对答案',
    needs_information: '需要补充信息或重新上传图片',
    failed: 'AI 处理失败',
    timeout: 'AI 仍在处理中，可稍后再次检查',
  }

  return (
    <main style={styles.container}>
      <div style={styles.userBar}>
        <div style={styles.userInfo}>
          <div style={styles.userAvatar}>
            {user.name?.charAt(0) || '知'}
          </div>

          <div style={styles.userText}>
            <strong style={styles.userName}>{user.name}</strong>
            <span style={styles.userLabel}>已登录知序</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut || isBusy}
          style={styles.logoutButton}
        >
          {isLoggingOut ? '退出中...' : '退出登录'}
        </button>
      </div>

      <h1 style={styles.title}>知序 KnowFlow</h1>
      <p style={styles.subtitle}>Android 错题拍摄与 AI 分析测试</p>

      <div style={styles.preview}>
        {photoUrl ? (
          <img src={photoUrl} alt="当前错题照片" style={styles.photo} />
        ) : (
          <div style={styles.placeholder}>
            <span style={{ fontSize: 56 }}>📷</span>
            <p>拍摄或选择的图片将在这里显示</p>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={takePhoto}
        disabled={isBusy}
        style={{ ...styles.button, opacity: isBusy ? 0.6 : 1 }}
      >
        {isTakingPhoto ? '正在启动相机...' : '拍摄照片'}
      </button>

      <button
        type="button"
        onClick={selectPhoto}
        disabled={isBusy}
        style={{
          ...styles.button,
          marginTop: 12,
          backgroundColor: '#536dfe',
          opacity: isBusy ? 0.6 : 1,
        }}
      >
        {isSelectingPhoto ? '正在选择图片...' : '从相册选择图片'}
      </button>

      <button
        type="button"
        onClick={uploadPhoto}
        disabled={!photoUrl || isBusy || !!uploadedMistakeId}
        style={{
          ...styles.button,
          marginTop: 12,
          backgroundColor: uploadedMistakeId ? '#27ae60' : '#e67e22',
          opacity: !photoUrl || isBusy || !!uploadedMistakeId ? 0.6 : 1,
        }}
      >
        {isUploading
          ? '正在上传...'
          : uploadedMistakeId
            ? '已上传成功'
            : '上传错题照片'}
      </button>

      <button
        type="button"
        onClick={testBackend}
        disabled={isCheckingApi || isBusy}
        style={{
          ...styles.button,
          marginTop: 12,
          backgroundColor: '#16a085',
          opacity: isCheckingApi || isBusy ? 0.6 : 1,
        }}
      >
        {isCheckingApi ? '正在连接...' : '测试后端连接'}
      </button>

      {uploadedMistakeId && (
        <div style={styles.resultBox}>
          <strong>错题记录已保存</strong>
          <p style={styles.resultId}>{uploadedMistakeId}</p>

          <p style={styles.processingState}>
            {processingStateText[processingState]}
          </p>

          {(processingState === 'processing' ||
            processingState === 'timeout' ||
            processingState === 'failed' ||
            processingState === 'needs_information') && (
            <button
              type="button"
              onClick={checkMistakeResult}
              disabled={isCheckingMistake}
              style={styles.checkButton}
            >
              {isCheckingMistake ? '正在检查...' : '检查处理结果'}
            </button>
          )}

          {processingError && (
            <p style={styles.errorText}>{processingError}</p>
          )}
        </div>
      )}

      {mistakeDetail && (
        <section style={styles.detailBox}>
          <h2 style={styles.detailTitle}>错题分析结果</h2>

          <div style={styles.detailSection}>
            <strong>题目内容</strong>
            <MathText>{questionText || '暂时没有识别到题目内容'}</MathText>
          </div>

          {finalAnswer && (
            <div style={styles.detailSection}>
              <strong>最终答案</strong>
              <MathText>{finalAnswer}</MathText>
            </div>
          )}

          {standardSolution && (
            <div style={styles.detailSection}>
              <strong>标准解答</strong>
              <MathText>{standardSolution}</MathText>
            </div>
          )}

          {coreConcept && (
            <div style={styles.detailSection}>
              <strong>核心知识点</strong>
              <MathText>{coreConcept}</MathText>
            </div>
          )}

          {method && (
            <div style={styles.detailSection}>
              <strong>解题方法</strong>
              <MathText>{method}</MathText>
            </div>
          )}

          {reviewTip && (
            <div style={styles.detailSection}>
              <strong>复习建议</strong>
              <MathText>{reviewTip}</MathText>
            </div>
          )}

          {processingState === 'needs_information' && (
            <div style={styles.warningBox}>
              <strong>需要补充信息</strong>
              <MathText>
                {uncertainty ||
                  '当前图片或题目内容不足以完成识别，请检查原图。'}
              </MathText>
            </div>
          )}

          <p style={styles.reviewNotice}>
            提示：AI 解答生成后仍需核对，尤其要检查公式、计算过程和边界条件。
          </p>
        </section>
      )}

      <p style={styles.message}>{message}</p>

      <p style={styles.footer}>
        知序 Android · W1 单张错题上传与 AI 处理联调
      </p>
    </main>
  )
}

const styles: Record<string, CSSProperties> = {
  loadingContainer: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f7f8fc',
    color: '#20243a',
    fontFamily: 'Arial, sans-serif',
  },
  loadingLogo: {
    width: 56,
    height: 56,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#3157c8',
    color: '#ffffff',
    fontSize: 28,
    fontWeight: 'bold',
  },
  loadingTitle: {
    marginTop: 20,
    fontSize: 24,
  },
  loadingText: {
    color: '#777',
    fontSize: 14,
  },
  container: {
    minHeight: '100vh',
    boxSizing: 'border-box',
    width: '100%',
    padding: '24px 20px 40px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    backgroundColor: '#f7f8fc',
    color: '#20243a',
    fontFamily: 'Arial, sans-serif',
    textAlign: 'center',
  },
  userBar: {
    width: '100%',
    maxWidth: 400,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    gap: 12,
  },
  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  userAvatar: {
    width: 40,
    height: 40,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '50%',
    backgroundColor: '#3157c8',
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  userText: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 3,
  },
  userName: {
    maxWidth: 160,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: 14,
  },
  userLabel: {
    color: '#888',
    fontSize: 12,
  },
  logoutButton: {
    flexShrink: 0,
    padding: '9px 12px',
    border: '1px solid #dce1eb',
    borderRadius: 9,
    backgroundColor: '#ffffff',
    color: '#555',
    fontSize: 13,
  },
  title: {
    fontSize: 30,
    marginBottom: 8,
    color: '#3157c8',
  },
  subtitle: {
    fontSize: 16,
    color: '#777',
    marginBottom: 28,
  },
  preview: {
    width: '100%',
    maxWidth: 340,
    height: 360,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    border: '1px solid #e2e5ee',
    overflow: 'hidden',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholder: {
    color: '#999',
  },
  photo: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
  },
  button: {
    width: '100%',
    maxWidth: 340,
    height: 54,
    marginTop: 28,
    border: 'none',
    borderRadius: 12,
    backgroundColor: '#3157c8',
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    cursor: 'pointer',
  },
  resultBox: {
    width: '100%',
    maxWidth: 340,
    boxSizing: 'border-box',
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#eaf7ef',
    color: '#207044',
    overflowWrap: 'anywhere',
  },
  resultId: {
    marginBottom: 0,
    fontSize: 12,
    lineHeight: 1.5,
  },
  processingState: {
    marginTop: 12,
    marginBottom: 8,
    fontWeight: 'bold',
  },
  checkButton: {
    width: '100%',
    marginTop: 8,
    padding: 12,
    border: 'none',
    borderRadius: 9,
    backgroundColor: '#3157c8',
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#b42318',
    fontSize: 13,
    lineHeight: 1.5,
  },
  detailBox: {
    width: '100%',
    maxWidth: 340,
    boxSizing: 'border-box',
    marginTop: 20,
    padding: 16,
    border: '1px solid #e2e5ee',
    borderRadius: 14,
    backgroundColor: '#ffffff',
    textAlign: 'left',
    overflowWrap: 'anywhere',
  },
  detailTitle: {
    marginTop: 0,
    color: '#3157c8',
    fontSize: 20,
    textAlign: 'center',
  },
  detailSection: {
    marginTop: 16,
    paddingBottom: 12,
    borderBottom: '1px solid #edf0f5',
    lineHeight: 1.7,
    whiteSpace: 'pre-wrap',
  },
  warningBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 9,
    backgroundColor: '#fff5e6',
    color: '#9a5b00',
    lineHeight: 1.6,
    whiteSpace: 'pre-wrap',
  },
  reviewNotice: {
    marginTop: 16,
    color: '#777',
    fontSize: 12,
    lineHeight: 1.6,
  },
  message: {
    marginTop: 20,
    color: '#555',
    fontSize: 15,
    lineHeight: 1.5,
    overflowWrap: 'anywhere',
  },
  footer: {
    marginTop: 'auto',
    paddingTop: 35,
    color: '#999',
    fontSize: 13,
  },
}

export default App
