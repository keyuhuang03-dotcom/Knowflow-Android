
import { useState, type FormEvent } from 'react'
import { login, getCurrentUser, type UserResponse } from '../lib/api'

interface LoginProps {
  onLoginSuccess: (user: UserResponse) => void
  notice?: string
}

export default function Login({ onLoginSuccess, notice }: LoginProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!username.trim() || !password) {
      setErrorMessage('请输入用户名和密码')
      return
    }

    setIsSubmitting(true)
    setErrorMessage('')

    try {
      // 第一步：向后端提交登录信息
      await login(username.trim(), password)

      // 第二步：使用登录后的 Cookie 获取当前用户
      const user = await getCurrentUser()

      // 第三步：通知 App 登录成功
      onLoginSuccess(user)
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : '登录失败，请稍后重试'

      setErrorMessage(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.logo}>知</div>

        <h1 style={styles.title}>知序</h1>

        <p style={styles.subtitle}>
          让每一次学习都有序可循
        </p>

        {/* 显示 App 传递过来的启动状态提示 */}
        {notice && (
          <div style={styles.notice}>
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} style={styles.form}>
          <label style={styles.label} htmlFor="username">
            用户名
          </label>

          <input
            id="username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="请输入用户名"
            autoComplete="username"
            disabled={isSubmitting}
            style={styles.input}
          />

          <label style={styles.label} htmlFor="password">
            密码
          </label>

          <input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="请输入密码"
            autoComplete="current-password"
            disabled={isSubmitting}
            style={styles.input}
          />

          {errorMessage && (
            <div style={styles.error}>
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              ...styles.button,
              opacity: isSubmitting ? 0.65 : 1,
            }}
          >
            {isSubmitting ? '正在登录…' : '登录'}
          </button>
        </form>

        <p style={styles.footer}>
          知序 KnowFlow · 学习管理
        </p>
      </section>
    </main>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    boxSizing: 'border-box',
    background: '#f5f7fb',
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },

  card: {
    width: '100%',
    maxWidth: '380px',
    padding: '32px 24px',
    boxSizing: 'border-box',
    borderRadius: '20px',
    background: '#ffffff',
    boxShadow: '0 12px 40px rgba(30, 50, 90, 0.08)',
  },

  logo: {
    width: '56px',
    height: '56px',
    margin: '0 auto 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '16px',
    background: '#315efb',
    color: '#ffffff',
    fontSize: '28px',
    fontWeight: 700,
  },

  title: {
    margin: 0,
    textAlign: 'center',
    fontSize: '28px',
    color: '#172033',
  },

  subtitle: {
    margin: '10px 0 20px',
    textAlign: 'center',
    color: '#7b8497',
    fontSize: '14px',
  },

  notice: {
    margin: '0 0 20px',
    padding: '10px 12px',
    borderRadius: '8px',
    background: '#eef4ff',
    color: '#3155bd',
    fontSize: '13px',
    lineHeight: 1.5,
    textAlign: 'center',
  },

  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },

  label: {
    fontSize: '14px',
    fontWeight: 600,
    color: '#344054',
  },

  input: {
    width: '100%',
    height: '46px',
    boxSizing: 'border-box',
    padding: '0 14px',
    border: '1px solid #dce1eb',
    borderRadius: '10px',
    outline: 'none',
    fontSize: '15px',
    background: '#ffffff',
    color: '#172033',
  },

  error: {
    padding: '10px 12px',
    borderRadius: '8px',
    background: '#fff1f0',
    color: '#c0392b',
    fontSize: '13px',
    lineHeight: 1.5,
  },

  button: {
    height: '48px',
    marginTop: '8px',
    border: 'none',
    borderRadius: '10px',
    background: '#315efb',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: 600,
    cursor: 'pointer',
  },

  footer: {
    margin: '24px 0 0',
    textAlign: 'center',
    color: '#98a1b2',
    fontSize: '12px',
  },
}
