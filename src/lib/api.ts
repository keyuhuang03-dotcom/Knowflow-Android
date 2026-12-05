
import { Capacitor, CapacitorHttp } from '@capacitor/core'

/**
 * Android 模拟器访问 Windows 电脑上的后端
 */
const API_BASE_URL = 'http://10.0.2.2:3000'

/**
 * 必须与后端 .env 中的 APP_ORIGIN 保持一致
 */
const API_ORIGIN = 'http://localhost:3000'

export interface HealthResponse {
  ok: boolean
}

export interface LoginResponse {
  next: string
}

export interface UserResponse {
  id: string
  name: string
  examDate: string | null
}

/**
 * 后端错题 AI 处理状态
 */
export type MistakeProcessingStatus =
  | 'queued'
  | 'processing'
  | 'complete'
  | 'needs_information'
  | 'failed'

/**
 * GET /api/mistakes/{id}/processing
 */
export interface MistakeProcessingResponse {
  id: string
  status: MistakeProcessingStatus
  error: string | null
  attempts: number
  maxAttempts: number
  updatedAt: string
  imageUrl: string
}

/**
 * GET /api/mistakes/{id}
 *
 * 后端返回完整错题记录。
 */
export interface MistakeDetailResponse {
  id: string
  title: string
  content: string
  imageUrl: string
  imageUrls: string
  answer: string | null
  errorType: string | null
  errorReason: string
  aiAnalysis: string | null
  relatedKnowledge: string
  reviewStatus: string
  processingStatus: string
  processingError: string | null
  inputVersion: number
  linksConfirmed: boolean
  createdAt: string
  updatedAt: string
  subject: unknown
  knowledgeNode: unknown
  linkedNodes: unknown[]
}

/**
 * 后端请求错误
 */
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/**
 * 解析后端返回的数据
 */
function parseResponseData(data: unknown): unknown {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data)
    } catch {
      return data
    }
  }

  return data ?? null
}

/**
 * 从响应数据中提取错误信息
 */
function getErrorMessage(
  result: unknown,
  status: number,
): string {
  if (
    typeof result === 'object' &&
    result !== null &&
    'error' in result &&
    typeof result.error === 'string'
  ) {
    return result.error
  }

  return `后端请求失败：HTTP ${status}`
}

/**
 * 将 UUID 统一转换为标准 36 位格式。
 */
function normalizeUuid(id: string): string {
  const value = id.trim()

  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) {
    return value.toLowerCase()
  }

  if (/^[0-9a-f]{32}$/i.test(value)) {
    return [
      value.slice(0, 8),
      value.slice(8, 12),
      value.slice(12, 16),
      value.slice(16, 20),
      value.slice(20, 32),
    ].join('-').toLowerCase()
  }

  throw new Error(`记录标识格式不正确：${value}`)
}

/**
 * 通用 API 请求函数
 *
 * Android：使用 Capacitor 原生 HTTP。
 * Web：使用普通 fetch。
 */
