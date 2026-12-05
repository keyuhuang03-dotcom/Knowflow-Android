
import katex from 'katex'
import 'katex/dist/katex.min.css'

interface MathTextProps {
  children: string
  inline?: boolean
}

/**
 * 知序 Android 数学公式渲染组件
 *
 * 支持：
 * $...$       行内公式
 * $$...$$     块级公式
 * \(...\)     行内公式
 * \[...\]     块级公式
 *
 * 普通文本保持原样。
 * 公式解析失败时回退显示原始内容。
 */
export default function MathText({
  children,
  inline = false,
}: MathTextProps) {
  const parts = children.split(
    /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g,
  )

  const Tag = inline ? 'span' : 'div'

  return (
    <Tag className="wb-prewrap wb-math-text">
      {parts.map((part, index) => {
        const block =
          part.startsWith('$$') || part.startsWith('\\[')

        const math =
          block ||
          part.startsWith('$') ||
          part.startsWith('\\(')

        if (!math) {
          return <span key={index}>{part}</span>
        }

        const formula = part.slice(
          block || part.startsWith('\\(') ? 2 : 1,
          block || part.startsWith('\\(') ? -2 : -1,
        )

        try {
          const html = katex.renderToString(formula, {
            displayMode: block,
            throwOnError: true,
            trust: false,
            strict: 'ignore',
            maxExpand: 100,
            maxSize: 10,
            output: 'mathml',
          })

          return (
            <span
              key={index}
              className={
                block ? 'wb-math-block' : 'wb-math-inline'
              }
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        } catch {
          return <span key={index}>{part}</span>
        }
      })}
    </Tag>
  )
}
