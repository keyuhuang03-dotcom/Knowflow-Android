
import { useEffect, useState } from 'react'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Directory, Filesystem } from '@capacitor/filesystem'

const PHOTO_PATH = 'latest-photo.jpg'

function App() {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [message, setMessage] = useState('欢迎使用知序相机测试')
  const [isTakingPhoto, setIsTakingPhoto] = useState(false)

  // 应用启动时，读取上次保存的照片
  useEffect(() => {
    const loadSavedPhoto = async () => {
      try {
        const result = await Filesystem.readFile({
          path: PHOTO_PATH,
          directory: Directory.Data,
        })

        if (typeof result.data === 'string') {
          setPhotoUrl(`data:image/jpeg;base64,${result.data}`)
          setMessage('已恢复上次保存的照片')
        }
      } catch (error) {
        console.log('暂时没有已保存的照片：', error)
        setMessage('欢迎使用知序相机测试')
      }
    }

    loadSavedPhoto()
  }, [])

  // 调用 Android 原生相机并保存照片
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

      // 将照片保存到应用私有存储目录
      await Filesystem.writeFile({
        path: PHOTO_PATH,
        data: photo.base64String,
        directory: Directory.Data,
      })

      // 显示刚刚拍摄的照片
      setPhotoUrl(`data:image/jpeg;base64,${photo.base64String}`)
      setMessage('拍照成功，照片已保存到本地！')
    } catch (error) {
      console.error('拍照或保存失败：', error)
      setMessage('操作未完成，请检查相机权限或存储情况')
    } finally {
      setIsTakingPhoto(false)
    }
  }

  return (
    <main style={styles.container}>
      <h1 style={styles.title}>知序 KnowFlow</h1>

      <p style={styles.subtitle}>Android 原生相机测试</p>

      <div style={styles.preview}>
        {photoUrl ? (
          <img
            src={photoUrl}
            alt="拍摄的照片"
            style={styles.photo}
          />
        ) : (
          <div style={styles.placeholder}>
            <span style={{ fontSize: 56 }}>📷</span>
            <p>拍摄的照片将在这里显示</p>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={takePhoto}
        disabled={isTakingPhoto}
        style={{
          ...styles.button,
          opacity: isTakingPhoto ? 0.6 : 1,
        }}
      >
        {isTakingPhoto ? '正在处理...' : '拍摄照片'}
      </button>

      <p style={styles.message}>{message}</p>

      <p style={styles.footer}>
        知序 Android 第一周技术预研
      </p>
    </main>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    boxSizing: 'border-box',
    padding: '40px 20px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    backgroundColor: '#f7f8fc',
    color: '#20243a',
    fontFamily: 'Arial, sans-serif',
    textAlign: 'center',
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
  message: {
    marginTop: 20,
    color: '#555',
    fontSize: 15,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: 35,
    color: '#999',
    fontSize: 13,
  },
}

export default App