async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE_URL}${path}`
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}

  if (options.headers) {
    new Headers(options.headers).forEach((value, key) => {
      headers[key] = value
    })
  }

  let result: unknown = null
  let status = 0

  try {
    if (Capacitor.isNativePlatform()) {
      const nativeHeaders = {
        ...headers,
        Origin: API_ORIGIN,
      }

      let data: unknown = undefined

      if (typeof options.body === 'string') {
        try {
          data = JSON.parse(options.body)
        } catch {
          data = options.body
        }
      }

      const response = await CapacitorHttp.request({
        url,
        method,
        headers: nativeHeaders,
        data,
      })

      status = response.status
      result = parseResponseData(response.data)
    } else {
      const response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include',
      })

      status = response.status

      try {
        result = await response.json()
      } catch {
        result = null
      }
    }
  } catch (error) {
    console.error('[API 请求异常]', {
      path,
      method,
      error,
    })

    throw new Error(
      error instanceof Error
        ? error.message
        : '无法连接后端，请检查网络配置。',
    )
  }

  if (status < 200 || status >= 300) {
    throw new ApiError(
      getErrorMessage(result, status),
      status,
    )
  }

  return result as T
}

/**
 * 检查后端是否正常运行
 */
export async function checkHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>(
    '/api/health/live',
    { method: 'GET' },
  )
}

/**
 * 用户登录
 */
export async function login(
  username: string,
  password: string,
): Promise<LoginResponse> {
  return apiRequest<LoginResponse>(
    '/api/auth/login',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username,
        password,
      }),
    },
  )
}

/**
 * 获取当前登录用户
 */
export async function getCurrentUser(): Promise<UserResponse> {
  return apiRequest<UserResponse>(
    '/api/user',
    { method: 'GET' },
  )
}

/**
 * 用户退出登录
 */
export async function logout(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    '/api/auth/logout',
    { method: 'POST' },
  )
}

/**
 * 单张错题上传响应
 */
export interface UploadMistakeResponse {
  mistakeId: string
  url: string
  urls: string[]
  name: string
  type: string
  size: number
}

/**
 * 上传单张错题照片
 *
 * POST /api/upload
 */
export async function uploadMistake(
  base64: string,
  id: string,
): Promise<UploadMistakeResponse> {
  if (!base64) {
    throw new Error('没有可上传的照片')
  }

  if (!id) {
    throw new Error('缺少错题记录标识')
  }

  const serverId = normalizeUuid(id)

  console.log(
    '[错题上传 UUID 检查]',
    JSON.stringify({
      localId: id,
      localLength: id.length,
      serverId,
      serverLength: serverId.length,
      isValidId: true,
    }, null, 2),
  )

  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }

  const imageBlob = new Blob([bytes], {
    type: 'image/jpeg',
  })

  if (
    imageBlob.size === 0 ||
    imageBlob.size > 10 * 1024 * 1024
  ) {
    throw new Error('照片为空或超过10MB，请重新拍摄')
  }

  const formData = new FormData()

  formData.append('file', imageBlob, 'mistake.jpg')
  formData.append('purpose', 'mistake')

  const capture = {
    id: serverId,
    title: '待整理错题',
    subjectId: '',
    nodeIds: [],
    source: '',
    userWork: '',
    userWorkImageUrl: '',
    sameImageWork: false,
  }

  formData.append('capture', JSON.stringify(capture))

  const headers: Record<string, string> = {}

  if (Capacitor.isNativePlatform()) {
    headers['X-KnowFlow-Client'] = 'android'
  }

  console.log(
    '[错题上传调试]',
    JSON.stringify({
      isNative: Capacitor.isNativePlatform(),
      platform: Capacitor.getPlatform(),
      headers,
      url: `${API_BASE_URL}/api/upload`,
      captureId: serverId,
      imageSize: imageBlob.size,
    }, null, 2),
  )

  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}/api/upload`, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include',
    })
  } catch (error) {
    console.error('[错题上传请求异常]', error)

    throw new Error(
      error instanceof Error
        ? error.message
        : '上传请求失败，请检查网络连接',
    )
  }

  let result: unknown = null

  try {
    result = parseResponseData(await response.text())
  } catch {
    result = null
  }

  if (!response.ok) {
    console.error(
      '[错题上传失败]',
      JSON.stringify({
        status: response.status,
        result,
        captureId: serverId,
      }, null, 2),
    )

    throw new ApiError(
      getErrorMessage(result, response.status),
      response.status,
    )
  }

  if (
    typeof result !== 'object' ||
    result === null ||
    !('mistakeId' in result) ||
    typeof result.mistakeId !== 'string'
  ) {
    throw new Error('服务器响应异常，没有返回错题记录ID')
  }

  console.log(
    '[错题上传成功]',
    JSON.stringify(result, null, 2),
  )

  return result as UploadMistakeResponse
}

/**
 * 查询错题 AI 处理状态
 *
 * GET /api/mistakes/{id}/processing
 */
export async function getMistakeProcessingStatus(
  id: string,
): Promise<MistakeProcessingResponse> {
  if (!id) {
    throw new Error('缺少错题记录标识')
  }

  const serverId = normalizeUuid(id)

  return apiRequest<MistakeProcessingResponse>(
    `/api/mistakes/${encodeURIComponent(serverId)}/processing`,
    { method: 'GET' },
  )
}

/**
 * 获取完整错题记录和 AI 识别结果
 *
 * GET /api/mistakes/{id}
 */
export async function getMistakeDetail(
  id: string,
): Promise<MistakeDetailResponse> {
  if (!id) {
    throw new Error('缺少错题记录标识')
  }

  const serverId = normalizeUuid(id)

  return apiRequest<MistakeDetailResponse>(
    `/api/mistakes/${encodeURIComponent(serverId)}`,
    { method: 'GET' },
  )
}
